import { crewIds, enemies, rooms, type CrewId, type EnemyId } from './chapter';
import { expeditionBalance } from './expedition-balance';
import { buildWithCard, equipIssue, equippedCard, newBuilds, newInventory, resolveSkill, type Builds, type CharacterBuild, type Inventory, type LoadoutSlot } from './expedition-build';
import { cardFor, cardIds, isExpeditionCard, startingCards, type BaseId, type CardId, type LinkId } from './expedition-cards';
import { done, expeditionCheckpoint, isBossWave, rewardPool, roomWaves, type ExpeditionCheckpoint } from './expedition';
import type { ExpeditionGrowth } from './expedition-growth';
import type { ExpeditionRun } from './expedition-state';

export const expeditionLedgerBalance = {
  startingSeals: 9, roomSeals: 3, clearSeals: 9,
  trade: { buy: 6, draw: 5, specialty: 7, growth: 13, offers: 6 },
  presets: 3,
} as const;

export const expeditionProfileKey = 'crimson-rose-crew.expedition-profile.v1';
const availableSlots: LoadoutSlot[] = [0, 1, 2].flatMap((index) => [{ kind: 'base', index }, { kind: 'link', index }, { kind: 'trait', index }]);
const enemyIds = Object.keys(enemies) as EnemyId[];
const cardKinds = ['base', 'link', 'trait'] as const;
export type CardKind = (typeof cardKinds)[number];
type Presets = Partial<Record<CrewId, (CharacterBuild | null)[]>>;
interface Combination { base: BaseId; link: LinkId; name: string }
interface Journal {
  combinations: Combination[];
  cards: CardId[];
  seen: EnemyId[];
  kills: Partial<Record<EnemyId, number>>;
  casts: Partial<Record<CrewId, number>>;
  clears: number;
  bossDefeats: number;
  deepest: number;
  bestTicks: number;
  totalTicks: number;
  unread: boolean;
}
interface ActiveVoyage { id: string; revision: number; paidRooms: number[]; checkpoint: ExpeditionCheckpoint }
export interface ExpeditionProfile {
  version: 1;
  inventory: Inventory;
  builds: Builds;
  presets: Presets;
  favorites: CardId[];
  seals: number;
  offers: CardId[];
  journal: Journal;
  active?: ActiveVoyage;
}

const openTradeStock = ['lunge', 'cannon', 'spirit', 'rally', 'wide', 'dawn'] as const;
export const freshExpeditionProfile = (): ExpeditionProfile => ({
  version: 1,
  inventory: newInventory(),
  builds: newBuilds(),
  presets: {},
  favorites: [],
  seals: expeditionLedgerBalance.startingSeals,
  offers: [...openTradeStock],
  journal: { combinations: [], cards: cardIds.filter((id) => (startingCards[id] ?? 0) > 0), seen: [], kills: {}, casts: {}, clears: 0, bossDefeats: 0,
    deepest: 0, bestTicks: 0, totalTicks: 0, unread: false },
});

const asObject = (value: unknown) => value && typeof value === 'object' ? value as Record<string, unknown> : {};
const count = (value: unknown, cap = Number.MAX_SAFE_INTEGER) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(cap, Math.floor(value))) : 0;
const card = (value: unknown) => typeof value === 'string' && isExpeditionCard(value) ? value : null;
const cardList = (items: unknown): CardId[] => Array.isArray(items) ? [...new Set(items.map(card).filter((id): id is CardId => id !== null))] : [];
const enemyList = (items: unknown): EnemyId[] =>
  Array.isArray(items) ? enemyIds.filter((key) => items.includes(key)) : [];
const numberMap = <Key extends string>(keys: readonly Key[], values: unknown) => Object.fromEntries(
  keys.flatMap((key) => { const value = count(asObject(values)[key]); return value ? [[key, value]] : []; }),
) as Partial<Record<Key, number>>;

function cleanInventory(value: unknown) {
  const saved = asObject(value);
  return { copies: numberMap(cardIds, saved.copies), upgrades: Object.fromEntries(cardIds.flatMap((id) => {
    const rank = count(asObject(saved.upgrades)[id], 3);
    return rank ? [[id, rank]] : [];
  })) } satisfies Inventory;
}

function savedCard(value: unknown, slot: LoadoutSlot) {
  const data = asObject(value);
  const entry = slot.kind === 'trait' ? (Array.isArray(data.traits) && data.traits[slot.index]) :
    Array.isArray(data.pairs) && asObject(data.pairs[slot.index])[slot.kind];
  const id = card(entry);
  return id && cardFor(id).kind === slot.kind ? id : null;
}

