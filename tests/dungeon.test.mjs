import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false },
});
after(() => vite.close());
const path = '/src/game/dungeon/';
const { createExpedition, setCrew, equipExpeditionCard, reinforceExpeditionCard, readyExpedition,
  enterExpeditionRoom, nextExpeditionWave, tickExpedition, expeditionStep, isBossWave, claimExpeditionCard, buyExpeditionCard,
  drawExpeditionCard, advanceExpedition, growCrew, roomWaves } = await vite.ssrLoadModule(path + 'expedition.ts');
const { resolveSkill, buildWithCard, cardOptions, spareCards } = await vite.ssrLoadModule(path + 'expedition-build.ts');
const { freshGrowth, normalizeGrowth, freePoints } = await vite.ssrLoadModule(path + 'expedition-growth.ts');
const { fieldDistance, harborCaptainPhase, simulateExpeditionStep } = await vite.ssrLoadModule(path + 'expedition-combat.ts');
const { chapterScenes } = await vite.ssrLoadModule('/src/dungeon-scenes.ts');
const { chapterActors, sheetCells } = await vite.ssrLoadModule('/src/dungeon-chapter-sprites.ts');
const { stagingX, dungeonProjection, followDungeonParty, projectDungeonPoint, zoomDungeonProjection } = await vite.ssrLoadModule('/src/dungeon-projection.ts');

const { spawnOrder } = await vite.ssrLoadModule(path + 'waves.ts');

const constant = () => .42;
function seed(value = 319) {
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 2 ** 32;
  };
}
const slot = (kind, index = 0) => ({ kind, index });
const castFor = (run, id, index) => resolveSkill(run.builds[id], index, run.inventory, run.growth[id]);

function fight(run, random = constant, step = () => {}) {
  for (let attempts = 0; attempts < 4800 && run.phase === 'fighting'; attempts++) {
    tickExpedition(run, random);
    step(run);
  }
  assert.notEqual(run.phase, 'fighting', 'wave reaches a terminal or maintenance phase');
}

function fullCrew() {
  const run = createExpedition();
  assert.equal(setCrew(run, 1, 'giant'), true);
  assert.equal(setCrew(run, 2, 'wanderer'), true);
  assert.equal(setCrew(run, 3, 'diva'), true);
  for (const [crew, kind, index, card] of [
    ['captain', 'link', 0, 'repeat'], ['captain', 'base', 1, 'shot'], ['captain', 'trait', 0, 'ember'],
    ['giant', 'link', 0, 'shock'], ['giant', 'base', 1, 'cannon'], ['wanderer', 'link', 0, 'track'],
    ['wanderer', 'base', 1, 'spirit'], ['diva', 'base', 1, 'remedy'], ['diva', 'link', 0, 'duration'], ['diva', 'trait', 0, 'tide'],
  ]) assert.equal(equipExpeditionCard(run, crew, slot(kind, index), card), '');
  return run;
}

test('only four distinct crew can deploy and their builds survive removal', () => {
  const run = fullCrew();
  assert.equal(setCrew(run, 4, 'captain'), false);
  assert.equal(setCrew(run, 1, 'captain'), false);
  const stats = run.party.find(({ crew }) => crew === 'giant');
  stats.hp -= 13;
  assert.equal(setCrew(run, 1, null), true);
  assert.equal(setCrew(run, 1, 'giant'), true);
  assert.equal(run.party.find(({ crew }) => crew === 'giant').hp, stats.maxHp - 13);
  assert.equal(run.party.find(({ crew }) => crew === 'giant').skills[1].base, 'cannon');
  assert.equal(new Set(run.party.map(({ x, y }) => `${x}-${y}`)).size, 4);
});

