import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());

const { boardFits, emptyBoard, neededElements, placeRecipe, recipeFor, resolveBoard } = await vite.ssrLoadModule('/src/game/dungeon/cards.ts');
const { crewStats, defaultFormation, rooms } = await vite.ssrLoadModule('/src/game/dungeon/chapter.ts');
const { freshProgress, normalizeProgress } = await vite.ssrLoadModule('/src/game/dungeon/progress.ts');
const { advanceRoom, changeBoard, createDungeonRun, dungeonTick, endDungeon, enterRoom, targetUnits } =
  await vite.ssrLoadModule('/src/game/dungeon/run.ts');

const empty = () => Array(9).fill(null);
function starterBoard(formation, first, second) {
  const board = empty();
  board.fill(first, 0, 3);
  if (second) board.fill(second, 6, 9);
  assert.equal(boardFits(board, formation.stock), true);
  return board;
}

test('rotations, diagonals and priorities resolve distinct skills without repeating a single spell', () => {
  assert.deepEqual(resolveBoard(['fire', 'water', 'fire']).map(({ id }) => id), ['vapor']);
  assert.deepEqual(resolveBoard(['fire', null, null, null, 'fire', null, null, null, 'fine-fire']),
    [{ id: 'flame', cells: [0, 4, 8], power: 2 }]);
  assert.deepEqual(resolveBoard(['fire', 'fire', 'fire', null, null, null, 'wind', 'wind', 'wind']).map(({ id }) => id), ['flame', 'gust']);
  assert.equal(resolveBoard(Array(9).fill('fire')).length, 1);
  assert.equal(resolveBoard(Array(9).fill('fire'))[0].id, 'fireball');
  const rotatedL = ['fire', 'fire', 'fire', 'wind', null, null, null, null, null];
  assert.equal(resolveBoard(rotatedL)[0].id, 'wildfire');
});

test('auto assembly preserves existing combinations, reports conflicts, and leaves shortages untouched', () => {
  const stock = { fire: 8, wind: 3, water: 1 };
  const original = ['fire', 'fire', 'fire', null, null, null, null, null, null];
  const keep = placeRecipe('gust', original, stock);
  assert.deepEqual(keep.lost, []);
  assert.deepEqual(resolveBoard(keep.board).map(({ id }) => id), ['flame', 'gust']);
  assert.equal(boardFits(keep.board, stock), true);
  const ring = placeRecipe('fireball', original, stock);
  assert.ok(ring.lost.includes('flame'));
  assert.equal(boardFits(ring.board, stock), true);
  assert.deepEqual(neededElements('tide', stock), [{ element: 'water', count: 2 }]);
  assert.equal(placeRecipe('tide', original, stock), undefined);
  assert.deepEqual(original, ['fire', 'fire', 'fire', null, null, null, null, null, null]);
});

test('independent stocks and ownership prevent extra cards, and combat discoveries start at first cast', () => {
  const run = createDungeonRun(defaultFormation, []);
  const captain = run.party[0];
  const board = starterBoard(captain, 'fire', 'wind');
  assert.equal(changeBoard(run, captain, board, 'different-player'), false);
  assert.equal(changeBoard(run, captain, Array(9).fill('fire')), false);
  assert.ok(changeBoard(run, captain, board));
  assert.deepEqual(run.discoveries, []);
  assert.equal(run.party[1].board.every((card) => card === null), true);
  enterRoom(run, true);
  for (let tick = 0; tick < 2; tick++) dungeonTick(run, () => .5);
  assert.ok(run.discoveries.includes('gust'));
  assert.ok(run.events.some((entry) => entry.kind === 'discovery' && entry.label === recipeFor('gust').name));
  assert.ok(run.events.some(({ kind, side }) => kind === 'damage' && side === 'enemy'));
});

test('taking out a spell and restoring it does not reset its cooldown', () => {
  const run = createDungeonRun(['captain', null, null, null], []);
  const fighter = run.party[0];
  const board = starterBoard(fighter, 'fire');
  assert.ok(changeBoard(run, fighter, board));
  enterRoom(run, true);
  dungeonTick(run);
  const deadline = fighter.ready.flame;
  assert.ok(changeBoard(run, fighter, emptyBoard()));
  assert.equal(changeBoard(run, fighter, board), false);
  dungeonTick(run);
  dungeonTick(run);
  assert.ok(changeBoard(run, fighter, board));
  assert.equal(fighter.ready.flame, deadline);
  // The next actual cast starts a fresh cooldown.
  dungeonTick(run);
  assert.equal(fighter.ready.flame, run.tick + recipeFor('flame').cooldown);
});

