import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { moveOnShip, nearbyStation, rooms, routeToRoom, shipStart, stepOnShipRoute, walkableOnShip } =
  await vite.ssrLoadModule('/src/game/ship.ts');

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

test('the captain can use the red stairs but stops at the rail and the carpet NPC', () => {
  const player = { ...shipStart };
  for (let step = 0; step < 120; step++) moveOnShip(player, { x: 0, y: -1 }, 1 / 60);
  assert.ok(player.y > 521);
  for (let step = 0; step < 180; step++) moveOnShip(player, { x: 0, y: 1 }, 1 / 60);
  assert.ok(player.y > 840 && player.y <= 870);
  assert.equal(nearbyStation(player)?.destination, 'dungeon');
  assert.equal(walkableOnShip(585, 465), false);
  assert.equal(walkableOnShip(335, 370), false);
  assert.equal(walkableOnShip(407, 682), true);
});
