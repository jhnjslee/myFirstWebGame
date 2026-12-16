import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { moveOnShip, nearbyStation, rooms, routeOnShip, routeToRoom, shipStart, stepOnShipRoute, walkableOnShip } =
  await vite.ssrLoadModule('/src/game/ship.ts');
const { createShipNavigation, validateLobbyRoutes } = await vite.ssrLoadModule('/src/game/ship.ts');
const { lobbyDefaults, validateLobby } = await vite.ssrLoadModule('/src/lobby/config.ts');
const { createLobbyCat } = await vite.ssrLoadModule('/src/lobby/cat.ts');
const { insidePolygon, sampleEnvironment } = await vite.ssrLoadModule('/src/lobby/geometry.ts');

test('the captain can walk from the entry and between every deck station', () => {
  for (const seconds of [1 / 30, 1 / 60, 1 / 120]) {
    for (const start of [shipStart, ...rooms.map(({ station }) => station)]) {
      for (const room of rooms) {
        const player = { ...start };
        const queue = routeToRoom(player, room);
        assert.ok(queue.length, 'the route exists');
        for (const point of queue) {
          for (let step = 0; step < 600; step++) {
            if (stepOnShipRoute(player, point, seconds)) break;
          }
          assert.ok(Math.hypot(point.x - player.x, point.y - player.y) < 2,
            `${JSON.stringify(start)} → ${room.destination} stops at ${JSON.stringify(player)} before ${JSON.stringify(point)} via ${JSON.stringify(queue)} at ${seconds}s`);
        }
        assert.equal(nearbyStation(player), room);
      }
    }
  }
});

test('the lower deck stops direct movement into the furniture and supports walking upstairs', () => {
  const start = rooms.find(({ destination }) => destination === 'equipment').station;
  const player = { ...start };
  const blocked = { x: start.x, y: start.y - 65 };
  for (let step = 0; step < 60; step++) moveOnShip(player, { x: 0, y: -1 }, 1 / 60);
  assert.ok(player.y > blocked.y && player.y <= start.y);
  assert.equal(walkableOnShip(blocked.x, blocked.y), false);
  const upperDeck = rooms.find(({ destination }) => destination === 'stages').station;
  const path = routeOnShip(player, upperDeck);
  assert.deepEqual(path.at(-1), upperDeck);
  assert.deepEqual(routeOnShip(player, blocked), []);
  let reachedStairs = false;
  for (const waypoint of path) {
    for (let frame = 0; frame < 600; frame++) {
      if (stepOnShipRoute(player, waypoint, 1 / 60)) break;
      if (!lobbyDefaults.navigation.floors.some(floor => insidePolygon(player, floor.points))) reachedStairs = true;
    }
    assert.deepEqual(player, waypoint);
  }
  assert.ok(reachedStairs);
});

test('lobby editor validates the shared settings and keeps draft obstacles isolated', () => {
  const draft = structuredClone(lobbyDefaults);
  assert.deepEqual(validateLobby(draft), []);
  assert.deepEqual(validateLobbyRoutes(draft), []);
  assert.equal(draft.layers.find(layer => layer.id === '03_balcony').enabled, false);
  const { x, y } = shipStart;
  draft.navigation.blocked.push({
    id: 'test-obstacle', floor: 1, points: [
      { x: x - 15, y: y - 15 }, { x: x + 15, y: y - 15 },
      { x: x + 15, y: y + 15 }, { x: x - 15, y: y + 15 },
    ],
  });
  assert.equal(createShipNavigation(draft).walkableOnShip(shipStart.x, shipStart.y), false);
  assert.equal(walkableOnShip(shipStart.x, shipStart.y), true);
  assert.ok(validateLobbyRoutes(draft).length);
  draft.characters.actors[0].image = '/assets/../outside.png';
  assert.ok(validateLobby(draft).length);
});

test('the lobby cat advances walk frames, carries its heading on stairs, and wakes on input', () => {
  const cat = createLobbyCat(0);
  assert.equal(cat.sample(200, true).index, 1);
  cat.update(250, -2, -1, true);
  assert.deepEqual([cat.sample(250, true).pose, cat.sample(250, true).index], ['left', 1]);
  cat.update(450, 0, -2, false);
  assert.deepEqual([cat.sample(450, true).pose, cat.sample(450, true).index], ['left', 3]);
  cat.update(460, 2, 0, true);
  assert.equal(cat.sample(460, true).pose, 'right');
  cat.update(500, 0, 0, false);
  assert.equal(cat.sample(500, true).pose, 'idle');
  cat.update(8459, 0, 0, false);
  assert.equal(cat.sample(8459, true).pose, 'idle');
  cat.update(8460, 0, 0, false);
  assert.equal(cat.sample(8710, true).pose, 'sleep');
  assert.equal(cat.sample(8710, true).index, 1);
  cat.update(8720, 1, 0, true);
  assert.equal(cat.sample(8720, true).pose, 'right');
  cat.update(16720, 0, 0, true);
  assert.equal(cat.sample(16720, true).pose, 'idle');
});

test('the whale swims independently, clearing the clip before it resets', () => {
  const whale = lobbyDefaults.environment.objects.find(({ id }) => id === 'ancient-dragon-whale');
  const start = sampleEnvironment(whale, 0, true);
  const finalFrame = sampleEnvironment(whale, 19 / 8, true);
  const nextCycle = sampleEnvironment(whale, 20 / 8, true);
  assert.equal(start.frame, 1);
  assert.equal(finalFrame.frame, 20);
  assert.equal(nextCycle.frame, 1);
  assert.ok(nextCycle.position.x > finalFrame.position.x);
  assert.ok(nextCycle.position.y < finalFrame.position.y);
  const halfWidth = whale.height; // The original cells are twice as wide as they are tall.
  assert.ok(whale.points[0].x + halfWidth < 102);
  assert.ok(whale.points.at(-1).x - halfWidth > 506);
  assert.equal(sampleEnvironment(whale, 21, true), undefined);
  assert.ok(sampleEnvironment(whale, 25.1, true).position.x < 30);
});