test('compatible card pairs resolve automatically with no consumption and return a displaced link', () => {
  const run = createExpedition();
  assert.equal(equipExpeditionCard(run, 'captain', slot('link'), 'repeat'), '');
  assert.equal(castFor(run, 'captain', 0).repeats, 2);
  assert.equal(run.inventory.copies.repeat, 1);
  assert.equal(spareCards(run.inventory, run.builds, 'repeat'), 0);
  assert.equal(buildWithCard(run.builds.captain, slot('base'), 'shot').pairs[0].link, null);
  assert.equal(equipExpeditionCard(run, 'captain', slot('base'), 'shot'), '');
  assert.equal(spareCards(run.inventory, run.builds, 'repeat'), 1);
  assert.equal(castFor(run, 'captain', 0).base, 'shot');
  assert.equal(equipExpeditionCard(run, 'captain', slot('base'), null), '');
  assert.equal(castFor(run, 'captain', 0), null);
  assert.equal(spareCards(run.inventory, run.builds, 'shot'), 1);
});

test('loadout exposes only compatible owned cards and protects roles and duplicate counts', () => {
  const run = fullCrew();
  assert.deepEqual(cardOptions(run.builds, run.inventory, 'captain', slot('base', 2)), []);
  assert.match(equipExpeditionCard(run, 'captain', slot('base', 2), 'slash'), /남은/);
  assert.match(equipExpeditionCard(run, 'giant', slot('base', 2), 'shot'), /사용할 수 없는/);
  assert.match(equipExpeditionCard(run, 'captain', slot('link', 1), 'repeat'), /호환/);
  assert.match(equipExpeditionCard(run, 'captain', slot('link', 2), 'wide'), /호환/);
  run.inventory.copies.ember = 2;
  assert.match(equipExpeditionCard(run, 'captain', slot('trait', 1), 'ember'), /같은 특성/);
});

test('traits apply to the whole build and preview uses the combat resolver', () => {
  const run = fullCrew();
  const before = castFor(run, 'captain', 1);
  run.inventory.copies.gale = 1;
  assert.equal(equipExpeditionCard(run, 'captain', slot('trait', 1), 'gale'), '');
  assert.ok(castFor(run, 'captain', 1).cooldown < before.cooldown);
  assert.deepEqual(run.party[0].skills, [0, 1, 2].map((index) => castFor(run, 'captain', index)));
  assert.deepEqual(run.party[0].skills[0].traits, run.party[0].skills[1].traits);
});

test('reinforcement spends spare copies and preserves equipped cards', () => {
  const run = fullCrew();
  const before = castFor(run, 'captain', 0).power;
  run.inventory.copies.slash = 2;
  assert.equal(reinforceExpeditionCard(run, 'slash'), false);
  run.inventory.copies.slash = 3;
  assert.equal(reinforceExpeditionCard(run, 'slash'), true);
  assert.equal(run.inventory.copies.slash, 1);
  assert.equal(run.inventory.upgrades.slash, 1);
  assert.ok(castFor(run, 'captain', 0).power > before);
  assert.equal(run.party[0].skills[0].base, 'slash');
});

test('growth is scoped to a crew and weapon and saves only legitimately linked nodes', () => {
  const growth = freshGrowth();
  growth.captain.xp = 6;
  const run = createExpedition(growth);
  assert.equal(equipExpeditionCard(run, 'captain', slot('base', 1), 'shot'), '');
  const sword = castFor(run, 'captain', 0).power;
  const gun = castFor(run, 'captain', 1).power;
  assert.equal(growCrew(run, 'captain', 'blade-power'), false);
  assert.equal(growCrew(run, 'captain', 'vitality'), true);
  assert.equal(growCrew(run, 'captain', 'blade-power'), true);
  assert.equal(growCrew(run, 'giant', 'blade-power'), false);
  assert.ok(castFor(run, 'captain', 0).power > sword);
  assert.equal(castFor(run, 'captain', 1).power, gun);
  assert.equal(freePoints(run.growth.captain), 1);
  assert.deepEqual(normalizeGrowth({ captain: { xp: 6, nodes: ['blade-speed', 'unknown', 'vitality'] } }).captain.nodes, ['vitality']);
});

