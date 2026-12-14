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
const { advanceRoom, changeBoard, createDungeonRun, createRaidRun, dungeonTick, endDungeon, enterRoom, moveFighter, moveRaidFighter, nextWave, boardChangeCooldown } =
  await vite.ssrLoadModule('/src/game/dungeon/run.ts');
const { autoFuse, autoPlaceSkills, boardIssue, claimRaidReward, createRaidBoard, equippableSkills, floorPoint, fuse, fusionMatches, putCrew, putSkill, rowSP } =
  await vite.ssrLoadModule('/src/game/dungeon/raid-board.ts');

const { enemyTarget } = await vite.ssrLoadModule('/src/game/dungeon/enemy-field.ts');
const { dungeonProjection, projectDungeonPoint } = await vite.ssrLoadModule('/src/dungeon-projection.ts');
const { floorMarkup, previewSkillSP } = await vite.ssrLoadModule('/src/dungeon-raid-view.ts');
const { nextRaidEncounter, readinessMarkup } = await vite.ssrLoadModule('/src/dungeon-prep-view.ts');
const { hit } = await vite.ssrLoadModule('/src/game/dungeon/combat-state.ts');

const empty = () => Array(9).fill(null);

test('preparation previews the real next wave and keeps unknown ambush data hidden', () => {
  const board = createRaidBoard();
  const run = createRaidRun(board);
  const entrance = nextRaidEncounter();
  assert.equal(entrance.room.name, '감옥 입구');
  assert.deepEqual(entrance.wave.groups, [{ kind: 'recruit', count: 7 }]);
  run.room = 1;
  run.phase = 'between-waves';
  run.wave = 3;
  const between = nextRaidEncounter(run);
  assert.equal(between.waveNumber, 5);
  assert.equal(between.waveCount, 10);
  assert.ok(between.wave.groups.some(({ kind }) => kind === 'rifle'));
  run.phase = 'won-room';
  run.room = 2;
  const event = nextRaidEncounter(run);
  assert.equal(event.room.kind, 'event');
  assert.equal(event.wave, undefined);
  assert.equal(putCrew(board, 'wanderer', 4), true);
  assert.match(readinessMarkup(board, []), /발동 불가 <b>1/);
});

test('combat feedback reports absorbed damage and the logical hit point without changing damage rules', () => {
  const run = createRaidRun(createRaidBoard());
  const fighter = run.party.find(({ crew }) => crew === 'captain');
  const original = fighter.hp;
  fighter.shield = 5;
  hit(run, 'party', fighter, 12, 'fire', true);
  assert.equal(fighter.hp, original - 5);
  assert.equal(fighter.shield, 0);
  assert.deepEqual(run.events[0], {
    side: 'party', slot: fighter.slot, kind: 'damage', amount: 5, element: 'fire', blocked: 5,
    point: { x: fighter.x, y: fighter.y }, defeated: false, periodic: true,
  });
});

test('reprojecting the field changes screen positions while the same battle reaches the same result', () => {
  const run = createRaidRun(createRaidBoard());
  const resized = createRaidRun(createRaidBoard());
  const desktop = dungeonProjection(1280, 800, 1672, 941);
  const phone = dungeonProjection(568, 320, 1672, 941);
  const wide = dungeonProjection(844, 390, 1672, 941);
  const random = () => .5;
  for (const battle of [run, resized]) enterRoom(battle, true, random);
  for (const fighter of run.party) {
    assert.notDeepEqual(projectDungeonPoint(fighter, desktop), projectDungeonPoint(fighter, phone));
    for (const projection of [desktop, phone, wide]) {
      const point = projectDungeonPoint(fighter, projection);
      assert.ok(point.x >= projection.left && point.x <= projection.left + projection.width);
    }
  }
  for (let step = 0; step < 500 && run.phase === 'fighting'; step++) {
    const projection = [desktop, phone, wide][step % 3];
    for (const point of [...resized.party, ...resized.enemies]) projectDungeonPoint(point, projection);
    dungeonTick(run, random);
    dungeonTick(resized, random);
  }
  assert.equal(run.phase, 'won-room');
  assert.deepEqual(resized, run);
});

