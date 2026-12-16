import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false } });
after(() => vite.close());
const load = (name) => vite.ssrLoadModule(`/src/game/dungeon/${name}.ts`);
const { freshExpeditionProfile, normalizeExpeditionProfile, equipPermanentCard, savePreset, loadPreset,
  buyTradeCard, drawTradeCard, exchangeTraining, recordVoyage, expeditionLedgerBalance } = await load('expedition-profile');
const { createExpedition, readyExpedition, enterExpeditionRoom, tickExpedition, claimExpeditionCard, advanceExpedition,
  restoreExpedition, equipExpeditionCard, nextExpeditionWave } = await load('expedition');
const { freshGrowth, freePoints } = await load('expedition-growth');
const { resolveSkill, upgradeCard } = await load('expedition-build');

const slot = (kind, index = 0) => ({ kind, index });
const rng = () => .18;
const record = (profile, id, run) => recordVoyage(profile, id, profile.active?.revision ?? 0, run);

test('permanent ship builds preview the exact skill carried into a new expedition', () => {
  const profile = freshExpeditionProfile();
  const growth = freshGrowth();
  assert.equal(equipPermanentCard(profile, 'captain', slot('link'), 'repeat', growth), '');
  assert.equal(equipPermanentCard(profile, 'captain', slot('base', 1), 'shot', growth), '');
  assert.equal(profile.journal.combinations[0].name, '연속 베기');
  const run = createExpedition(growth, profile);
  const candidate = resolveSkill(profile.builds.captain, 0, profile.inventory, growth.captain);
  assert.deepEqual(run.party[0].skills[0], candidate);
  assert.equal(equipExpeditionCard(run, 'captain', slot('link'), null), '');
  assert.equal(profile.builds.captain.pairs[0].link, 'repeat');
});

test('saved presets must fit current inventory and apply atomically', () => {
  const profile = freshExpeditionProfile();
  const growth = freshGrowth();
  assert.equal(equipPermanentCard(profile, 'captain', slot('trait'), 'ember', growth), '');
  assert.equal(savePreset(profile, 'captain', 0), true);
  assert.equal(equipPermanentCard(profile, 'captain', slot('trait'), null, growth), '');
  assert.equal(equipPermanentCard(profile, 'giant', slot('trait'), 'ember', growth), '');
  const before = structuredClone(profile.builds);
  assert.match(loadPreset(profile, 'captain', 0, growth), /남은 카드/);
  assert.deepEqual(profile.builds, before);
  assert.equal(equipPermanentCard(profile, 'giant', slot('trait'), null, growth), '');
  assert.equal(loadPreset(profile, 'captain', 0, growth), '');
  assert.equal(profile.builds.captain.traits[0], 'ember');
});

test('trade and training consume the ship currency separately from expedition gold', () => {
  const profile = freshExpeditionProfile();
  const run = createExpedition(freshGrowth(), profile);
  assert.equal(buyTradeCard(profile, 'lunge'), true);
  assert.equal(buyTradeCard(profile, 'lunge'), false);
  assert.equal(profile.inventory.copies.lunge, 1);
  assert.equal(run.inventory.copies.lunge, undefined);
  assert.equal(run.gold, 0);
  assert.equal(drawTradeCard(profile, undefined, rng), undefined);
  profile.seals = 30;
  const picked = drawTradeCard(profile, 'captain', () => 0);
  assert.equal(picked, 'slash');
  assert.equal(profile.inventory.copies.slash, 2);
  assert.equal(upgradeCard(profile.inventory, profile.builds, 'slash'), false);
  profile.inventory.copies.slash++;
  assert.equal(upgradeCard(profile.inventory, profile.builds, 'slash'), true);
  const growth = freshGrowth();
  assert.equal(exchangeTraining(profile, growth, 'captain', 2), true);
  assert.equal(freePoints(growth.captain), 1);
});

test('a checkpoint resumes the last maintenance state and preserves separate run card stock', () => {
  const profile = freshExpeditionProfile();
  const run = createExpedition(freshGrowth(), profile);
  assert.equal(record(profile, 'test-voyage', run), true);
  assert.equal(readyExpedition(run), true);
  run.gold = 4;
  run.party[0].hp -= 7;
  assert.equal(record(profile, 'test-voyage', run), true);
  assert.equal(enterExpeditionRoom(run, rng), true);
  for (let step = 0; step < 60; step++) tickExpedition(run, rng);
  assert.equal(run.phase, 'fighting');
  assert.equal(record(profile, 'test-voyage', run), false);
  const saved = normalizeExpeditionProfile(JSON.parse(JSON.stringify(profile))).active.checkpoint;
  const restored = restoreExpedition(saved, freshGrowth());
  assert.equal(restored.phase, 'prepare');
  assert.equal(restored.gold, 4);
  assert.equal(restored.party[0].hp, 107);
  assert.deepEqual(restored.builds, profile.builds);
  assert.deepEqual(restored.stats.seen, []);
});