function emptyBuild(crew: CrewId): CharacterBuild {
  return { crew, pairs: [{ base: null, link: null }, { base: null, link: null }, { base: null, link: null }], traits: [null, null, null] };
}

function cleanBuilds(value: unknown, inventory: Inventory) {
  const builds = Object.fromEntries(crewIds.map((crew): [CrewId, CharacterBuild] => [crew, emptyBuild(crew)])) as Builds;
  for (const crew of crewIds) for (const slot of availableSlots) {
    const id = savedCard(asObject(value)[crew], slot);
    if (id && !equipIssue(builds, inventory, crew, slot, id)) builds[crew] = buildWithCard(builds[crew], slot, id);
  }
  return builds;
}

function unverifiedPreset(value: unknown, crew: CrewId) {
  if (!value) return null;
  let build = emptyBuild(crew);
  for (const slot of availableSlots) build = buildWithCard(build, slot, savedCard(value, slot));
  return build;
}

function cleanCheckpoint(value: unknown): ActiveVoyage | undefined {
  const active = asObject(value);
  const saved = asObject(active.checkpoint);
  const phase = saved.phase;
  if (typeof active.id !== 'string' || !active.id || !(phase === 'launch' || phase === 'prepare' || phase === 'between-waves' || phase === 'won-room')) return;
  const room = count(saved.room, rooms.length - 1);
  const wave = count(saved.wave, Math.max(0, roomWaves(room).length - (phase === 'between-waves' ? 2 : 1)));
  const inventory = cleanInventory(saved.inventory);
  const builds = cleanBuilds(saved.builds, inventory);
  const unique = new Set<CrewId>();
  const originalRoster = Array.isArray(saved.roster) ? saved.roster : [];
  const roster = [0, 1, 2, 3].map((slot) => {
    const crew = crewIds.find((entry) => originalRoster[slot] === entry);
    if (!crew || unique.has(crew)) return null;
    unique.add(crew);
    return crew;
  });
  if (!saved.inventory || !saved.builds) return;
  const vitals: ExpeditionCheckpoint['vitals'] = {};
  const world = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : .69;
  for (const crew of crewIds) {
    const hero = asObject(asObject(saved.vitals)[crew]);
    if (typeof hero.hp !== 'number') continue;
    vitals[crew] = { x: world(hero.x), y: world(hero.y), hp: count(hero.hp), maxHp: count(hero.maxHp), shield: count(hero.shield) };
  }
  const stats = asObject(saved.stats);
  const paid = Array.isArray(active.paidRooms) ? [...new Set(active.paidRooms.filter((id): id is number =>
    Number.isInteger(id) && id >= 0 && id < rooms.length))] : [];
  const reward = cardList(saved.reward).slice(0, expeditionBalance.reward.choices + 2);
  // The previous chapter ended on the second harbor wave. Preserve its pending boss reward.
  const savedFinalBoss = phase === 'won-room' && room === rooms.length - 1 && saved.wave === 1;
  const pickLimit = isBossWave(room, wave) || savedFinalBoss ? expeditionBalance.reward.bossPicks : expeditionBalance.reward.ordinaryPicks;
  const revealed = Array.isArray(saved.rewardRevealed) ? [...new Set(saved.rewardRevealed.filter((index): index is number =>
    Number.isInteger(index) && index >= 0 && index < reward.length))].slice(0, pickLimit) : [];
  if (phase === 'won-room' && reward.length && typeof saved.rewardPicks !== 'number') {
    reward.push(...rewardPool({ roster }).filter((id) => !reward.includes(id)).slice(0, expeditionBalance.reward.choices - reward.length));
  }
  const rewardPicks = phase === 'won-room' && reward.length ? Math.min(pickLimit, reward.length) - revealed.length : 0;
  return { id: active.id, revision: count(active.revision), paidRooms: paid,
    checkpoint: { phase, room, wave, roster, builds, inventory, vitals, stats: { seen: enemyList(stats.seen), kills: numberMap(enemyIds, stats.kills), casts: numberMap(crewIds, stats.casts) },
      waveStartX: world(saved.waveStartX), combatTicks: count(saved.combatTicks), gold: count(saved.gold), soulstoneDrop: saved.soulstoneDrop === true, reward, rewardPicks, rewardRevealed: revealed, offers: cardList(saved.offers) } };
}