test('all seven rooms can be cleared; recovery, optional ambush, loot and a large boss work', () => {
  const run = createDungeonRun(defaultFormation, []);
  const starters = [
    ['fire', 'wind'], ['earth'], ['lightning', 'wind'], ['water', 'shadow'],
  ];
  run.party.forEach((fighter, index) => changeBoard(run, fighter, starterBoard(fighter, ...starters[index])));
  const random = () => .28;
  for (let index = 0; index < rooms.length; index++) {
    assert.equal(run.room, index);
    const before = run.party.reduce((sum, { hp }) => sum + hp, 0);
    enterRoom(run, true, random);
    if (index === 3) assert.equal(run.phase, 'fighting');
    if (index === 4) assert.ok(run.party.reduce((sum, { hp }) => sum + hp, 0) > before);
    if (index === 6) assert.deepEqual(run.enemies[0].footprint, [0, 1]);
    for (let turn = 0; turn < 90 && run.phase === 'fighting'; turn++) dungeonTick(run, random);
    assert.equal(run.phase, index === rooms.length - 1 ? 'cleared' : 'won-room', rooms[index].name);
    if (index === 2) assert.equal(run.drops.length, 4);
    if (run.phase === 'won-room') advanceRoom(run);
  }
  assert.ok(run.gold > 0);
  assert.ok(run.discoveries.includes('flame'));
});

test('targeting falls back to the remaining row, and leaving discards the session inventory', () => {
  const run = createDungeonRun(defaultFormation, []);
  assert.equal(targetUnits(run.party, 'back')[0].slot, 2);
  run.party[2].hp = run.party[3].hp = 0;
  assert.equal(targetUnits(run.party, 'back')[0].slot, 0);
  run.party[0].stock['fine-fire'] = 14;
  const discovery = ['flame'];
  endDungeon(run);
  assert.equal(run.phase, 'retreated');
  const next = createDungeonRun(defaultFormation, discovery);
  assert.deepEqual(next.party[0].stock, crewStats.captain.starter);
  assert.equal(next.party[0].board.every((card) => card === null), true);
  assert.deepEqual(next.discoveries, discovery);
  const profile = freshProgress();
  profile.discovered = discovery;
  profile.favorites.captain = ['flame'];
  profile.presets.captain = [{ name: '불꽃', board: starterBoard(next.party[0], 'fire') }];
  assert.deepEqual(normalizeProgress(JSON.parse(JSON.stringify(profile))), profile);
});

test('dungeon art uses the source frame counts and a safe idle for the flagged hit clip', async () => {
  const { heroAssetId, heroAnimation, heroFrame, elementIcon } = await vite.ssrLoadModule('/src/dungeon-hero-art.ts');
  assert.deepEqual(heroFrame, { width: 128, height: 96, x: 64, y: 82 });
  assert.deepEqual(heroAssetId, { captain: 'junghoon', wanderer: 'byeonggeon', diva: 'chanmi', giant: 'gyeonghun' });
  assert.equal(heroAnimation('captain', 'attack').frames, 6);
  assert.equal(heroAnimation('wanderer', 'attack').frames, 5);
  assert.equal(heroAnimation('diva', 'cast').frames, 6);
  assert.equal(heroAnimation('giant', 'cast').frames, 5);
  const hit = heroAnimation('wanderer', 'hit');
  assert.equal(hit.substitutesIdle, true);
  assert.equal(hit.url, heroAnimation('wanderer', 'idle').url);
  assert.ok(elementIcon('shadow'));
});

test('hero artwork selects distinct state clips without influencing the battle rules', async () => {
  const { heroMotions } = await vite.ssrLoadModule('/src/dungeon-hero-motion.ts');
  const run = createDungeonRun(defaultFormation, []);
  const captain = run.party[0];
  const event = (kind, amount) => ({ side: 'party', slot: captain.slot, kind, amount });
  assert.deepEqual(heroMotions(captain, 'prepare', false, []), ['idle']);
  assert.deepEqual(heroMotions(captain, 'fighting', true, [event('attack')]), ['attack']);
  assert.deepEqual(heroMotions(captain, 'fighting', true, [event('skill'), event('shield'), event('damage', 3)]), ['cast', 'defend', 'hit']);
  assert.deepEqual(heroMotions(captain, 'won-room', true, [event('attack')]), ['attack', 'victory']);
  captain.hp = 0;
  assert.deepEqual(heroMotions(captain, 'fighting', true, [event('damage', 12)]), ['down']);
});