test('parties advance and enemies approach through different depths before attacking', () => {
  const run = createExpedition();
  assert.equal(equipExpeditionCard(run, 'captain', slot('link'), 'repeat'), '');
  const x = run.party[0].x;
  assert.equal(enterExpeditionRoom(run), false);
  assert.equal(readyExpedition(run), true);
  assert.equal(enterExpeditionRoom(run, seed()), true);
  assert.equal(setCrew(run, 1, null), false);
  assert.match(equipExpeditionCard(run, 'captain', slot('base', 1), null), /정비/);
  const random = seed();
  while (!run.enemies.length) tickExpedition(run, random);
  const first = run.enemies[0];
  const original = first.x;
  assert.ok(run.party[0].x > x);
  assert.ok(first.x > run.party[0].x);
  tickExpedition(run, random);
  assert.ok(first.x < original);
  assert.ok(fieldDistance(first, run.party[0]) > .2);
  let lastCast = -100;
  let second = false;
  fight(run, random, (state) => {
    const next = state.events.find((event) => event.kind === 'skill' && event.side === 'party' && event.slot === 0 && event.skillSlot === 0);
    if (!next) return;
    assert.equal(next.skill.repeats, 2);
    if (lastCast >= 0) {
      second = true;
      assert.ok(state.tick - lastCast >= Math.round(next.skill.cooldown / expeditionStep));
    }
    lastCast = state.tick;
  });
  assert.ok(second);
  assert.equal(run.phase, 'between-waves');
});

test('entrance reinforcements sustain a minute of combat and spread attacks through the field', () => {
  for (const run of [createExpedition(), fullCrew()]) {
    const random = seed(157);
    readyExpedition(run);
    enterExpeditionRoom(run, random);
    const contacts = [];
    let pressure = 0;
    fight(run, random, (state) => {
      for (const event of state.events) {
        if (event.kind !== 'damage') continue;
        if (event.side === 'enemy' && event.point) contacts.push(event.point);
        if (event.side === 'party') pressure += (event.amount ?? 0) + (event.blocked ?? 0);
      }
    });
    assert.equal(run.phase, 'between-waves');
    assert.ok(run.combatTicks * expeditionStep >= 60);
    assert.ok(run.combatTicks * expeditionStep < 90);
    assert.ok(run.defeated >= 20);
    assert.ok(run.stats.seen.includes('rifle') && run.stats.seen.includes('heavy'));
    assert.ok(pressure >= 10, 'the defending party takes damage or consumes protection');
    assert.ok(Math.max(...contacts.map(({ x }) => x)) - Math.min(...contacts.map(({ x }) => x)) >= 5);
    assert.ok(Math.max(...contacts.map(({ y }) => y)) - Math.min(...contacts.map(({ y }) => y)) >= .19);
  }
});

test('viewport scaling cannot change logical movement, combat, or reward rolls', () => {
  const base = fullCrew();
  const resized = fullCrew();
  const baseRandom = seed();
  const resizeRandom = seed();
  for (const run of [base, resized]) { readyExpedition(run); enterExpeditionRoom(run); }
  const dimensions = [[1280, 720], [844, 390], [568, 320]];
  fight(base, baseRandom);
  fight(resized, resizeRandom, ({ party, tick }) => {
    const [width, height] = dimensions[tick % dimensions.length];
    const point = projectDungeonPoint(party[0], dungeonProjection(width, height, 1672, 941));
    assert.ok(Number.isFinite(point.x));
  });
  assert.deepEqual(resized, base);
});