export function normalizeExpeditionProfile(value: unknown): ExpeditionProfile {
  const saved = asObject(value);
  if (saved.version !== 1) return freshExpeditionProfile();
  const stock = cleanInventory(saved.inventory);
  const profiles = asObject(saved.presets);
  const journal = asObject(saved.journal);
  const combinations: Combination[] = [];
  if (Array.isArray(journal.combinations)) for (const entry of journal.combinations) {
    const { base, link } = asObject(entry);
    const lhs = card(base);
    const rhs = card(link);
    if (!lhs || !rhs) continue;
    const source = cardFor(lhs);
    const modifier = cardFor(rhs);
    if (source.kind !== 'base' || modifier.kind !== 'link' || !modifier.weapons.includes(source.weapon)) continue;
    if (!combinations.some((value) => value.base === lhs && value.link === rhs))
      combinations.push({ base: lhs as BaseId, link: rhs as LinkId, name: modifier.result.replace('{base}', source.name) });
  }
  const presets: Presets = {};
  for (const crew of crewIds) {
    const values = profiles[crew];
    if (Array.isArray(values)) presets[crew] = Array.from({ length: expeditionLedgerBalance.presets }, (_, index) => unverifiedPreset(values[index], crew));
  }
  return { version: 1, inventory: stock, builds: cleanBuilds(saved.builds, stock), presets, favorites: cardList(saved.favorites),
    seals: count(saved.seals), offers: cardList(saved.offers), active: cleanCheckpoint(saved.active),
    journal: { combinations, cards: cardList(journal.cards), seen: enemyList(journal.seen),
      kills: numberMap(enemyIds, journal.kills), casts: numberMap(crewIds, journal.casts), clears: count(journal.clears),
      bossDefeats: count(journal.bossDefeats), deepest: count(journal.deepest, rooms.length), bestTicks: count(journal.bestTicks), totalTicks: count(journal.totalTicks),
      unread: journal.unread === true } };
}

let memory = freshExpeditionProfile();
let pendingWrite = false;
export function readExpeditionProfile() {
  if (pendingWrite) return normalizeExpeditionProfile(memory);
  try { return normalizeExpeditionProfile(JSON.parse(localStorage.getItem(expeditionProfileKey) ?? 'null') ?? memory); }
  catch { return normalizeExpeditionProfile(memory); }
}
export function writeExpeditionProfile(profile: ExpeditionProfile) {
  memory = structuredClone(profile);
  try {
    localStorage.setItem(expeditionProfileKey, JSON.stringify(profile));
    pendingWrite = false;
  } catch { pendingWrite = true; }
  return !pendingWrite;
}

function discoverCard(profile: ExpeditionProfile, id: CardId) {
  if (!profile.journal.cards.includes(id)) {
    profile.journal.cards.push(id);
    profile.journal.unread = true;
  }
}

export function registerBuild(profile: ExpeditionProfile, build: CharacterBuild, inventory: Inventory, growth: ExpeditionGrowth) {
  for (const slot of availableSlots) {
    const id = equippedCard(build, slot);
    if (id) discoverCard(profile, id);
  }
  build.pairs.forEach((_, index) => {
    const result = resolveSkill(build, index, inventory, growth[build.crew]);
    if (!result?.link || profile.journal.combinations.some(({ base, link }) => result.base === base && result.link === link)) return;
    profile.journal.combinations.push({ base: result.base, link: result.link, name: result.name });
    profile.journal.unread = true;
  });
}

export function equipPermanentCard(profile: ExpeditionProfile, crew: CrewId, slot: LoadoutSlot, id: CardId | null, growth: ExpeditionGrowth) {
  if (!availableSlots.some((entry) => entry.kind === slot.kind && entry.index === slot.index)) return '유효한 슬롯을 고르세요.';
  const issue = id ? equipIssue(profile.builds, profile.inventory, crew, slot, id) : '';
  if (issue) return issue;
  const build = buildWithCard(profile.builds[crew], slot, id);
  profile.builds[crew] = build;
  registerBuild(profile, build, profile.inventory, growth);
  return '';
}

export function savePreset(profile: ExpeditionProfile, crew: CrewId, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= expeditionLedgerBalance.presets) return false;
  const items = profile.presets[crew] ?? Array<CharacterBuild | null>(expeditionLedgerBalance.presets).fill(null);
  items[index] = structuredClone(profile.builds[crew]);
  profile.presets[crew] = items;
  return true;
}

