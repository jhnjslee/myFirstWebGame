import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { moveOnShip, nearbyStation, rooms, routeToRoom, shipStart, shipWalkingSpeed } =
  await vite.ssrLoadModule('/src/game/ship.ts');

test('the captain can walk from the entry and between all six deck stations', () => {
  for (const seconds of [1 / 30, 1 / 60, 1 / 120]) {
    for (const start of [shipStart, ...rooms.map(({ station }) => station)]) {
      for (const room of rooms) {
        const player = { ...start };
        const queue = routeToRoom(player, room);
        assert.ok(queue.length, 'the route exists');
        for (const point of queue) {
          for (let step = 0; step < 600; step++) {
            const dx = point.x - player.x;
            const dy = point.y - player.y;
            const remaining = Math.hypot(dx, dy);
            if (remaining < 2) break;
            const distance = Math.max(remaining, shipWalkingSpeed * seconds);
            moveOnShip(player, { x: dx / distance, y: dy / distance }, seconds);
          }
          assert.ok(Math.hypot(point.x - player.x, point.y - player.y) < 2,
            `${JSON.stringify(start)} → ${room.destination} stops before ${JSON.stringify(point)} at ${seconds}s`);
        }
        assert.equal(nearbyStation(player), room);
      }
    }
  }
});

test('the captain stops at the rail and cannot walk over the character drawn on the deck', () => {
  const player = { ...shipStart };
  for (let step = 0; step < 120; step++) moveOnShip(player, { x: 0, y: -1 }, 1 / 60);
  assert.ok(player.y >= 528);
  for (let step = 0; step < 180; step++) moveOnShip(player, { x: 0, y: 1 }, 1 / 60);
  assert.ok(player.y <= 728);
});