test('finished waves settle once and stale tabs cannot award the same expedition card', () => {
  const profile = freshExpeditionProfile();
  const run = createExpedition(freshGrowth(), profile);
  record(profile, 'voyage', run);
  readyExpedition(run);
  record(profile, 'voyage', run);
  enterExpeditionRoom(run, rng);
  for (let wave = 0; wave < 3; wave++) {
    for (let step = 0; step < 1800 && run.phase === 'fighting'; step++) tickExpedition(run, rng);
    if (wave < 2) assert.equal(nextExpeditionWave(run), true);
  }
  assert.equal(run.phase, 'won-room');
  assert.equal(record(profile, 'voyage', run), true);
  const seals = profile.seals;
  assert.equal(seals, expeditionLedgerBalance.startingSeals + expeditionLedgerBalance.roomSeals);
  assert.ok(profile.journal.seen.includes('recruit'));
  assert.ok(profile.journal.kills.recruit > 0);
  const old = profile.active.revision;
  const duplicate = structuredClone(run);
  const card = run.reward[0];
  const before = profile.inventory.copies[card] ?? 0;
  assert.equal(claimExpeditionCard(run, 0), card);
  assert.equal(record(profile, 'voyage', run), true);
  assert.equal(profile.inventory.copies[card], before + 1);
  assert.equal(recordVoyage(profile, 'voyage', old, duplicate), false);
  assert.equal(record(profile, 'voyage', run), true);
  assert.equal(profile.inventory.copies[card], before + 1);
  assert.equal(profile.seals, seals);
  assert.equal(advanceExpedition(run), true);
  assert.equal(record(profile, 'voyage', run), true);
  assert.equal(profile.active.checkpoint.room, 1);
});

test('saved boss rewards stay face down until selected, and each flip persists and pays once', () => {
  const profile = freshExpeditionProfile();
  const run = createExpedition(freshGrowth(), profile);
  assert.ok(record(profile, 'boss-voyage', run));
  run.room = 6;
  run.wave = 1;
  run.phase = 'won-room';
  run.reward = ['slash', 'repeat', 'ember', 'shot', 'tide', 'ward'];
  run.rewardPicks = 3;
  assert.ok(record(profile, 'boss-voyage', run));
  const starting = { ...profile.inventory.copies };
  assert.equal(claimExpeditionCard(run, 4), 'tide');
  assert.ok(record(profile, 'boss-voyage', run));
  const saved = normalizeExpeditionProfile(JSON.parse(JSON.stringify(profile)));
  const resumed = restoreExpedition(saved.active.checkpoint, freshGrowth());
  assert.deepEqual(resumed.rewardRevealed, [4]);
  assert.equal(resumed.rewardPicks, 2);
  assert.equal(claimExpeditionCard(resumed, 4), undefined);
  assert.equal(claimExpeditionCard(resumed, 1), 'repeat');
  assert.ok(record(saved, 'boss-voyage', resumed));
  assert.equal(advanceExpedition(resumed), false);
  assert.equal(claimExpeditionCard(resumed, 0), 'slash');
  assert.ok(record(saved, 'boss-voyage', resumed));
  for (const id of ['tide', 'repeat', 'slash']) assert.equal(saved.inventory.copies[id], starting[id] + 1);
  assert.equal(saved.inventory.copies.shot, starting.shot);
  assert.ok(advanceExpedition(resumed));
  assert.equal(resumed.phase, 'cleared');
});

test('a legacy pending reward adds missing cards without removing its saved choices', () => {
  const profile = freshExpeditionProfile();
  const run = createExpedition(freshGrowth(), profile);
  record(profile, 'legacy', run);
  run.phase = 'won-room';
  run.reward = ['shot', 'gale', 'ember'];
  record(profile, 'legacy', run);
  const checkpoint = profile.active.checkpoint;
  delete checkpoint.rewardPicks;
  delete checkpoint.rewardRevealed;
  const saved = normalizeExpeditionProfile(profile).active.checkpoint;
  assert.deepEqual(saved.reward.slice(0, 3), run.reward);
  assert.equal(saved.reward.length, 6);
  assert.equal(saved.rewardPicks, 1);
  assert.deepEqual(saved.rewardRevealed, []);
});

test('normalization preserves valid older expedition records and rejects corrupted cards', () => {
  const profile = freshExpeditionProfile();
  profile.inventory.copies.slash = 12;
  const prepared = structuredClone(profile);
  prepared.inventory.copies.unknown = 11;
  prepared.inventory.upgrades.slash = 22;
  prepared.builds.captain.pairs[0].base = 'unknown';
  prepared.journal.combinations = [{ base: 'slash', link: 'multishot', name: 'invalid' }];
  const normalized = normalizeExpeditionProfile(prepared);
  assert.equal(normalized.inventory.copies.slash, 12);
  assert.equal(normalized.inventory.copies.unknown, undefined);
  assert.equal(normalized.inventory.upgrades.slash, 3);
  assert.equal(normalized.builds.captain.pairs[0].base, null);
  assert.equal(normalized.journal.combinations.length, 0);
});

test('an obsolete launch cannot resurrect a finished voyage', () => {
  assert.equal(recordVoyage(freshExpeditionProfile(), 'old', 2, createExpedition()), false);
});

test('failed storage retains the session until the next successful save', async () => {
  const { readExpeditionProfile, writeExpeditionProfile } = await load('expedition-profile');
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let saved = JSON.stringify(freshExpeditionProfile());
  let full = true;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved, setItem: (_, value) => { if (full) throw Error('quota'); saved = value; },
  } });
  try {
    const profile = freshExpeditionProfile();
    profile.seals = 55;
    assert.equal(writeExpeditionProfile(profile), false);
    assert.equal(readExpeditionProfile().seals, 55);
    full = false;
    assert.equal(writeExpeditionProfile(profile), true);
    assert.equal(JSON.parse(saved).seals, 55);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