export function loadPreset(profile: ExpeditionProfile, crew: CrewId, index: number, growth: ExpeditionGrowth) {
  const preset = profile.presets[crew]?.[index];
  if (!preset) return '저장된 프리셋이 없습니다.';
  const build = { ...profile.builds, [crew]: emptyBuild(crew) };
  for (const slot of availableSlots) {
    const id = equippedCard(preset, slot);
    if (!id) continue;
    const issue = equipIssue(build, profile.inventory, crew, slot, id);
    if (issue) return `${cardFor(id).name} · ${issue}`;
    build[crew] = buildWithCard(build[crew], slot, id);
  }
  profile.builds = build;
  registerBuild(profile, build[crew], profile.inventory, growth);
  return '';
}

function stockCard(profile: ExpeditionProfile, id: CardId) {
  profile.inventory.copies[id] = (profile.inventory.copies[id] ?? 0) + 1;
  discoverCard(profile, id);
}

export function buyTradeCard(profile: ExpeditionProfile, id: CardId) {
  const { buy } = expeditionLedgerBalance.trade;
  if (profile.seals < buy || !profile.offers.includes(id)) return false;
  profile.seals -= buy;
  profile.offers = profile.offers.filter((offer) => offer !== id);
  stockCard(profile, id);
  return true;
}

export function cardForJob(id: CardId, crew: CrewId) {
  const candidate = cardFor(id);
  if (candidate.kind === 'trait') return true;
  if (candidate.kind === 'base') return candidate.crew === crew;
  return cardIds.some((key) => {
    const entry = cardFor(key);
    return entry.kind === 'base' && entry.crew === crew && candidate.weapons.includes(entry.weapon);
  });
}

export function drawTradeCard(profile: ExpeditionProfile, crew?: CrewId, random = Math.random) {
  const cost = crew ? expeditionLedgerBalance.trade.specialty : expeditionLedgerBalance.trade.draw;
  if (profile.seals < cost) return;
  const pool = crew ? cardIds.filter((id) => cardForJob(id, crew) && cardFor(id).kind !== 'trait') : cardIds;
  const id = pool[Math.max(0, Math.min(pool.length - 1, Math.floor(random() * pool.length)))];
  if (!id) return;
  profile.seals -= cost;
  stockCard(profile, id);
  return id;
}

export function exchangeTraining(profile: ExpeditionProfile, growth: ExpeditionGrowth, crew: CrewId, xpPerPoint: number) {
  const cost = expeditionLedgerBalance.trade.growth;
  if (profile.seals < cost) return false;
  profile.seals -= cost;
  growth[crew].xp += xpPerPoint;
  return true;
}

export function recordVoyage(profile: ExpeditionProfile, id: string, revision: number, run: ExpeditionRun) {
  const previous = profile.active;
  if (previous && (previous.id !== id || previous.revision !== revision) || run.phase === 'fighting') return false;
  if (!previous && (revision !== 0 || run.phase !== 'launch')) return false;
  const old = previous?.checkpoint;
  if (old?.room === run.room) for (const index of run.rewardRevealed) {
    const card = run.reward[index];
    if (card && old.reward[index] === card && !old.rewardRevealed.includes(index)) stockCard(profile, card);
  }
  const journal = profile.journal;
  for (const enemy of run.stats.seen) {
    if (!journal.seen.includes(enemy)) { journal.seen.push(enemy); journal.unread = true; }
    const kills = Math.max(0, (run.stats.kills[enemy] ?? 0) - (old?.stats.kills[enemy] ?? 0));
    if (kills) journal.kills[enemy] = (journal.kills[enemy] ?? 0) + kills;
    if (enemy === 'jailer' || enemy === 'chapterMidboss') journal.bossDefeats += kills;
  }
  for (const crew of crewIds) {
    const casts = Math.max(0, (run.stats.casts[crew] ?? 0) - (old?.stats.casts[crew] ?? 0));
    if (casts) journal.casts[crew] = (journal.casts[crew] ?? 0) + casts;
  }
  journal.deepest = Math.max(journal.deepest, run.room + 1);
  journal.totalTicks += Math.max(0, run.combatTicks - (old?.combatTicks ?? 0));
  const paidRooms = previous?.paidRooms ?? [];
  if (run.phase === 'won-room' && !paidRooms.includes(run.room) && old?.phase !== 'won-room') {
    profile.seals += expeditionLedgerBalance.roomSeals;
    paidRooms.push(run.room);
  }
  if (run.phase === 'cleared') {
    journal.clears++;
    if (!journal.bestTicks || run.combatTicks < journal.bestTicks) journal.bestTicks = run.combatTicks;
    journal.unread = true;
    profile.seals += expeditionLedgerBalance.clearSeals;
    profile.offers = [...openTradeStock];
  }
  profile.active = done(run) ? undefined : { id, revision: revision + 1, paidRooms, checkpoint: expeditionCheckpoint(run) };
  return true;
}