test('the castle gate reward must be claimed and shops spend gold once', () => {
  const run = fullCrew();
  readyExpedition(run);
  run.room = 2;
  enterExpeditionRoom(run);
  for (let wave = 0; wave < 3; wave++) {
    fight(run);
    if (wave < 2) assert.equal(nextExpeditionWave(run), true);
  }
  assert.equal(run.reward.length, 6);
  assert.equal(run.rewardPicks, 1);
  assert.equal(advanceExpedition(run), false);
  const reward = run.reward[0];
  const initial = run.inventory.copies[reward] ?? 0;
  assert.equal(claimExpeditionCard(run, 0), reward);
  assert.equal(claimExpeditionCard(run, 0), undefined);
  assert.equal(claimExpeditionCard(run, 1), undefined);
  assert.equal(run.inventory.copies[reward], initial + 1);
  const offer = run.offers[0];
  assert.equal(buyExpeditionCard(run, offer), false);
  run.gold = 5;
  assert.ok(drawExpeditionCard(run, constant));
  assert.equal(drawExpeditionCard(run, constant), undefined);
  run.gold = 7;
  assert.equal(buyExpeditionCard(run, offer), true);
  assert.equal(buyExpeditionCard(run, offer), false);
  assert.equal(run.gold, 0);
  assert.equal(advanceExpedition(run), true);
  assert.equal(run.room, 3);
  assert.equal(run.phase, 'prepare');
});

test('campaign can clear all seven rooms, reset wave cooldowns, and persist earned growth', () => {
  const run = fullCrew();
  const random = seed(58);
  readyExpedition(run);
  let waves = 0;
  const phases = new Set();
  for (let stage = 0; stage < 7; stage++) {
    assert.equal(enterExpeditionRoom(run, random), true);
    while (run.phase === 'fighting') {
      fight(run, random, state => {
        for (const enemy of state.enemies) if (enemy.kind === 'jailer') phases.add(harborCaptainPhase(enemy));
      });
      waves++;
      assert.notEqual(run.phase, 'defeat', `defeat in room ${run.room + 1} wave ${run.wave + 1}`);
      if (run.phase === 'between-waves') assert.equal(nextExpeditionWave(run), true);
    }
    if (run.reward.length) {
      const count = isBossWave(run.room, run.wave) ? 3 : 1;
      assert.equal(run.reward.length, 6);
      assert.equal(run.rewardPicks, count);
      for (let card = 0; card < count; card++) {
        assert.equal(advanceExpedition(run), false);
        assert.equal(claimExpeditionCard(run, card), run.reward[card]);
        assert.equal(claimExpeditionCard(run, card), undefined);
      }
    }
    assert.equal(advanceExpedition(run), true);
  }
  assert.equal(waves, 21);
  assert.deepEqual([...phases], [1, 2]);
  assert.equal(run.stats.kills.jailer, 1);
  assert.equal(run.phase, 'cleared');
  assert.ok(freePoints(run.growth.captain) > 0);
  const restarted = createExpedition(normalizeGrowth(run.growth));
  assert.equal(restarted.growth.captain.xp, run.growth.captain.xp);
  assert.equal(restarted.room, 0);
  assert.equal(restarted.gold, 0);
});

test('the seven scene assets and boss waves align and sprite cells can grow or span rows', () => {
  assert.equal(chapterScenes.length, 7);
  assert.ok(chapterScenes.every(({ backdrop }) => typeof backdrop.url === 'string' && backdrop.width === 2172 && backdrop.height === 724));
  for (let stage = 0; stage < 7; stage++) assert.equal(roomWaves(stage).length, 3);
  assert.equal(isBossWave(3, 2), true);
  assert.equal(isBossWave(6, 1), false);
  assert.equal(isBossWave(6, 2), true);
  assert.equal(harborCaptainPhase({ kind: 'jailer', hp: 159, maxHp: 315 }), 1);
  assert.equal(harborCaptainPhase({ kind: 'jailer', hp: 157, maxHp: 315 }), 2);
  const motion = chapterActors.swordsman.clips.idle;
  assert.equal(sheetCells(24 * 96, 96, motion).length, 24);
  assert.deepEqual(sheetCells(384, 192, { ...motion, columns: 4, rows: 2, first: 3, count: 3 }),
    [{ x: 288, y: 0, cell: 3 }, { x: 0, y: 96, cell: 4 }, { x: 96, y: 96, cell: 5 }]);
  assert.deepEqual(sheetCells(385, 96, motion), []);
});

