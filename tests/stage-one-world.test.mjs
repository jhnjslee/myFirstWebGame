import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());
const load = (module) => vite.ssrLoadModule(`/src/game/${module}.ts`);
const { stageOneStart, stageOneSize, stageOneSeed, stageOneRegions, bridges, worldCaches, fortArena } = await load('stage-one/layout');
const { authoredProps, structures, reservedSite } = await load('stage-one/structures');
const { propFootprints } = await load('stage-one/props');
const { routes } = await load('stage-one/roads');
const { WorldManager } = await load('stage-one/world-manager');
const { chunkAt, chunksIn } = await load('stage-one/chunk-manager');
const { generateChunk, tileMask } = await load('stage-one/chunk-generator');
const { autoTile, groundAt, edges, surfaceAt } = await load('stage-one/auto-tile');
const { regionAt } = await load('stage-one/biomes');
const { createRun, advanceRun, updateMeadow, pendingFortObjective, pickUpgrade, xpRequired } = await load('survival');
const { enemyWave } = await load('enemies');
const { survivalStages, bossStage, stageUnlocked } = await load('stages');
const { sailors } = await load('characters');
const { moveOnMeadow } = await load('world');

const viewAt = ({ x, y }, width = 900, height = 600) => ({ x: x - width / 2, y: y - height / 2, width, height });
const idle = { x: 0, y: 0 };
const fixture = (practice = false, stage = survivalStages[0]) =>
  createRun(sailors[0], stage, { stats: { ...sailors[0].stats } }, () => .52, [], practice);

test('prepares only nearby chunks and unloads deterministic data', async () => {
  const world = new WorldManager();
  try {
    assert.equal(stageOneSize, 32768);
    world.update(stageOneStart, 0);
    assert.equal(world.chunks.active.size, 9);
    assert.equal(world.chunks.wanted.size, 25);
    const view = viewAt(stageOneStart);
    world.prime(view);
    assert.ok(chunksIn(view).length < world.chunks.active.size);
    const startChunk = chunkAt(stageOneStart);
    const first = world.chunks.ensure(startChunk);
    world.update({ x: 60, y: 60 }, 1);
    assert.equal(world.chunks.active.size, 4);
    assert.equal(world.chunks.wanted.size, 9);
    assert.ok(!world.chunks.loaded.has(first.key));
    await delay(15);
    assert.ok(world.chunks.loaded.size <= 2);
    assert.ok([...world.chunks.loaded.values()].every((chunk) => chunk.x >= 0 && chunk.y >= 0));
    world.update(stageOneStart, 2);
    const returned = world.chunks.ensure(startChunk);
    assert.deepEqual(returned.ground, first.ground);
    assert.deepEqual(returned.banks, first.banks);
    assert.deepEqual(returned.spawns, first.spawns);
    assert.deepEqual(returned.props, first.props);
    assert.notEqual(returned, first);
  } finally { world.chunks.dispose(); }
});

test('eight-way masks and global ground samples agree at chunk seams', () => {
  for (const { center } of Object.values(stageOneRegions)) {
    const { x, y } = chunkAt(center);
    for (const cell of [{ x, y }, { x: x - 1, y }, { x, y: y - 1 }]) {
      const chunk = generateChunk(cell.x, cell.y, stageOneSeed);
      const tileX = cell.x * 32;
      const tileY = cell.y * 32;
      for (let offset = 0; offset < 32; offset++) {
        for (const [tx, ty] of [[offset, 0], [offset, 31], [0, offset], [31, offset]]) {
          const worldX = tileX + tx;
          const worldY = tileY + ty;
          const kind = groundAt(worldX, worldY, stageOneSeed);
          const cell = chunk.ground[ty * 32 + tx];
          assert.equal(cell & 3, kind);
          assert.equal(tileMask(cell), autoTile((x, y) => groundAt(x, y, stageOneSeed), worldX, worldY, kind));
        }
      }
    }
  }
  assert.equal(autoTile((x, y) => Number(x !== 1 || y !== -1), 0, 0, 1), 255 ^ edges.ne);
  assert.equal(autoTile((x, y) => Number(x !== 0 && y !== 0), 0, 0, 1), 0);
});

