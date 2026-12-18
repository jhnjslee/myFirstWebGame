import { crewIds, rooms, type CrewId } from './chapter';
import { expeditionBalance as tuning } from './expedition-balance';
import { buildWithCard, characterStats, equipIssue, newBuilds, newInventory, resolveSkill, upgradeCard, type Builds, type Inventory, type LoadoutSlot } from './expedition-build';
import { cardFor, cardIds, type CardId } from './expedition-cards';
import { freshGrowth, growthStats, unlockNode, type ExpeditionGrowth } from './expedition-growth';
import type { ExpeditionHero, ExpeditionRun, FieldPoint } from './expedition-state';
import { encounters, isStageBoss, spawnOrder, type Wave } from './waves';
import { simulateExpeditionStep } from './expedition-combat';

export const expeditionStep = tuning.step;
export const done = ({ phase }: ExpeditionRun) => phase === 'cleared' || phase === 'defeat' || phase === 'retreated';
export const canOrganize = (run: ExpeditionRun) => !done(run) && run.phase !== 'fighting';
export const rallyPoint = { x: tuning.rally.x, y: tuning.rally.y };
const rallyOffsets: readonly FieldPoint[] = [{ x: 0, y: -.03 }, { x: -.041, y: .057 }, { x: .047, y: .025 }, { x: -.069, y: -.054 }];

export function createExpedition(growth: ExpeditionGrowth = freshGrowth(), loadout?: { builds: Builds; inventory: Inventory }): ExpeditionRun {
  const run: ExpeditionRun = { phase: 'launch', roster: ['captain', null, null, null], builds: loadout ? structuredClone(loadout.builds) : newBuilds(),
    inventory: loadout ? structuredClone(loadout.inventory) : newInventory(), growth,
    veterans: {}, party: [], enemies: [], projectiles: [], zones: [], effects: [], events: [], room: 0, wave: 0, tick: 0, combatTicks: 0,
    gold: 0, stats: { seen: [], kills: {}, casts: {} }, serial: 4, visualSerial: 0, defeated: 0, queue: [], spawned: 0, spawnAt: 0, quietSince: 0, waveStarted: 0, patrolX: 0, waveStartX: rallyPoint.x, reward: [], rewardPicks: 0, rewardRevealed: [], offers: [] };
  syncParty(run);
  return run;
}

export type ExpeditionCheckpoint = Pick<ExpeditionRun, 'phase' | 'roster' | 'builds' | 'inventory' | 'room' | 'wave' | 'stats' |
  'waveStartX' | 'combatTicks' | 'gold' | 'reward' | 'soulstoneDrop' | 'rewardPicks' | 'rewardRevealed' | 'offers'> & {
  vitals: Partial<Record<CrewId, FieldPoint & Pick<ExpeditionHero, 'hp' | 'maxHp' | 'shield'>>>;
};

export function expeditionCheckpoint(run: ExpeditionRun): ExpeditionCheckpoint {
  const { phase, roster, builds, inventory, room, wave, stats, waveStartX, combatTicks, gold, reward, rewardPicks, rewardRevealed, offers } = run;
  const vitals: ExpeditionCheckpoint['vitals'] = {};
  for (const crew of crewIds) {
    const hero = run.veterans[crew];
    if (!hero) continue;
    const { x, y, hp, maxHp, shield } = hero;
    vitals[crew] = { x, y, hp, maxHp, shield };
  }
  return structuredClone({ phase, roster, builds, inventory, room, wave, stats, waveStartX, combatTicks, gold, reward, rewardPicks, rewardRevealed, offers, vitals, soulstoneDrop: run.soulstoneDrop });
}

export function restoreExpedition(checkpoint: ExpeditionCheckpoint, growth: ExpeditionGrowth): ExpeditionRun {
  const { vitals, roster, ...saved } = structuredClone(checkpoint);
  const run = createExpedition(growth);
  Object.assign(run, saved, { roster: [...crewIds], veterans: {} });
  syncParty(run);
  for (const crew of crewIds) {
    const hero = run.veterans[crew]!;
    const prior = vitals[crew];
    if (!prior) continue;
    const { hp, maxHp, x, y, shield } = prior;
    Object.assign(hero, { x, y, shield, hp: hp ? Math.min(hero.maxHp, Math.max(1, hp + hero.maxHp - maxHp)) : 0 });
  }
  run.roster = roster;
  syncParty(run);
  return run;
}

function syncParty(run: ExpeditionRun, reposition = false) {
  run.party = run.roster.flatMap((crew, slot) => {
    if (!crew) return [];
    const build = run.builds[crew];
    const stats = characterStats(build, run.inventory, run.growth[crew]);
    const offset = rallyOffsets[slot];
    const location = { x: run.waveStartX + offset.x, y: rallyPoint.y + offset.y };
    const fighter: ExpeditionHero = run.veterans[crew] ?? { ...location, ...stats, slot, crew, hp: stats.maxHp,
      shield: 0, statuses: {}, hitUntil: 0, ready: [0, 0, 0], skills: [], nextAttack: 0, walking: false, velocity: { x: 0, y: 0 }, facing: 'right' };
    if (reposition) Object.assign(fighter, location);
    fighter.hp = fighter.hp ? Math.min(stats.maxHp, Math.max(1, fighter.hp + stats.maxHp - fighter.maxHp)) : 0;
    Object.assign(fighter, stats, { slot });
    fighter.skills = build.pairs.map((_, index) => resolveSkill(build, index, run.inventory, run.growth[crew]));
    run.veterans[crew] = fighter;
    return [fighter];
  });
}