test('a skill swap forecasts both rows without changing the board and shows its range', () => {
  const board = createRaidBoard();
  assert.equal(putSkill(board, 'cannon', 4), '');
  const snapshot = structuredClone(board);
  const preview = previewSkillSP(board, 'cannon', 0, 4);
  assert.deepEqual(preview, [5, 4, 0]);
  const markup = floorMarkup(board, { skill: 'cannon', slot: 4 }, 1, []);
  assert.equal((markup.match(/data-raid="crew-slot-\d"/g) ?? []).length, 6);
  assert.equal((markup.match(/data-raid="skill-slot-\d"/g) ?? []).length, 9);
  assert.match(markup, /raid-range-area/);
  assert.match(markup, /1행 4→5\/6 SP · 2행 5→4 SP/);
  assert.deepEqual(board, snapshot);
  assert.equal(putSkill(board, 'cannon', 0, 4), '');
  assert.deepEqual([0, 1, 2].map((row) => rowSP(board, row)), preview);
});

test('the shared formation has six projected cells and SP is spent once per occupied skill slot', () => {
  const board = createRaidBoard();
  assert.equal(board.formation.length, 6);
  assert.equal(board.skills.length, 9);
  assert.equal(board.formation.filter(Boolean).length, 4);
  assert.equal(putCrew(board, 'captain', 5), true);
  assert.equal(board.formation.filter((crew) => crew === 'captain').length, 1);
  const run = createRaidRun(board);
  const { x, y } = run.party.find(({ crew }) => crew === 'captain');
  assert.deepEqual({ x, y }, floorPoint(1.5, 2.5));
  assert.equal(rowSP(board, 0), 4);
  assert.match(putSkill(board, 'spirit', 2), /SP/);
  assert.equal(board.skills[2], null);
  assert.equal(putSkill(board, 'pistol', 2), '');
  assert.equal(rowSP(board, 0), 6);
  assert.equal(putSkill(board, 'pistol', 0, 2), '');
  assert.equal(rowSP(board, 0), 6);
  assert.equal(board.skills[2], 'water');
  board.rowLimits[0] = 5;
  assert.match(boardIssue(board), /SP/);
  enterRoom(run, true, () => .5);
  assert.equal(run.phase, 'prepare');
});

test('auto placement keeps existing cards and fills each row within its shared SP budget', () => {
  const board = createRaidBoard();
  const stock = structuredClone(board.stock);
  const formation = [...board.formation];
  assert.deepEqual(autoPlaceSkills(board), ['pistol', 'rally']);
  assert.deepEqual(board.skills, ['water', 'cut', 'pistol', 'shield', 'sweep', 'rally', null, null, null]);
  assert.deepEqual([0, 1, 2].map((row) => rowSP(board, row)), [6, 6, 0]);
  assert.deepEqual(board.stock, stock);
  assert.deepEqual(board.formation, formation);
  assert.equal(boardIssue(board), '');
  assert.deepEqual(autoPlaceSkills(board), []);
});

test('auto placement skips duplicates, unowned skills, and skills for downed crew', () => {
  const board = createRaidBoard(['captain', 'wanderer', 'diva', null, 'giant', null]);
  board.stock.cut = 4;
  board.stock.pistol = 0;
  board.rowLimits[0] = 7;
  board.rowLimits[2] = 4;
  assert.deepEqual(autoPlaceSkills(board, ['diva']), ['spirit']);
  assert.deepEqual(board.skills, ['cut', 'water', 'spirit', 'shield', null, null, 'sweep', null, null]);
  assert.equal(board.stock.cut, 4);
  assert.deepEqual(autoPlaceSkills(board, ['diva']), []);
});

test('skill choices follow stock, the selected slot, and the SP cost of replacing an equipped skill', () => {
  const board = createRaidBoard();
  assert.deepEqual(equippableSkills(board, 2), ['pistol']);
  assert.deepEqual(equippableSkills(board, 5), ['rally']);
  assert.deepEqual(equippableSkills(board, 8), []);
  assert.deepEqual(equippableSkills(board), ['pistol', 'spirit', 'rally', 'cannon']);
  assert.deepEqual(equippableSkills(board, 0, ['captain']), ['spirit']);
  assert.equal(putSkill(board, 'pistol', 2), '');
  assert.deepEqual(equippableSkills(board, 2), []);
  assert.equal(putCrew(board, 'wanderer', 4), true);
  assert.deepEqual(equippableSkills(board, 8), ['spirit']);
});