test('regions, bridge, water and tree footprints', () => {
  const world = new WorldManager();
  try {
    for (const [id, { center }] of Object.entries(stageOneRegions)) assert.equal(regionAt(center.x, center.y), id);
    const bridge = bridges[0];
    world.update(bridge, 0);
    world.prime(viewAt(bridge));
    const left = { x: bridge.x - 100, y: bridge.y };
    moveOnMeadow({ stageOne: world }, left, 200, 0, 13);
    assert.ok(Math.abs(left.x - bridge.x - 100) < .0001, `bridge crossing ended at ${left.x - bridge.x}`);
    assert.ok(world.collision.blocked(bridge.x, bridge.y + 70, 13));
    assert.ok(world.collision.blocked(1, 1, 13));
    const tree = authoredProps.find(({ art }) => art === 'oak_large');
    assert.ok(world.collision.blocked(tree.x, tree.y - 6, 8));
    assert.ok(!world.collision.blocked(tree.x, tree.y - 35, 8));
  } finally { world.chunks.dispose(); }
});

test('authored chest and destroyed object keep their state after unloading', () => {
  const run = fixture(true);
  const map = run.world.stageOne;
  try {
    const chest = worldCaches[0];
    const crate = authoredProps.find(({ art }) => art === 'crate');
    assert.ok(map.state.hitProp(crate, 100));
    assert.ok(!map.state.hitProp(crate, 100));
    Object.assign(run.player, chest);
    updateMeadow(run, viewAt(chest));
    const pickup = run.pickups.find(({ worldId }) => worldId === chest.id);
    assert.ok(pickup);
    Object.assign(run.player, { x: pickup.x, y: pickup.y });
    advanceRun(run, .02, idle, undefined, undefined, viewAt(run.player));
    assert.equal(run.phase, 'treasure');
    assert.ok(map.state.opened.has(chest.id));
    pickUpgrade(run, run.choices[0].id);
    const away = { x: 840, y: 900 };
    Object.assign(run.player, away);
    updateMeadow(run, viewAt(away));
    assert.ok(![...map.chunks.loaded.values()].some((chunk) => chunk.props.some(({ id }) => id === crate.id)));
    Object.assign(run.player, chest);
    updateMeadow(run, viewAt(chest));
    map.prime(viewAt(crate, 1300, 1300));
    assert.ok(!run.pickups.some(({ worldId }) => worldId === chest.id));
    assert.ok(map.state.rewards.has(chest.id));
    assert.ok(!map.collision.propsNear(crate.x, crate.y - 6, 12).has(crate));
    assert.ok([...map.collision.propsNear(crate.x, crate.y - 6, 12)].every(({ id }) => id !== crate.id));
    assert.ok(map.state.discovered.has('ruins'));
  } finally { map.chunks.dispose(); }
});

test('the final captain waits at the fort and stage progression remains intact', () => {
  const run = fixture();
  const map = run.world.stageOne;
  try {
    run.elapsed = 89.99;
    run.enemies = [];
    assert.equal(pendingFortObjective(run), undefined);
    advanceRun(run, .025, idle, undefined, undefined, viewAt(run.player));
    assert.equal(run.finalBoss, undefined);
    assert.equal(run.phase, 'playing');
    assert.deepEqual(pendingFortObjective(run), fortArena);
    Object.assign(run.player, fortArena);
    updateMeadow(run, viewAt(fortArena));
    map.prime(viewAt(fortArena));
    advanceRun(run, .025, idle, undefined, undefined, viewAt(fortArena));
    assert.equal(run.finalBoss, 'active');
    assert.equal(pendingFortObjective(run), undefined);
    assert.equal(run.guardCaptain.enemy.maxHealth, 735);
    advanceRun(run, .025, idle, undefined, undefined, viewAt(fortArena));
    assert.equal(run.enemies.filter(({ kind }) => kind === 'guard-captain').length, 1);
    run.guardCaptain.enemy.health = 0;
    advanceRun(run, .025, idle, undefined, undefined, viewAt(fortArena));
    assert.equal(run.phase, 'survived');
    assert.equal(pendingFortObjective(run), undefined);
    assert.ok(map.state.defeatedBosses.has('guard-captain'));
    assert.ok(map.state.events.has('fort-defense'));
    assert.ok(stageUnlocked(survivalStages[1], [run.stage.id]));
  } finally { map.chunks.dispose(); }
  assert.equal(fixture(true, survivalStages[1]).world.stageOne, undefined);
});