export function setCrew(run: ExpeditionRun, slot: number, crew: CrewId | null) {
  if (!canOrganize(run) || !Number.isInteger(slot) || slot < 0 || slot >= 4 || crew && run.roster.includes(crew)) return false;
  if (run.roster[slot] === crew) return false;
  if (crew) {
    const fighter = run.veterans[crew];
    if (fighter) {
      const offset = rallyOffsets[slot];
      fighter.x = run.waveStartX + offset.x;
      fighter.y = rallyPoint.y + offset.y;
    }
  }
  run.roster[slot] = crew;
  syncParty(run);
  return true;
}

export function equipExpeditionCard(run: ExpeditionRun, crew: CrewId, slot: LoadoutSlot, card: CardId | null) {
  if (!canOrganize(run) || !run.roster.includes(crew)) return '정비 중 출전한 선원만 편성할 수 있습니다.';
  if (!Number.isInteger(slot.index) || slot.index < 0 || slot.index > 2) return '장착할 슬롯을 선택하세요.';
  const issue = card ? equipIssue(run.builds, run.inventory, crew, slot, card) : '';
  if (issue) return issue;
  run.builds[crew] = buildWithCard(run.builds[crew], slot, card);
  syncParty(run);
  return '';
}

export function reinforceExpeditionCard(run: ExpeditionRun, card: CardId) {
  if (!canOrganize(run) || !upgradeCard(run.inventory, run.builds, card)) return false;
  syncParty(run);
  return true;
}

export function growCrew(run: ExpeditionRun, crew: CrewId, node: string) {
  const tree = node.startsWith('fleet:') ? 'fleet' : crew;
  if (tree === 'fleet') node = node.slice(6);
  if (!canOrganize(run) || !unlockNode(tree, run.growth[tree], node)) return false;
  syncParty(run);
  return true;
}

export function readyExpedition(run: ExpeditionRun) {
  if (run.phase !== 'launch' || !run.party.some(({ hp }) => hp > 0)) return false;
  run.phase = 'prepare';
  return true;
}

export const roomWaves = (room: number) => {
  const name = rooms[room]?.encounters;
  return name ? encounters[name] : [];
};
export const isBossWave = (room: number, wave: number) =>
  roomWaves(room)[wave]?.patrols.some(({ groups }) => groups.some(({ kind }) => isStageBoss(kind))) ?? false;
const waveLead = .48;

function startWave(run: ExpeditionRun, wave: Wave) {
  syncParty(run);
  const crewCount = run.party.filter(({ hp }) => hp > 0).length;
  run.queue = spawnOrder(wave, tuning.enemy.population[crewCount]);
  run.waveStarted = run.tick + Math.round(waveLead / tuning.step);
  run.spawnAt = run.waveStarted;
  run.quietSince = run.waveStarted;
  run.spawned = 0;
  run.defeated = 0;
  run.events = [];
  run.effects = [];
  run.projectiles = [];
  run.zones = [];
  run.enemies = [];
  run.waveStartX = Math.max(...run.party.map(({ x }) => x));
  for (const hero of run.party) {
    hero.ready = [run.tick, run.tick, run.tick];
    hero.nextAttack = run.tick;
    hero.statuses = {};
    hero.walking = false;
    hero.targetSlot = undefined;
    hero.velocity = { x: 0, y: 0 };
    hero.facing = 'right';
  }
  run.phase = 'fighting';
}

export const rewardPool = ({ roster }: Pick<ExpeditionRun, 'roster'>) => cardIds.filter((id) => {
  const card = cardFor(id);
  return card.kind !== 'base' || roster.includes(card.crew);
});

function sample<T>(pool: readonly T[], number: number, random: () => number) {
  const deck = [...pool];
  const result: T[] = [];
  while (deck.length && result.length < number) result.push(deck.splice(Math.min(deck.length - 1, Math.max(0, Math.floor(random() * deck.length))), 1)[0]);
  return result;
}

const gain = (run: ExpeditionRun, id: CardId) => { run.inventory.copies[id] = (run.inventory.copies[id] ?? 0) + 1; };