test('defeat ends the simulation and starts a clean next run', () => {
  const run = createExpedition();
  readyExpedition(run);
  enterExpeditionRoom(run);
  run.party[0].hp = 0;
  assert.equal(tickExpedition(run, constant), 'defeat');
  const prior = run.tick;
  assert.equal(tickExpedition(run, constant), 'defeat');
  assert.equal(run.tick, prior);
  assert.equal(createExpedition().phase, 'launch');
});

test('wave density schedules groups by pack, preserves bosses, and can advance a quiet wave', () => {
  const wave = { interval: 1, cap: 3, density: { frequency: 2, population: 2, packSize: 2, maxQuietSeconds: .1 },
    patrols: [{ seconds: 3, groups: [{ kind: 'recruit', count: 2 }, { kind: 'jailer', count: 1 }] }] };
  const queue = spawnOrder(wave, 1);
  assert.deepEqual(queue.map(({ pack, afterSeconds }) => [pack, afterSeconds]), [[0, 3], [0, 3], [1, 4], [1, 4], [2, 5]]);
  assert.equal(queue.filter(({ kind }) => kind === 'jailer').length, 1);
  const run = createExpedition();
  run.queue = queue;
  simulateExpeditionStep(run, wave, constant);
  assert.equal(run.spawned, 0);
  simulateExpeditionStep(run, wave, constant);
  assert.equal(run.spawned, 2);
  assert.equal(run.enemies.length, 2);
  simulateExpeditionStep(run, wave, constant);
  assert.equal(run.spawned, 2);
});

test('letterbox-free landscape camera anchors the party while keeping its floor point on zoom', () => {
  const party = [{ x: 3.2, y: .702 }, { x: 3.35, y: .815 }];
  for (const [width, height] of [[1280, 720], [844, 390], [568, 320]]) {
    const scene = chapterScenes[0];
    const plain = dungeonProjection(width, height, scene.backdrop.width, scene.backdrop.height, scene.floor);
    const zoomed = zoomDungeonProjection(plain, 1.25);
    const camera = followDungeonParty(party, 0, zoomed, width);
    const center = projectDungeonPoint({ x: (party[0].x + party[1].x) / 2 - camera, y: .865 }, zoomed);
    assert.ok(center.x >= width * .30 - .01 && center.x <= width * .35 + .01);
    assert.ok(Math.abs(center.y - projectDungeonPoint({ x: 0, y: .865 }, plain).y) < .01);
    assert.deepEqual(party, [{ x: 3.2, y: .702 }, { x: 3.35, y: .815 }]);
  }
});

test('crew preview separates feet without changing world coordinates or attack positions', () => {
  const run = fullCrew();
  const before = structuredClone(run.party);
  const feet = run.party.map(hero => stagingX(run, hero)).sort((a,b) => a-b);
  assert.ok(feet.slice(1).every((x, i) => x - feet[i] > .08));
  assert.deepEqual(run.party, before);
  readyExpedition(run);
  enterExpeditionRoom(run, constant);
  for (const hero of run.party) assert.equal(stagingX(run, hero), hero.x);
});

test('prison floor follows the same projected distance after multiple tile crossings', async () => {
  const { corridorLayout } = await vite.ssrLoadModule('/src/dungeon-cinematic.ts');
  const { dungeonProjection, zoomDungeonProjection } = await vite.ssrLoadModule('/src/dungeon-projection.ts');
  for (const [w,h] of [[1280,720],[1280,800],[780,360],[800,360],[568,320]]) {
    for (const zoom of [.8,1,1.25]) {
      const p = zoomDungeonProjection(dungeonProjection(w,h,2172,724,{far:.749,near:.883}), zoom);
      const at = camera => corridorLayout(w,h,3,Math.max(zoom,1),p.top+p.height*.865,(camera+.36)*p.width);
      for (const camera of [-.45,0,.8,3,10]) {
        const a = at(camera), b = at(camera+.05);
        assert.ok(Math.abs(b.offset-a.offset+.05*p.width)<1e-8);
        assert.ok(a.first*a.span+a.offset<=0 && (a.first+2)*a.span+a.offset>=w);
        assert.ok(a.top<=0 && a.top+a.height>=h);
      }
    }
  }
});