test('stage one opens slowly with conscripts outnumbering recruits', () => {
  const run = fixture();
  const map = run.world.stageOne;
  try {
    assert.deepEqual(run.enemies.map(({ kind }) => kind), ['conscript']);
    assert.equal(run.spawnTimer, 4.8);
    const opening = enemyWave(5, true);
    const middle = enemyWave(40, true);
    const late = enemyWave(80, true);
    assert.deepEqual([opening.group, middle.group, late.group], [1, 2, 3]);
    assert.ok(opening.interval > middle.interval && middle.interval > late.interval);

    const view = viewAt(run.player);
    const center = chunkAt(run.player);
    for (let y = center.y - 1; y <= center.y + 1; y++) for (let x = center.x - 1; x <= center.x + 1; x++) map.chunks.ensure({ x, y });
    let seed = 627721;
    run.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    run.attackTimer = 999;
    let conscripts = 0;
    let recruits = 0;
    for (let attempt = 0; attempt < 400; attempt++) {
      run.elapsed = 15;
      run.spawnTimer = 0;
      run.enemies = [];
      advanceRun(run, .01, idle, undefined, undefined, view);
      conscripts += run.enemies.filter(({ kind }) => kind === 'conscript').length;
      recruits += run.enemies.filter(({ kind }) => kind === 'recruit').length;
    }
    assert.ok(recruits > 0 && conscripts > recruits * 5, `conscript: ${conscripts}, recruit: ${recruits}`);
  } finally { map.chunks.dispose(); }
});

test('an already spawned stage one enemy speeds up during the run', () => {
  const run = fixture();
  try {
    const enemy = run.enemies[0];
    const origin = { x: enemy.x, y: enemy.y };
    run.boss = undefined;
    run.spawnTimer = 1000;
    run.attackTimer = 1000;
    const distances = [0, 45, 85].map((seconds) => {
      Object.assign(enemy, origin);
      run.elapsed = seconds;
      advanceRun(run, .025, idle, undefined, undefined, viewAt(run.player));
      return Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
    });
    assert.ok(distances[0] > 0 && distances[0] < distances[1] && distances[1] < distances[2], JSON.stringify(distances));
  } finally { run.world.stageOne.chunks.dispose(); }
});

test('middle and hidden bosses have the higher health in their normal fights', () => {
  for (const [stage, health] of [[survivalStages[0], 435], [survivalStages[1], 445]]) {
    const run = fixture(false, stage);
    try {
      run.elapsed = stage.bossAt;
      advanceRun(run, .025, idle, undefined, undefined, viewAt(run.player));
      const boss = run.enemies.find(({ kind }) => kind === stage.miniBoss);
      assert.ok(boss);
      assert.equal(boss.maxHealth, health);
    } finally { run.world.stageOne?.chunks.dispose(); }
  }
  assert.equal(fixture(false, bossStage).guardian.enemy.maxHealth, 1080);
});

test('all eight regions are reachable from the meadow using player-sized collision', () => {
  const world = new WorldManager();
  const bounds = viewAt({ x: stageOneStart.x + 150, y: stageOneStart.y - 350 }, 3200, 2750);
  for (const { x, y } of chunksIn(bounds, 110)) {
    const chunk = generateChunk(x, y, stageOneSeed);
    world.chunks.loaded.set(chunk.key, chunk);
  }
  try {
    const frontier = [stageOneStart];
    const visited = new Set();
    const reached = new Set();
    for (let index = 0; index < frontier.length; index++) {
      const point = frontier[index];
      const region = regionAt(point.x, point.y);
      const center = stageOneRegions[region].center;
      if (Math.hypot(point.x - center.x, point.y - center.y) < 150) reached.add(region);
      if (reached.size === 8) break;
      for (const [dx, dy] of [[24, 0], [-24, 0], [0, 24], [0, -24]]) {
        const x = point.x + dx;
        const y = point.y + dy;
        if (x < bounds.x || y < bounds.y || x >= bounds.x + bounds.width || y >= bounds.y + bounds.height) continue;
        const key = `${x},${y}`;
        if (visited.has(key) || world.collision.blocked(x, y, 13)) continue;
        visited.add(key);
        frontier.push({ x, y });
      }
    }
    assert.deepEqual([...reached].sort(), Object.keys(stageOneRegions).sort());
  } finally { world.chunks.dispose(); }
});

test('roads reach each district and authored entrances stay walkable', () => {
  const reachable = new Set(['landing']);
  for (let scan = 0; scan < routes.length; scan++) {
    for (const { from, to, kind } of routes) {
      if (kind === 'water') continue;
      if (reachable.has(from)) reachable.add(to);
      if (reachable.has(to)) reachable.add(from);
    }
  }
  for (const id of Object.keys(stageOneRegions)) {
    if (id === 'meadow') assert.ok(reachable.has('landing'));
    else assert.ok(reachable.has(id), id);
  }
  const world = new WorldManager();
  try {
    for (const { id, entrance } of structures) {
      world.update(entrance, 0);
      world.prime(viewAt(entrance));
      assert.ok(!world.collision.blocked(entrance.x, entrance.y, 13), id);
    }
  } finally { world.chunks.dispose(); }
});