test('only a living owner in the matching row can cast a skill during a wave', () => {
  const board = createRaidBoard();
  board.skills = empty();
  assert.equal(putSkill(board, 'pistol', 2), '');
  assert.equal(putSkill(board, 'spirit', 4), '');
  const run = createRaidRun(board);
  enterRoom(run, true, () => .5);
  assert.equal(moveRaidFighter(run, 'captain', 4), false);
  assert.equal(changeBoard(run, run.party[0], ['fire', ...Array(8).fill(null)]), false);
  const casts = [];
  for (let tick = 0; tick < 120 && run.phase === 'fighting'; tick++) {
    dungeonTick(run, () => .5);
    casts.push(...run.events.filter(({ kind }) => kind === 'skill'));
  }
  assert.ok(casts.length > 0);
  assert.ok(casts.every(({ slot, label }) => slot === 0 && label === '권총 사격'));
  assert.equal(board.revealed.includes('spirit'), false);
});

test('shared board fusion consumes ingredients atomically and cannot be repeated without new copies', () => {
  const board = createRaidBoard();
  assert.equal(putSkill(board, 'pistol', 2), '');
  const match = fusionMatches(board).find(({ id }) => id === 'precision');
  assert.ok(match);
  assert.equal(fuse(board, match), true);
  assert.equal(board.stock.cut, 0);
  assert.equal(board.stock.pistol, 0);
  assert.equal(board.stock.precision, 1);
  assert.equal(board.skills[2], null);
  assert.equal(rowSP(board, 0), 5);
  assert.equal(fuse(board, match), false);
  const state = structuredClone(board);
  assert.equal(autoFuse(board, 'precision'), false);
  assert.deepEqual(board, state);
});

test('automatic fusion can reposition a material but leaves unrelated skills in place', () => {
  const board = createRaidBoard(['captain', null, 'diva', 'giant', 'wanderer', null]);
  assert.equal(putSkill(board, 'pistol', 6), '');
  assert.equal(autoFuse(board, 'precision'), true);
  assert.equal(board.skills[0], 'precision');
  assert.equal(board.skills[6], null);
  assert.equal(board.skills[3], 'shield');
  assert.equal(board.skills[4], 'sweep');
});

test('the original route awards a shared skill once and the next room preserves the selected reward', () => {
  const board = createRaidBoard();
  const run = createRaidRun(board);
  enterRoom(run, true, () => .5);
  for (let ticks = 0; ticks < 500 && run.phase === 'fighting'; ticks++) dungeonTick(run, () => .5);
  assert.equal(run.phase, 'won-room');
  assert.equal(board.reward.length, 3);
  advanceRoom(run);
  assert.equal(run.room, 0);
  const choice = board.reward[0];
  const before = board.stock[choice];
  assert.equal(claimRaidReward(board, choice), true);
  assert.equal(claimRaidReward(board, choice), false);
  advanceRoom(run);
  assert.equal(run.room, 1);
  assert.equal(board.stock[choice], before + 1);
});

test('a fused three-row party can clear the full dungeon and reach a jailer wave', () => {
  const board = createRaidBoard(['wanderer', null, 'diva', 'giant', null, 'captain']);
  assert.equal(putSkill(board, 'cannon', 4), '');
  assert.equal(putSkill(board, 'pistol', 8), '');
  assert.equal(putSkill(board, 'spirit', 1), '');
  for (const match of fusionMatches(board)) assert.equal(fuse(board, match), true);
  const run = createRaidRun(board);
  const random = () => .5;
  let sawJailer = false;
  for (let turns = 0; turns < 10_000 && run.phase !== 'cleared' && run.phase !== 'defeat'; turns++) {
    if (run.phase === 'prepare') enterRoom(run, true, random);
    else if (run.phase === 'between-waves') nextWave(run);
    else if (run.phase === 'won-room') {
      if (board.reward.length) claimRaidReward(board, board.reward[0]);
      advanceRoom(run);
    }
    dungeonTick(run, random);
    sawJailer ||= run.enemies.some(({ kind }) => kind === 'jailer');
  }
  assert.equal(sawJailer, true);
  assert.equal(run.phase, 'cleared');
  assert.equal(run.room, rooms.length - 1);
});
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

const seeded = (initial = 4) => {
  let state = initial;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
};

function playWave(run, random, visit = () => {}) {
  for (let step = 0; step < 1800 && run.phase === 'fighting'; step++) {
    dungeonTick(run, random);
    visit(run);
  }
  assert.notEqual(run.phase, 'fighting', 'wave finishes in under 90 simulated seconds');
}