function finishRoom(run: ExpeditionRun, random: () => number, reward = true, boss = false) {
  const room = rooms[run.room];
  run.phase = 'won-room';
  for (const hero of run.party) hero.walking = false;
  run.gold += reward ? room.gold : 0;
  run.waveStartX = Math.max(...run.party.map(({ x }) => x));
  const pool = [...rewardPool(run)];
  if (reward) {
    const xp = room.encounters === 'final' ? tuning.reward.bossGrowthXP : tuning.reward.growthXP;
    for (const hero of run.party) run.growth[hero.crew].xp += xp;
    run.soulstoneDrop = random() < tuning.reward.soulstoneChance;
    const traits = pool.filter((id) => cardFor(id).kind === 'trait');
    const candidate = sample(traits, 1, random)[0];
    run.reward = sample([candidate, ...sample(pool.filter((id) => id !== candidate), tuning.reward.choices - 1, random)], tuning.reward.choices, random);
    const bonuses = growthStats('fleet', run.growth.fleet);
    for (const [kind,chance] of [['link',bonuses.links],['trait',bonuses.traits]] as const) {
      if (!chance || random() >= chance) continue;
      const eligible = pool.filter(id => cardFor(id).kind === kind && !run.reward.includes(id));
      if (eligible.length) run.reward.push(sample(eligible,1,random)[0]);
    }
    run.rewardPicks = boss ? tuning.reward.bossPicks : tuning.reward.ordinaryPicks;
    run.rewardRevealed = [];
  }
  run.offers = sample(pool, tuning.shop.offers, random);
}

function restoreParty(run: ExpeditionRun, fraction: number, revive: boolean) {
  for (const hero of run.party) if (hero.hp || revive) hero.hp = Math.min(hero.maxHp, hero.hp + Math.ceil(hero.maxHp * fraction));
}

export function enterExpeditionRoom(run: ExpeditionRun, random = Math.random, investigate = true) {
  if (run.phase !== 'prepare' || !run.party.some(({ hp }) => hp > 0)) return false;
  const room = rooms[run.room];
  if (room.kind === 'combat' || room.kind === 'event' && investigate && random() < tuning.reward.eventAmbush) {
    const wave = roomWaves(run.room)[run.wave];
    if (!wave) return false;
    startWave(run, wave);
  } else {
    if (room.kind === 'rest') restoreParty(run, tuning.party.restHeal, true);
    finishRoom(run, random, room.kind !== 'rest' && (room.kind !== 'event' || investigate));
  }
  return true;
}

export function nextExpeditionWave(run: ExpeditionRun) {
  if (run.phase !== 'between-waves' || !run.party.some(({ hp }) => hp > 0)) return false;
  const wave = roomWaves(run.room)[run.wave + 1];
  if (!wave) return false;
  run.wave++;
  restoreParty(run, tuning.party.intermissionHeal, false);
  startWave(run, wave);
  return true;
}

export function tickExpedition(run: ExpeditionRun, random = Math.random) {
  if (run.phase !== 'fighting') return run.phase;
  const waves = roomWaves(run.room);
  simulateExpeditionStep(run, waves[run.wave], random);
  if (!run.party.some(({ hp }) => hp > 0)) run.phase = 'defeat';
  else if (run.spawned === run.queue.length && !run.enemies.length) {
    const recovery = growthStats('fleet', run.growth.fleet).heal;
    if (recovery) for (const hero of run.party) {
      if (hero.hp > 0) hero.hp = Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * recovery));
    }
    if (run.wave < waves.length - 1) {
      run.phase = 'between-waves';
      for (const hero of run.party) hero.walking = false;
      run.waveStartX = Math.max(...run.party.map(({ x }) => x));
    } else finishRoom(run, random, true, isBossWave(run.room, run.wave));
  }
  return run.phase;
}

export function claimExpeditionCard(run: ExpeditionRun, index: number) {
  const card = run.reward[index];
  if (run.phase !== 'won-room' || run.rewardPicks <= 0 || !Number.isInteger(index) || !card || run.rewardRevealed.includes(index)) return;
  if (run.soulstoneDrop && !run.rewardRevealed.length) {
    run.growth.fleet.soulstones = (run.growth.fleet.soulstones ?? 0) + 1;
  }
  gain(run, card);
  run.rewardPicks--;
  run.rewardRevealed.push(index);
  return card;
}

export function buyExpeditionCard(run: ExpeditionRun, card: CardId) {
  if (run.phase !== 'won-room' || run.gold < tuning.shop.price || !run.offers.includes(card)) return false;
  run.gold -= tuning.shop.price;
  run.offers = run.offers.filter((entry) => entry !== card);
  gain(run, card);
  return true;
}

export function drawExpeditionCard(run: ExpeditionRun, random = Math.random) {
  if (run.phase !== 'won-room' || run.gold < tuning.shop.draw) return;
  const [card] = sample(rewardPool(run), 1, random);
  run.gold -= tuning.shop.draw;
  gain(run, card);
  return card;
}

export function advanceExpedition(run: ExpeditionRun) {
  if (run.phase !== 'won-room' || run.rewardPicks) return false;
  if (run.room === rooms.length - 1) { run.phase = 'cleared'; return true; }
  run.room++;
  run.wave = 0;
  run.phase = 'prepare';
  run.waveStartX = rallyPoint.x;
  run.offers = [];
  run.soulstoneDrop = false;
  run.reward = [];
  run.rewardRevealed = [];
  run.effects = [];
  run.projectiles = [];
  run.zones = [];
  run.events = [];
  restoreParty(run, tuning.party.roomHeal, false);
  syncParty(run, true);
  return true;
}