test('only the prison opts into the cinematic corridor and captain clips match existing actions', async () => {
  const { chapterScenes } = await vite.ssrLoadModule('/src/dungeon-scenes.ts');
  const { swordStrike } = await vite.ssrLoadModule('/src/dungeon-hero-motion.ts');
  const { chapterActors } = await vite.ssrLoadModule('/src/dungeon-chapter-sprites.ts');
  assert.deepEqual(chapterScenes.filter(s=>s.cinema).map(s=>s.cinema.theme), ['prison']);
  assert.equal(new Set(['slash','cleave','rise','lunge'].map(swordStrike)).size,4);
  for (const base of ['slash','cleave','rise','lunge','shot']) assert.ok(chapterActors.swordsman.clips[swordStrike(base)]);
});

test('prison brute locks its throw and hits the intervening lane only on a slam', () => {
  const wave = roomWaves(0)[2];
  const run = createExpedition();
  const brute = spawnOrder(wave, 2).filter(entry => entry.kind === 'elite');
  assert.equal(brute.length, 1);
  run.queue = [{ ...brute[0], afterSeconds: 0 }];
  simulateExpeditionStep(run, wave, constant);
  const enemy = run.enemies[0];
  const hero = run.party[0];
  enemy.x = hero.x + .38;
  enemy.y = hero.y;
  enemy.nextAttack = run.tick;
  for (const slam of [false, true]) {
    simulateExpeditionStep(run, wave, constant);
    const attack = enemy.chainAttack;
    assert.equal(attack.slam, slam);
    const goal = { ...attack.goal };
    const hp = hero.hp;
    for (let step = 1; step <= 16; step++) {
      hero.x = enemy.x - .19;
      hero.y = enemy.y;
      simulateExpeditionStep(run, wave, constant);
      assert.deepEqual(attack.goal, goal);
      if (step < 16 || !slam) assert.equal(hero.hp, hp);
    }
    if (slam) assert.ok(hero.hp < hp);
    for (let step = 0; step < 8; step++) simulateExpeditionStep(run, wave, constant);
    assert.equal(enemy.chainAttack, undefined);
    enemy.nextAttack = run.tick;
    hero.x = enemy.x - .38;
  }
});

test('fleet spends only soulstones and shared bonuses survive a save', () => {
  const run = createExpedition();
  run.growth.captain.xp = 8;
  assert.equal(growCrew(run, 'captain', 'fleet:physical'), false);
  run.growth.fleet.soulstones = 1;
  const before = castFor(run, 'captain', 0).power;
  assert.equal(growCrew(run, 'captain', 'fleet:physical'), true);
  assert.equal(growCrew(run, 'captain', 'fleet:physical'), false);
  const saved = normalizeGrowth(JSON.parse(JSON.stringify(run.growth)));
  assert.equal(saved.fleet.soulstones, 0);
  assert.equal(freePoints(saved.captain), 4);
  assert.ok(castFor(createExpedition(saved), 'captain', 0).power > before);
});

test('a lucky reward grants one stone across multiple flips', () => {
  const run = createExpedition();
  run.phase = 'won-room';
  run.reward = ['shot', 'slash'];
  run.rewardPicks = 2;
  run.soulstoneDrop = true;
  claimExpeditionCard(run, 0);
  claimExpeditionCard(run, 1);
  assert.equal(run.growth.fleet.soulstones, 1);
});