test('each row supports zero through four sailors and distributes them around its center', () => {
  for (let frontCount = 0; frontCount <= 4; frontCount++) {
    const ids = ['captain', 'giant', 'wanderer', 'diva'];
    const plan = Array(8).fill(null);
    ids.forEach((id, index) => { plan[index < frontCount ? index : 4 + index - frontCount] = id; });
    const run = createDungeonRun(plan, []);
    assert.equal(run.party.filter(({ slot }) => slot < 4).length, frontCount);
    for (const row of [run.party.filter(({ slot }) => slot < 4), run.party.filter(({ slot }) => slot >= 4)]) {
      if (!row.length) continue;
      assert.ok(Math.abs(row.reduce((sum, member) => sum + member.y, 0) / row.length - .676) < 1e-8);
      assert.equal(new Set(row.map(({ y }) => y)).size, row.length);
    }
    const first = run.party.find((member) => member.slot < 4);
    const last = run.party.find((member) => member.slot >= 4);
    if (first && last) assert.ok(first.x > last.x);
  }
});

test('eight-slot migration keeps the previously saved front and back rows', () => {
  const legacy = ['giant', null, 'captain', 'diva'];
  assert.deepEqual(normalizeProgress({ formation: legacy }).formation, ['giant', null, null, null, 'captain', 'diva', null, null]);
  const run = createDungeonRun(defaultFormation, []);
  const original = run.party.find(({ crew }) => crew === 'captain');
  assert.ok(moveFighter(run, 'captain', 7));
  assert.equal(original.slot, 7);
  assert.equal(moveFighter(run, 'captain', 3, 'remote'), false);
  enterRoom(run, true);
  assert.equal(moveFighter(run, 'captain', 3), false);
});

test('enemies spawn in batches, use multiple lanes, move toward the defense and hit again', () => {
  const run = createDungeonRun([null, null, null, null, 'captain'], []);
  run.auto = false;
  enterRoom(run, true);
  assert.equal(run.enemies.length, 0);
  for (let step = 0; step < 55; step++) dungeonTick(run, () => .5);
  const ids = run.enemies.map(({ slot }) => slot);
  assert.ok(ids.length > 3 && new Set(ids).size === ids.length);
  assert.ok(run.enemies.every(({ x }) => x > .68));
  assert.ok(new Set(run.enemies.map(({ y }) => Math.round(y * 10))).size >= 3);
  assert.equal(enemyTarget(run.enemies[0], run.party).slot, 4);
  let contacts = 0;
  for (let step = 0; step < 350 && run.phase === 'fighting'; step++) {
    dungeonTick(run, () => .5);
    contacts += run.events.filter(({ side, kind }) => side === 'party' && kind === 'damage').length;
  }
  assert.ok(contacts >= 2);
  assert.ok(run.party[0].hp < run.party[0].maxHp);
});

test('enemies face their target from either entrance and keep their facing when nearly aligned', () => {
  for (const [entrance, facing] of [['right', 'left'], ['left', 'right']]) {
    const run = createDungeonRun(['captain'], []);
    run.auto = false;
    enterRoom(run, true);
    run.waves = [{ ...run.waves[0], direction: entrance }];
    const firstSpawn = run.spawn.next;
    while (run.tick < firstSpawn) dungeonTick(run, () => .5);
    const [enemy] = run.enemies;
    const [captain] = run.party;
    assert.equal(enemy.x > captain.x, entrance === 'right');
    assert.equal(enemy.facing, facing);
    enemy.x = captain.x + (entrance === 'right' ? -.004 : .004);
    dungeonTick(run, () => .5);
    assert.equal(enemy.facing, facing);
    enemy.x = captain.x + (entrance === 'right' ? -.1 : .1);
    dungeonTick(run, () => .5);
    assert.equal(enemy.facing, entrance);
  }
});

test('independent boards retain ownership and trigger discovery only on an actual cast', () => {
  const run = createDungeonRun(defaultFormation, []);
  const captain = run.party[0];
  const board = starterBoard(captain, 'fire', 'wind');
  assert.equal(changeBoard(run, captain, board, 'different-player'), false);
  assert.equal(changeBoard(run, captain, Array(9).fill('fire')), false);
  assert.ok(changeBoard(run, captain, board));
  assert.deepEqual(run.discoveries, []);
  assert.equal(run.party[1].board.every((card) => card === null), true);
  enterRoom(run, true);
  let areaHit = false;
  let projectile = false;
  playWave(run, seeded(), (active) => {
    areaHit ||= active.events.filter(({ kind, element }) => kind === 'damage' && element === 'fire').length > 1;
    projectile ||= active.projectiles.length > 0;
  });
  assert.ok(run.discoveries.includes('gust') && run.discoveries.includes('flame'));
  assert.ok(areaHit && projectile);
});