test('seeded clusters stay unique at chunk seams and keep reserved ground clear', () => {
  const world = new WorldManager(stageOneSeed + 1);
  const view = viewAt(stageOneStart, 3200, 3000);
  const cells = chunksIn(view, 120);
  const chunks = cells.map(({ x, y }) => generateChunk(x, y, world.state.seed));
  const regenerated = cells.slice().reverse().map(({ x, y }) => generateChunk(x, y, world.state.seed)).reverse();
  const props = chunks.flatMap((chunk) => chunk.props);
  const procedural = props.filter(({ id }) => id.startsWith('cluster/'));
  assert.ok(procedural.length > 25);
  assert.equal(new Set(props.map(({ id }) => id)).size, props.length);
  assert.deepEqual(regenerated.map((chunk) => [chunk.ground, chunk.accents, chunk.props, chunk.clusters, chunk.spawns]),
    chunks.map((chunk) => [chunk.ground, chunk.accents, chunk.props, chunk.clusters, chunk.spawns]));
  assert.notDeepEqual(generateChunk(cells[0].x, cells[0].y, stageOneSeed).ground, chunks[0].ground);
  for (const prop of procedural) {
    assert.notEqual(surfaceAt(prop.x, prop.y, world.state.seed), 'water');
    if (!propFootprints(prop).length) continue;
    assert.equal(surfaceAt(prop.x, prop.y, world.state.seed), 'grass');
    assert.equal(reservedSite(prop.x, prop.y, 24), false);
  }
  for (const prop of authoredProps) {
    if (['boat', 'dock', 'bridge', 'reeds'].includes(prop.art) || !propFootprints(prop).length) continue;
    assert.notEqual(surfaceAt(prop.x, prop.y, stageOneSeed), 'water', prop.id);
  }
  for (const spawn of chunks.flatMap((chunk) => chunk.spawns)) assert.equal(reservedSite(spawn.x, spawn.y, 18), false);
});

test('normal waves use seeded spawns beyond the camera', () => {
  const run = fixture();
  const map = run.world.stageOne;
  try {
    const view = viewAt(run.player);
    const center = chunkAt(run.player);
    for (let y = center.y - 1; y <= center.y + 1; y++) for (let x = center.x - 1; x <= center.x + 1; x++) map.chunks.ensure({ x, y });
    run.enemies = [];
    run.spawnTimer = 0;
    advanceRun(run, .02, idle, undefined, undefined, view);
    assert.ok(run.enemies.length > 0);
    for (const enemy of run.enemies) {
      assert.ok(enemy.x < view.x || enemy.x > view.x + view.width || enemy.y < view.y || enemy.y > view.y + view.height);
      assert.ok(map.active(enemy));
    }
  } finally { map.chunks.dispose(); }
});

test('map exploration keeps explored terrain as distant terrain fades and starts fresh per run', () => {
  const run = fixture(true);
  const fresh = fixture(true);
  const start = { ...run.player };
  const distant = { x: start.x + 1024, y: start.y };
  try {
    assert.ok(run.exploration.seen(start));
    assert.ok(run.exploration.visible(start));
    assert.ok(!run.exploration.seen(distant));

    Object.assign(run.player, distant);
    advanceRun(run, .02, idle, undefined, undefined, viewAt(distant));
    assert.ok(run.exploration.seen(start));
    assert.ok(!run.exploration.visible(start));
    assert.ok(run.exploration.seen(distant));
    assert.ok(run.exploration.visible(distant));
    assert.ok(!fresh.exploration.seen(distant));

    run.phase = 'map';
    const before = run.elapsed;
    advanceRun(run, .04, { x: 1, y: 0 }, undefined, undefined, viewAt(distant));
    assert.equal(run.elapsed, before);
    assert.equal(run.player.x, distant.x);
  } finally {
    run.world.stageOne.chunks.dispose();
    fresh.world.stageOne.chunks.dispose();
  }
});

test('level-up takes the doubled experience and carries excess into the next level', () => {
  const run = fixture(true);
  const collect = (count) => {
    for (let index = 0; index < count; index++) {
      run.pickups.push({ x: run.player.x, y: run.player.y, kind: 'gem' });
    }
    advanceRun(run, .025, idle, undefined, undefined, viewAt(run.player));
  };
  try {
    assert.deepEqual([1, 2, 3].map(xpRequired), [30, 48, 66]);
    collect(5);
    assert.deepEqual([run.level, run.xp, run.phase], [1, 25, 'playing']);
    collect(1);
    assert.deepEqual([run.level, run.xp, run.phase], [2, 0, 'level-up']);
    pickUpgrade(run, run.choices[0].id);
    collect(10);
    assert.deepEqual([run.level, run.xp, run.phase], [3, 2, 'level-up']);
  } finally { run.world.stageOne.chunks.dispose(); }
});