test('independent skill deadlines survive mid-wave board changes and policy lockout', () => {
  const run = createDungeonRun(['captain'], []);
  const fighter = run.party[0];
  const board = starterBoard(fighter, 'fire');
  assert.ok(changeBoard(run, fighter, board));
  enterRoom(run, true);
  const deadline = fighter.ready.flame;
  assert.ok(changeBoard(run, fighter, emptyBoard()));
  assert.equal(changeBoard(run, fighter, board), false);
  for (let step = 0; step < boardChangeCooldown; step++) dungeonTick(run);
  run.rules.allowCombatEdits = false;
  assert.equal(changeBoard(run, fighter, board), false);
  run.rules.allowCombatEdits = true;
  assert.ok(changeBoard(run, fighter, board));
  assert.equal(fighter.ready.flame, deadline);
});

test('the seven-room route is beatable, corridor defends ten waves, and readiness does not run itself', () => {
  const run = createDungeonRun(defaultFormation, []);
  const starters = [
    ['fire', 'wind'], ['earth'], ['lightning', 'wind'], ['water', 'shadow'],
  ];
  run.party.forEach((fighter, index) => changeBoard(run, fighter, starterBoard(fighter, ...starters[index])));
  const random = seeded();
  let reachedBoss = false;
  let bossCast = false;
  let peak = 0;
  let waveCount = 0;
  for (let index = 0; index < rooms.length; index++) {
    assert.equal(run.room, index);
    enterRoom(run, true, random);
    while (run.phase === 'fighting') {
      playWave(run, random, (active) => {
        peak = Math.max(peak, active.enemies.length);
        assert.ok(active.enemies.length <= active.waves[active.wave].cap);
        reachedBoss ||= active.enemies.some(({ kind }) => kind === 'jailer');
        bossCast ||= active.log.some((message) => message.startsWith('간수장 · '));
      });
      if (index === 1) waveCount++;
      if (run.phase !== 'between-waves') break;
      const before = run.tick;
      dungeonTick(run, random);
      assert.equal(run.tick, before);
      assert.equal(run.enemies.length, 0);
      nextWave(run);
    }
    assert.equal(run.phase, index === rooms.length - 1 ? 'cleared' : 'won-room', rooms[index].name);
    if (index === 2) assert.equal(run.drops.length, 4);
    if (run.phase === 'won-room') advanceRoom(run);
  }
  assert.equal(waveCount, 10);
  assert.ok(peak >= 14 && reachedBoss && bossCast);
  assert.ok(run.gold > 0 && run.discoveries.includes('flame'));
});

test('treasure, roster-owned drops and session cleanup preserve the permanent spell book', () => {
  const run = createDungeonRun(defaultFormation, []);
  run.room = 1;
  enterRoom(run, true, () => 0);
  playWave(run, () => 0);
  assert.equal(run.drops.length, 10);
  const before = run.drops.length;
  dungeonTick(run, () => 0);
  assert.equal(run.drops.length, before);
  endDungeon(run);
  assert.equal(run.phase, 'retreated');
  const next = createDungeonRun(defaultFormation, ['flame']);
  assert.deepEqual(next.party[0].stock, crewStats.captain.starter);
  assert.equal(next.party[0].board.every((card) => card === null), true);
  assert.deepEqual(next.discoveries, ['flame']);
  const profile = freshProgress();
  profile.discovered = ['flame'];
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
  assert.deepEqual(heroMotions(captain, 'fighting', true, [{ ...event('skill'), motion: 'attack' }]), ['attack']);
  assert.deepEqual(heroMotions(captain, 'won-room', true, [event('attack')]), ['attack', 'victory']);
  captain.hp = 0;
  assert.deepEqual(heroMotions(captain, 'fighting', true, [event('damage', 12)]), ['down']);
});

test('the dungeon floor uses a bounded perspective scale for both sides', async () => {
  const { dungeonSceneFor, floorSpriteScale } = await vite.ssrLoadModule('/src/dungeon-scenes.ts');
  assert.equal(floorSpriteScale(.47), floorSpriteScale(.505));
  assert.equal(floorSpriteScale(.92), floorSpriteScale(.865));
  assert.ok(floorSpriteScale(.65) > floorSpriteScale(.56));
  assert.ok(dungeonSceneFor().heroSize > dungeonSceneFor().enemySize);
});
