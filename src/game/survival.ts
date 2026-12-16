import type { Sailor, Stats } from './characters';
import { enemyTraits, enemyWave, isMiniBoss, stageOnePace, type EnemyKind } from './enemies';
import { rollChestEquipment, rollEquipmentDrop, type EquipmentId, type WeaponAttack, type WeaponKind } from './equipment';
import { Exploration, type ChartGround } from './exploration';
import { fieldItemIds, fieldItems, type FieldItemId } from './field-items';
import { createGuardianFight, damageGuardian, stepGuardian, type GuardianFight } from './guardian';
import { createGuardCaptainFight, guardCaptainName, stepGuardCaptain, type GuardCaptainFight } from './guard-captain';
import { createJesterFight, stepJester, type JesterFight } from './jester';
import { createNavyAction, navyDefeatSeconds, stepNavyEnemy, type NavyAction } from './navy-enemies';
import { biomes } from './stage-one/biomes';
import { groundAt } from './stage-one/auto-tile';
import { fortArena, stageOneStart, stageOneTile, worldCaches, type WorldProp } from './stage-one/layout';
import { specialChoices, stepSpecials, type SpecialArc, type SpecialShot, type SpecialSlot, type SpecialZone } from './special-attacks';
import { clamp, type BattleView, type Point, type Stage } from './stages';
import { blocked, chunkSize, createMeadow, inMeadow, moveOnMeadow, openGround, syncMeadow, type MeadowWorld } from './world';

const gemExperience = 5;
const maxEnemies = 130;
const fieldItemDropRate = .05;
const treasureInterval = 20;
const treasureEquipmentChance = .12;
export const enemyWindup = .48;
export const enemyHitDuration = .13;
export const enemyFlashDuration = .05;
export const playerMaxMana = 100;
const knockbackDuration = .12;
const maximumKnockback = 68;
const weaponKnockback = { thrust: 5, slash: 9, wave: 14, anchor: 37, pistol: 8, pellet: 5 } as const;

export type Enemy = Point & { id: number; kind: EnemyKind; health: number; maxHealth: number; speed: number; radius: number; hitTime: number; slowTime: number; shotTimer: number; shotAngle: number; detour: number; knockback?: Point & { time: number }; navy?: NavyAction; aiSeconds?: number };
export type EnemyHit = (enemy: Enemy, damage: number, dx: number, dy: number, distance: number) => void;
type Pickup = Point & ({ kind: 'gem' | 'coin' | 'treasure'; worldId?: string } | { kind: 'equipment'; id: EquipmentId } | { kind: 'field'; id: FieldItemId });
type Shot = Point & { dx: number; dy: number; time: number; damage: number };
type PlayerShot = Shot & { kind: 'pistol' | 'pellet' };
type HostileShot = Shot & { guardianPhase?: GuardianFight['phase'] };
type Effect = Point & { radius: number; angle: number; time: number; duration: number } & (
  { kind: 'slash' | 'thrust' | 'muzzle' | 'wave' | 'anchor' | 'gem' | 'coin' | 'equipment' | 'treasure' | 'hit' | 'enemy-impact' | FieldItemId }
  | { kind: 'enemy-defeat'; enemyKind: EnemyKind }
);
type Phase = 'loading' | 'playing' | 'level-up' | 'treasure' | 'paused' | 'map' | 'defeated' | 'survived' | 'retreated';

export interface Upgrade {
  id: string;
  glyph: string;
  name: string;
  description: string;
  apply: (run: Run) => void;
}

const basicAttackUpgrades: Upgrade[] = [
  { id: 'damage', glyph: '✷', name: '날 세우기', description: '공격력 +25%', apply: ({ stats }) => { stats.damage *= 1.25; } },
  { id: 'haste', glyph: 'ϟ', name: '재빠른 손놀림', description: '기본 공격 쿨타임 17% 감소', apply: ({ stats }) => { stats.cooldown *= 0.83; } },
  { id: 'range', glyph: '◎', name: '넓어지는 파도', description: '기본 공격 범위 +18%', apply: ({ stats }) => { stats.range *= 1.18; } },
];
const supportUpgrades: Upgrade[] = [
  { id: 'speed', glyph: '➤', name: '순풍의 걸음', description: '이동 속도 +12%', apply: ({ stats }) => { stats.speed *= 1.12; } },
  { id: 'health', glyph: '+', name: '선원의 응급약', description: '최대 체력 +20 · 체력 20 회복', apply: (run) => { run.stats.maxHealth += 20; run.player.health += 20; } },
  { id: 'armor', glyph: '◆', name: '두꺼운 코트', description: '방어력 +2', apply: ({ stats }) => { stats.armor += 2; } },
  { id: 'pickup', glyph: '◈', name: '보물의 나침반', description: '아이템 수집 반경 +30', apply: ({ stats }) => { stats.pickupRadius += 30; } },
  { id: 'experience', glyph: '✦', name: '항해 일지', description: '경험치 배율 +20%p', apply: ({ stats }) => { stats.experienceMultiplier += 0.2; } },
];
const upgradePool = [...basicAttackUpgrades, ...supportUpgrades];

export interface Run {
  sailor: Sailor;
  stage: Stage;
  practice: boolean;
  unlimitedHealth: boolean;
  stats: Stats;
  weaponKind: WeaponKind;
  player: Point & { health: number; mana: number; direction: number; moveAngle: number; moving: boolean; facingLeft: boolean; hurtTime: number };
  phase: Phase;
  elapsed: number;
  attackTimer: number;
  spawnTimer: number;
  nextTreasureAt: number;
  kills: number;
  enemyHits: number;
  rewardCoins: number;
  collectedEquipment: EquipmentId[];
  excludedEquipment: Set<EquipmentId>;
  xp: number;
  level: number;
  magnetUntil: number;
  itemNotice?: { text: string; until: number };
  choices: Upgrade[];
  choiceSerial: number;
  treasureChoices: number;
  specials: SpecialSlot[];
  specialShots: SpecialShot[];
  specialZones: SpecialZone[];
  specialArcs: SpecialArc[];
  passiveUpgrades: Set<string>;
  exploration: Exploration;
  world?: MeadowWorld;
  boss?: 'pending' | 'active' | 'defeated';
  finalBoss?: 'active' | 'defeated';
  guardian?: GuardianFight;
  guardCaptain?: GuardCaptainFight;
  jester?: JesterFight;
  enemies: Enemy[];
  pickups: Pickup[];
  shots: PlayerShot[];
  hostileShots: HostileShot[];
  effects: Effect[];
  entityId: number;
  random: () => number;
}

export function pendingFortObjective(run: Run) {
  const { stage } = run;
  if (run.world?.stageOne && stage.kind === 'survival' && stage.finalBoss &&
    !run.practice && run.elapsed >= stage.duration && !run.finalBoss) return fortArena;
}

export function createRun(sailor: Sailor, stage: Stage, loadout: { stats: Stats; weapon?: WeaponAttack }, random = Math.random, ownedEquipment: readonly EquipmentId[] = [], practice = false, stageOneWorldSeed?: number): Run {
  const { stats, weapon } = loadout;
  const { x, y } = stage.kind === 'survival' && stage.biome === 'meadow'
    ? stageOneStart : { x: stage.width / 2, y: stage.height / 2 };
  const run: Run = {
    sailor, stage, practice, unlimitedHealth: false, stats: { ...stats }, weaponKind: weapon?.kind ?? 'sword',
    player: { x, y: stage.kind === 'boss' ? y + 40 : y, health: stats.maxHealth, mana: playerMaxMana, direction: stage.kind === 'boss' ? -Math.PI / 2 : 0, moveAngle: stage.kind === 'boss' ? -Math.PI / 2 : Math.PI / 2, moving: false, facingLeft: false, hurtTime: 0 },
    phase: 'playing', elapsed: 0, attackTimer: 0, spawnTimer: stage.kind === 'survival' && stage.biome === 'meadow' ? 4.8 : 2.8,
    nextTreasureAt: treasureInterval, kills: 0, enemyHits: 0, rewardCoins: 0, xp: 0, level: 1,
    collectedEquipment: [], excludedEquipment: new Set(ownedEquipment), magnetUntil: 0,
    choices: [], choiceSerial: 0, treasureChoices: 0, specials: [], specialShots: [], specialZones: [], specialArcs: [],
    passiveUpgrades: new Set(), exploration: new Exploration(),
    enemies: [], pickups: (stage.supplies ?? []).map((item) => ({ ...item, kind: 'field' })),
    shots: [], hostileShots: [], effects: [], entityId: 0, random,
  };
  if (stage.kind === 'survival') {
    run.world = createMeadow((random() * 4294967296) >>> 0, { x, y }, stage.biome, stageOneWorldSeed);
    updateMeadow(run);
    if (!practice) {
      run.boss = 'pending';
      const meadow = stage.biome === 'meadow';
      const opening = [{ x: x + 148, y: y + 25 }, { x: x - 165, y: y + 83 }, { x: x + 25, y: y - 183 }];
      for (const point of meadow ? opening.slice(0, 1) : opening) {
        const kind = meadow ? 'conscript' : 'wraith';
        const spawn = openGround(run.world, point, enemyTraits[kind].radius);
        if (spawn) addEnemy(run, spawn.x, spawn.y, kind);
      }
    }
  } else if (!practice) {
    run.guardian = createGuardianFight(addEnemy(run, x, y - 110, 'guardian'));
  }
  surveyRun(run);
  return run;
}

function surveyRun({ stage, world, player, exploration }: Run) {
  exploration.reveal(player, (x, y) => {
    if (!world || world.stageOne) {
      if (x < 0 || y < 0 || x >= stage.width || y >= stage.height) return undefined;
      return world?.stageOne
        ? groundAt(Math.floor(x / stageOneTile), Math.floor(y / stageOneTile), world.stageOne.state.seed) as ChartGround
        : 2;
    }
    const chunk = world.chunks.get(`${Math.floor(x / chunkSize)}:${Math.floor(y / chunkSize)}`);
    if (chunk?.obstacles.some((obstacle) => obstacle.kind === 'lake' &&
      (obstacle.x - x) ** 2 + (obstacle.y - y) ** 2 <= obstacle.radius ** 2)) return 3;
    return 0;
  });
}

export function xpRequired(level: number) {
  return 30 + (level - 1) * 18;
}

export function activeBoss(run: Run) {
  const boss = run.guardian?.enemy ?? run.guardCaptain?.enemy ?? (run.boss === 'active' ? run.enemies.find((enemy) => isMiniBoss(enemy.kind)) : undefined);
  return boss && boss.health > 0 ? boss : undefined;
}

export function actualDamage(run: Run) {
  const bonus = run.sailor.id === 'captain' ? Math.min(12, Math.floor(run.kills / 5)) : 0;
  return Math.round(run.stats.damage + bonus);
}

function offerChoice(run: Run) {
  const treasure = run.treasureChoices > 0;
  if (treasure) {
    run.treasureChoices--;
    run.phase = 'treasure';
  } else {
    const requirement = xpRequired(run.level);
    if (run.xp < requirement) return;
    run.xp -= requirement;
    run.level++;
    run.phase = 'level-up';
  }

  const { acquisitions, enhancements, evolutions } = specialChoices(run, treasure);
  const draw = (pool: Upgrade[]) => pool.splice(Math.floor(run.random() * pool.length), 1)[0];
  const choices: Upgrade[] = [];
  if (treasure) {
    if (evolutions.length) choices.push(draw(evolutions));
    if (acquisitions.length) choices.push(draw(acquisitions));
    const passives = [...upgradePool];
    const rewards = [...acquisitions, ...enhancements, ...evolutions];
    while (choices.length < 3) choices.push(draw(rewards.length ? rewards : passives));
  } else if (enhancements.length) {
    const passives = [...upgradePool];
    choices.push(draw(enhancements), draw(passives));
    choices.push(draw([...enhancements, ...passives]));
  } else {
    const basic = [...basicAttackUpgrades];
    const support = [...supportUpgrades];
    choices.push(draw(basic), draw(support));
    choices.push(draw([...basic, ...support]));
  }
  run.choices = choices;
  run.choiceSerial++;
}

export function pickUpgrade(run: Run, upgradeId: string) {
  if (run.phase !== 'level-up' && run.phase !== 'treasure') return false;
  const choice = run.choices.find((upgrade) => upgrade.id === upgradeId);
  if (!choice) return false;

  choice.apply(run);
  if (upgradePool.includes(choice)) run.passiveUpgrades.add(choice.id);
  run.choices = [];
  run.phase = 'playing';
  offerChoice(run);
  finishStage(run);
  return true;
}

export function advanceRun(run: Run, seconds: number, input: Point, aim?: Point, aimDirection?: Point, view?: BattleView, autoAim = false) {
  run.enemyHits = 0;
  if (run.phase !== 'playing') return;
  const { stage } = run;
  const timed = !run.practice && stage.kind === 'survival' && run.elapsed < stage.duration;
  const remaining = timed ? stage.duration - run.elapsed : Infinity;
  const dt = Math.max(0, Math.min(seconds, 0.045, remaining));
  run.elapsed += dt;
  movePlayer(run, dt, input);
  updateMeadow(run, view);
  surveyRun(run);
  if (stage.kind === 'survival') {
    if (!run.practice) {
      if (stage.finalBoss && run.elapsed >= stage.duration) {
        if (!run.finalBoss && (run.world?.stageOne?.inFort(run.player) ?? true)) spawnFinalBoss(run, stage.finalBoss, view);
      } else {
        spawnWave(run, dt, view);
        spawnMiniBoss(run, view);
        spawnTreasure(run, view);
      }
    }
    if (run.jester) stepJester(run.jester, run.player, dt, (damage) => hurtPlayer(run, damage));
    if (run.guardCaptain) stepGuardCaptain(run.guardCaptain, run.player, dt, {
      blocked: (point, radius) => blocked(run.world, point.x, point.y, radius),
      hurt: (damage) => hurtPlayer(run, damage),
      summon: (point, kind) => addEnemy(run, point.x, point.y, kind),
    });
  } else {
    stepGuardian(run, dt, ({ x, y, kind }) => addEnemy(run, x, y, kind));
  }

  for (const effect of run.effects) effect.time += dt;
  run.effects = run.effects.filter((effect) => effect.time < effect.duration);
  moveEnemies(run, dt, view);
  moveHostileShots(run, dt);
  if (run.player.health <= 0) {
    run.phase = 'defeated';
    return;
  }
  const automaticTarget = autoAim ? nearestVisibleEnemy(run, view) : undefined;
  const target = automaticTarget ?? aim;
  if (aimDirection && !automaticTarget) {
    run.player.direction = Math.atan2(aimDirection.y, aimDirection.x);
  } else if (target && Math.hypot(target.x - run.player.x, target.y - run.player.y) > 1) {
    run.player.direction = Math.atan2(target.y - run.player.y, target.x - run.player.x);
  }
  stepWeapon(run, dt);
  moveShots(run, dt);
  stepSpecials(run, dt, (enemy, damage, dx, dy, distance) => hit(run, enemy, damage, dx, dy, distance));
  dropLoot(run);
  collectLoot(run, dt);
  if (run.practice || (run.guardian?.enemy.health !== 0 && run.finalBoss !== 'defeated')) offerChoice(run);
  finishStage(run);
}

function nearestVisibleEnemy(run: Run, view?: BattleView) {
  let nearest: Enemy | undefined;
  let closest = Infinity;
  const framed = view && view.width > 0 && view.height > 0;
  for (const enemy of run.enemies) {
    if (enemy.health <= 0) continue;
    if (framed && (enemy.x < view.x || enemy.x > view.x + view.width || enemy.y < view.y || enemy.y > view.y + view.height)) continue;
    const dx = enemy.x - run.player.x;
    const dy = enemy.y - run.player.y;
    const distance = dx * dx + dy * dy;
    if (distance <= 1 || distance >= closest) continue;
    closest = distance;
    nearest = enemy;
  }
  return nearest;
}

function finishStage(run: Run) {
  if (run.phase !== 'playing' || run.practice) return;
  const { stage } = run;
  const cleared = stage.kind === 'boss' ? run.guardian?.enemy.health === 0
    : run.elapsed >= stage.duration && (!stage.finalBoss || run.finalBoss === 'defeated');
  if (!cleared) return;
  run.phase = 'survived';
  run.rewardCoins += run.stage.clearReward;
}

function confine(point: Point, stage: Stage, margin: number) {
  if (stage.kind === 'survival') return;
  point.x = clamp(point.x, margin, stage.width - margin);
  point.y = clamp(point.y, margin, stage.height - margin);
}

export function updateMeadow(run: Run, view?: BattleView) {
  const world = run.world;
  if (!world) return;
  const width = view && view.width > 0 ? view.width : 1000;
  const height = view && view.height > 0 ? view.height : 600;
  const { x, y } = run.player;
  if (world.stageOne) {
    const map = world.stageOne;
    if (!map.update(run.player, run.elapsed)) return;
    run.enemies = run.enemies.filter((enemy) => isMiniBoss(enemy.kind) || enemy.kind === 'guard-captain' || map.retained(enemy));
    run.hostileShots = run.hostileShots.filter((shot) => map.retained(shot));
    for (const cache of worldCaches) {
      if (map.state.opened.has(cache.id) || !map.active(cache)) continue;
      if (run.pickups.some((pickup) => pickup.kind === 'treasure' && pickup.worldId === cache.id)) continue;
      const point = openGround(world, cache, 14);
      if (point) run.pickups.push({ ...point, kind: 'treasure', worldId: cache.id });
    }
    return;
  }
  if (!syncMeadow(world, { x: x - width / 2, y: y - height / 2, width, height })) return;
  run.enemies = run.enemies.filter((enemy) => isMiniBoss(enemy.kind) || enemy.kind === 'guard-captain' || inMeadow(world, enemy));
  run.pickups = run.pickups.filter((pickup) => inMeadow(world, pickup));
  run.hostileShots = run.hostileShots.filter((shot) => inMeadow(world, shot));
}

function movePlayer(run: Run, dt: number, input: Point) {
  const { player } = run;
  const length = Math.hypot(input.x, input.y);
  player.hurtTime = Math.max(0, player.hurtTime - dt);
  player.moving = length > 0;
  if (!player.moving) return;

  if (Math.abs(input.x) > .08) player.facingLeft = input.x < 0;
  player.moveAngle = Math.atan2(input.y, input.x);
  player.direction = player.moveAngle;
  const step = run.stats.speed * dt / Math.max(length, 1);
  moveOnMeadow(run.world, player, input.x * step, input.y * step, 13);
  confine(player, run.stage, 19);
}

function stageOneRegular(kind: EnemyKind) {
  return kind === 'conscript' || kind === 'recruit' || kind === 'gunner';
}

function addEnemy(run: Run, x: number, y: number, kind: EnemyKind = 'wraith') {
  const traits = enemyTraits[kind];
  const elapsed = Math.min(run.elapsed, 90);
  const navy = createNavyAction(kind);
  const map = run.world?.stageOne;
  const threat = navy && map ? biomes[map.region].threat : 1;
  const health = Math.round((traits.health + Math.floor(elapsed / 12) * 5) * threat);
  const regular = map && stageOneRegular(kind);
  const speed = (traits.speed + (regular ? run.random() * 8 : run.random() * 14 + elapsed * .29)) * (1 + (threat - 1) * .55);
  const enemy: Enemy = {
    id: run.entityId++, kind, x, y, health, maxHealth: health, speed, radius: traits.radius,
    hitTime: 0, slowTime: 0, shotTimer: kind === 'boss' ? 1.65 : 1.1 + run.random(), shotAngle: 0, detour: 0,
    navy,
  };
  run.enemies.push(enemy);
  return enemy;
}

function spawnWave(run: Run, dt: number, view?: BattleView) {
  run.spawnTimer -= dt;
  if (run.spawnTimer > 0 || run.enemies.length >= maxEnemies) return;
  const wave = enemyWave(run.elapsed, run.world?.biome === 'meadow');
  const map = run.world?.stageOne;
  const style = map ? biomes[map.region] : undefined;
  const pace = stageOnePace(run.elapsed);
  run.spawnTimer = wave.interval / (1 + ((style?.threat ?? 1) - 1) * pace);
  const count = Math.min(wave.group, maxEnemies - run.enemies.length);
  for (let index = 0; index < count; index += 1) {
    let kind = wave.kinds[run.entityId % wave.kinds.length];
    if (style) {
      if (run.elapsed >= 45 && run.random() < style.ranged) kind = 'gunner';
      else kind = run.random() < style.recruit * (.6 + .4 * pace) ? 'recruit' : 'conscript';
    }
    const target = enemySpawnPoint(run, view);
    const radius = enemyTraits[kind].radius;
    const spawn = map ? map.spawnNear(target, radius, view) : openGround(run.world, target, radius);
    if (spawn && (!run.world || inMeadow(run.world, spawn))) addEnemy(run, spawn.x, spawn.y, kind);
  }
}

function enemySpawnPoint(run: Run, view?: BattleView) {
  const { player, stage } = run;
  const fraction = run.random();
  if (view && view.width > 0 && view.height > 0) {
    const margin = 64;
    const distance = 270;
    const cross = { x: view.x + view.width * fraction, y: view.y + view.height * fraction };
    confine(cross, stage, 18);
    const { x, y } = cross;
    const edges = [
      { x: Math.min(view.x - margin, player.x - distance), y },
      { x: Math.max(view.x + view.width + margin, player.x + distance), y },
      { x, y: Math.min(view.y - margin, player.y - distance) },
      { x, y: Math.max(view.y + view.height + margin, player.y + distance) },
    ].filter((point) => stage.kind === 'survival' || (point.x >= 18 && point.x <= stage.width - 18 && point.y >= 18 && point.y <= stage.height - 18));
    if (edges.length) return edges[Math.floor(run.random() * edges.length)];
  }
  const angle = fraction * Math.PI * 2;
  const dx = Math.cos(angle) * 595;
  const dy = Math.sin(angle) * 395;
  const spawn = { x: player.x + dx, y: player.y + dy };
  confine(spawn, stage, 18);
  if (Math.hypot(spawn.x - player.x, spawn.y - player.y) < 270) {
    spawn.x = player.x - dx;
    spawn.y = player.y - dy;
    confine(spawn, stage, 18);
  }
  return spawn;
}

function spawnTreasure(run: Run, view?: BattleView) {
  if (run.stage.kind !== 'survival' || run.elapsed < run.nextTreasureAt || run.elapsed >= run.stage.duration) return;
  const worldId = run.world?.stageOne ? `timed-cache-${run.nextTreasureAt}` : undefined;
  run.nextTreasureAt += treasureInterval;
  const { player, stage } = run;
  const visible = view && view.width >= 120 && view.height >= 120 ? view : undefined;
  const range = visible ? Math.min(155, Math.min(visible.width, visible.height) * .32) : 140;
  const point = nearbyOpenGround(run, range, 14) ?? player;
  run.pickups.push({ x: point.x, y: point.y, kind: 'treasure', worldId });
}

function nearbyOpenGround(run: Run, distance: number, radius: number, rotation = run.random() * Math.PI * 2) {
  const { player, stage, world } = run;
  for (const range of [distance, distance * .7, distance * 1.2]) {
    for (let index = 0; index < 12; index++) {
      const angle = rotation + index * Math.PI / 6;
      const point = { x: player.x + Math.cos(angle) * range, y: player.y + Math.sin(angle) * range };
      confine(point, stage, radius);
      if (Math.hypot(point.x - player.x, point.y - player.y) >= range * .75 && !blocked(world, point.x, point.y, radius)) return point;
    }
  }
}

function bossSpawnPoint(run: Run, kind: EnemyKind, view?: BattleView) {
  const range = view && view.width > 0 && view.height > 0 ? clamp(Math.min(view.width, view.height) * .42, 118, 235) : run.practice ? 142 : 215;
  return nearbyOpenGround(run, range, enemyTraits[kind].radius, run.practice ? -Math.PI / 2 : undefined);
}

function spawnMiniBoss(run: Run, view?: BattleView) {
  if (run.stage.kind !== 'survival' || run.boss === 'active') return false;
  if (!run.practice && (run.boss !== 'pending' || run.elapsed < run.stage.bossAt)) return false;
  const kind = run.stage.miniBoss;
  const spawn = bossSpawnPoint(run, kind, view);
  if (!spawn) return false;
  const enemy = addEnemy(run, spawn.x, spawn.y, kind);
  if (kind === 'jester') run.jester = createJesterFight(enemy);
  run.boss = 'active';
  return true;
}

function spawnFinalBoss(run: Run, kind: 'guard-captain', view?: BattleView) {
  const map = !run.practice && run.world?.stageOne;
  const awayFromCenter = Math.hypot(run.player.x - fortArena.x, run.player.y - fortArena.y) < 85;
  const point = { x: fortArena.x + (awayFromCenter ? 125 : 0), y: fortArena.y };
  const spawn = map ? openGround(run.world, point, enemyTraits[kind].radius) : bossSpawnPoint(run, kind, view);
  if (!spawn) return false;
  if (!run.practice) {
    run.enemies.length = 0;
    run.hostileShots.length = 0;
    run.jester = undefined;
    if (run.boss !== 'defeated') run.boss = undefined;
  }
  run.guardCaptain = createGuardCaptainFight(addEnemy(run, spawn.x, spawn.y, kind));
  run.finalBoss = 'active';
  return true;
}

export function practiceCommand(run: Run, command: string) {
  if (!run.practice || run.phase !== 'playing') return;

  if (command === 'enemies') {
    const kinds: EnemyKind[] = run.world?.biome === 'meadow'
      ? ['conscript', 'conscript', 'conscript', 'conscript', 'recruit']
      : ['wraith', 'runner', 'armored', 'gunner', 'wraith'];
    let spawned = 0;
    for (const [index, kind] of kinds.entries()) {
      if (run.enemies.length >= maxEnemies) break;
      const position = nearbyOpenGround(run, 105 + index * 14, enemyTraits[kind].radius);
      if (position) {
        addEnemy(run, position.x, position.y, kind);
        spawned++;
      }
    }
    return spawned ? `몬스터 ${spawned}마리 소환` : '소환할 공간이 없습니다.';
  }
  if (command === 'boss' || command === 'mini-boss') {
    if (activeBoss(run)) return '보스가 이미 전장에 있습니다.';
    if (run.stage.kind === 'survival') {
      if (command === 'boss' && run.stage.finalBoss) {
        return spawnFinalBoss(run, run.stage.finalBoss) ? `${guardCaptainName} 소환` : '소환할 공간이 없습니다.';
      }
      return spawnMiniBoss(run) ? '중간 보스 소환' : '소환할 공간이 없습니다.';
    }
    const position = nearbyOpenGround(run, 144, enemyTraits.guardian.radius, -Math.PI / 2);
    if (!position) return '소환할 공간이 없습니다.';
    run.guardian = createGuardianFight(addEnemy(run, position.x, position.y, 'guardian'));
    return '심해의 문지기 소환';
  }
  if (command === 'heal') {
    run.player.health = run.stats.maxHealth;
    return '체력 회복';
  }
  if (command === 'unlimited-health') {
    run.unlimitedHealth = !run.unlimitedHealth;
    if (run.unlimitedHealth) run.player.health = run.stats.maxHealth;
    return run.unlimitedHealth ? '무한 체력 켜짐' : '무한 체력 꺼짐';
  }
  if (command === 'treasure') {
    const point = nearbyOpenGround(run, 84, 14) ?? run.player;
    run.pickups.push({ x: point.x, y: point.y, kind: 'treasure' });
    return '보물상자 배치';
  }
}

function moveEnemies(run: Run, frameSeconds: number, view?: BattleView) {
  const { player } = run;
  const map = run.world?.stageOne;
  const stageOneSpeed = .64 + .74 * stageOnePace(run.elapsed);
  for (const enemy of run.enemies) {
    let dt = frameSeconds;
    if (map && enemy.kind !== 'guard-captain' && !isMiniBoss(enemy.kind)) {
      if (!map.active(enemy)) continue;
      const far = Math.hypot(player.x - enemy.x, player.y - enemy.y) > 750
        && (!view || enemy.x < view.x - 100 || enemy.x > view.x + view.width + 100 || enemy.y < view.y - 100 || enemy.y > view.y + view.height + 100);
      if (far) {
        enemy.aiSeconds = (enemy.aiSeconds ?? 0) + dt;
        if (enemy.aiSeconds < .12) continue;
        dt = enemy.aiSeconds;
      }
      enemy.aiSeconds = 0;
    }
    const guardian = enemy.kind === 'guardian' ? run.guardian : undefined;
    enemy.hitTime = Math.max(0, enemy.hitTime - dt);
    enemy.slowTime = Math.max(0, enemy.slowTime - dt);
    const guardCaptain = enemy.kind === 'guard-captain';
    if ((guardian && guardian.transition > 0) || (guardCaptain && run.guardCaptain?.attack)) continue;
    const pushedSeconds = Math.min(dt, enemy.knockback?.time ?? 0);
    if (pushedSeconds > 0) stepKnockback(run, enemy, pushedSeconds);
    if (enemy.navy && !stepNavyEnemy(enemy.navy, enemy, player, dt, {
      move: (dx, dy) => pushEnemy(run, enemy, dx, dy),
      hurt: (damage) => hurtPlayer(run, damage),
      random: run.random,
    })) continue;
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    const border = enemy.radius + 13;
    const gunner = enemy.kind === 'gunner';
    const ranged = gunner || enemy.kind === 'boss';
    if (ranged) {
      if (distance <= (gunner ? 344 : 490)) stepEnemyWeapon(run, enemy, dt, Math.atan2(dy, dx));
      else enemy.shotTimer = Math.max(enemy.shotTimer, enemyWindup + dt);
    }
    if (distance <= border) {
      if (guardCaptain) continue;
      const damage = 11 + enemyTraits[enemy.kind].damage + (guardian ? (guardian.phase - 1) * 3 : Math.floor(Math.min(run.elapsed, 90) / 25) * 2);
      if (hurtPlayer(run, damage)) pushEnemy(run, enemy, -dx / (distance || 1) * 20, -dy / (distance || 1) * 20);
      continue;
    }
    if (guardian?.attack || (enemy.kind === 'jester' && run.jester?.attack) || (gunner && distance >= 125 && distance <= 218)) continue;
    const difficultySpeed = map && stageOneRegular(enemy.kind) ? stageOneSpeed : guardian ? 1 + (guardian.phase - 1) * .12 : 1;
    const speed = enemy.speed * difficultySpeed * (enemy.slowTime > 0 ? .58 : 1);
    const step = Math.min(distance - border, speed * (dt - .5 * pushedSeconds));
    const angle = Math.atan2(dy, dx) + (gunner && distance < 125 ? Math.PI : 0);
    const x = enemy.x;
    const y = enemy.y;
    enemy.detour = Math.max(0, enemy.detour - dt);
    const heading = angle + (enemy.detour > 0 ? (enemy.id % 2 ? 1.12 : -1.12) : 0);
    pushEnemy(run, enemy, Math.cos(heading) * step, Math.sin(heading) * step);
    if (Math.hypot(enemy.x - x, enemy.y - y) < step * .35) {
      enemy.detour = .45;
      const turn = angle + (enemy.id % 2 ? 1.62 : -1.62);
      pushEnemy(run, enemy, Math.cos(turn) * step, Math.sin(turn) * step);
    }
  }
}

function pushEnemy(run: Run, enemy: Enemy, dx: number, dy: number) {
  moveOnMeadow(run.world, enemy, dx, dy, enemy.radius);
  confine(enemy, run.stage, enemy.radius);
}

function stepKnockback(run: Run, enemy: Enemy, dt: number) {
  const motion = enemy.knockback;
  if (!motion) return;
  const remaining = Math.max(0, motion.time - dt);
  const fraction = (remaining / motion.time) ** 2;
  pushEnemy(run, enemy, motion.x * (1 - fraction), motion.y * (1 - fraction));
  enemy.knockback = remaining > 0
    ? { x: motion.x * fraction, y: motion.y * fraction, time: remaining }
    : undefined;
}

function hurtPlayer(run: Run, damage: number) {
  if (run.player.hurtTime > 0) return false;
  if (!run.practice || !run.unlimitedHealth) {
    run.player.health = Math.max(0, run.player.health - Math.max(1, damage - run.stats.armor));
  }
  run.player.hurtTime = .66;
  addEffect(run, 'hit', run.player, 35, 0, .32);
  return true;
}

function stepEnemyWeapon(run: Run, enemy: Enemy, dt: number, angle: number) {
  if (enemy.shotTimer > enemyWindup) enemy.shotAngle = angle;
  enemy.shotTimer -= dt;
  if (enemy.shotTimer > 0) return;
  const boss = enemy.kind === 'boss';
  enemy.shotTimer = boss ? 2.65 : 3.05 + run.random() * .65;
  const count = boss ? 7 : 3;
  const speed = boss ? 213 : 185;
  for (let index = 0; index < count; index++) {
    const direction = enemy.shotAngle + (index - (count - 1) / 2) * .21;
    const dx = Math.cos(direction);
    const dy = Math.sin(direction);
    run.hostileShots.push({
      x: enemy.x + dx * enemy.radius, y: enemy.y + dy * enemy.radius,
      dx: dx * speed, dy: dy * speed, time: boss ? 2.55 : 2.3, damage: boss ? 24 : 15,
    });
  }
}

function moveHostileShots(run: Run, dt: number) {
  run.hostileShots = run.hostileShots.filter((shot) => {
    shot.time -= dt;
    if (shot.time <= 0) return false;
    shot.x += shot.dx * dt;
    shot.y += shot.dy * dt;
    if (run.stage.kind === 'boss' && (shot.x < 0 || shot.x > run.stage.width || shot.y < 0 || shot.y > run.stage.height)) return false;
    if (blocked(run.world, shot.x, shot.y, 4)) return false;
    if ((shot.x - run.player.x) ** 2 + (shot.y - run.player.y) ** 2 > 19 ** 2) return true;
    hurtPlayer(run, shot.damage);
    return false;
  });
}

function addEffect(run: Run, kind: Exclude<Effect['kind'], 'enemy-defeat'>, point: Point, radius: number, angle: number, duration: number) {
  run.effects.push({ kind, x: point.x, y: point.y, radius, angle, duration, time: 0 });
}

function hit(run: Run, enemy: Enemy, damage: number, dx: number, dy: number, distance: number) {
  if (enemy.health <= 0) return;
  const previousHealth = enemy.health;
  const guardian = run.guardian?.enemy === enemy ? run.guardian : undefined;
  if (guardian) {
    if (damageGuardian(guardian, damage)) {
      run.hostileShots.length = 0;
      enemy.knockback = undefined;
    }
  } else {
    enemy.health -= damage;
  }
  if (enemy.health >= previousHealth) return;
  run.enemyHits++;
  if (enemy.hitTime === 0 || enemy.health <= 0) {
    enemy.hitTime = enemyHitDuration;
    addEffect(run, 'enemy-impact', enemy, clamp(enemy.radius * 2.25, 22, 52), 0, .17);
  }
  if (enemy.health <= 0) {
    run.effects.push({ kind: 'enemy-defeat', enemyKind: enemy.kind, x: enemy.x, y: enemy.y, radius: enemy.radius, angle: 0, time: 0, duration: enemy.navy ? navyDefeatSeconds : enemyFlashDuration });
    return;
  }
  if ((guardian?.transition ?? 0) > 0 || (run.guardCaptain?.enemy === enemy && run.guardCaptain.attack)) return;
  const length = Math.hypot(dx, dy);
  const weight = enemyTraits[enemy.kind].knockback;
  const x = (enemy.knockback?.x ?? 0) + (length > 0 ? dx / length : Math.cos(run.player.direction)) * distance * weight;
  const y = (enemy.knockback?.y ?? 0) + (length > 0 ? dy / length : Math.sin(run.player.direction)) * distance * weight;
  const cap = Math.max(1, Math.hypot(x, y) / (maximumKnockback * weight));
  enemy.knockback = { x: x / cap, y: y / cap, time: knockbackDuration };
}

export const slashHalfAngle = 0.84;
export const thrustHalfWidth = 7;

function stepWeapon(run: Run, dt: number) {
  run.attackTimer = Math.max(0, run.attackTimer - dt);
  if (run.attackTimer > 0) return;
  const { player, stats } = run;
  run.attackTimer = stats.cooldown;
  const angle = player.direction;
  const forwardX = Math.cos(angle);
  const forwardY = Math.sin(angle);
  const damage = actualDamage(run);
  const captain = run.sailor.id === 'captain';
  const pistol = captain && run.weaponKind === 'pistol';
  if (run.sailor.id === 'wanderer' || pistol) {
    const speed = pistol ? 690 : 530;
    const range = pistol ? stats.range : stats.range + 40;
    run.shots.push({ x: player.x, y: player.y, dx: forwardX * speed, dy: forwardY * speed, time: range / speed, damage, kind: pistol ? 'pistol' : 'pellet' });
    if (pistol) addEffect(run, 'muzzle', { x: player.x + forwardX * 18, y: player.y + forwardY * 18 }, 11, angle, .14);
    return;
  }

  const kind = captain ? (run.weaponKind === 'dagger' ? 'thrust' : 'slash') : run.sailor.id === 'diva' ? 'wave' : 'anchor';
  const offset = captain ? 0 : stats.range * .3;
  const origin = { x: player.x + forwardX * offset, y: player.y + forwardY * offset };
  for (const enemy of run.enemies) {
    const dx = enemy.x - origin.x;
    const dy = enemy.y - origin.y;
    if (kind === 'thrust') {
      const along = dx * forwardX + dy * forwardY;
      const side = Math.abs(dy * forwardX - dx * forwardY);
      if (along > 0 && along <= stats.range + enemy.radius && side <= thrustHalfWidth + enemy.radius) hit(run, enemy, damage, forwardX, forwardY, weaponKnockback.thrust);
      continue;
    }
    const distance = Math.hypot(dx, dy);
    if (distance > stats.range) continue;
    if (kind === 'slash' && Math.cos(Math.atan2(dy, dx) - angle) < Math.cos(slashHalfAngle)) continue;
    hit(run, enemy, damage, dx, dy, weaponKnockback[kind]);
  }
  const map = run.world?.stageOne;
  for (const prop of map?.collision.propsNear(origin.x, origin.y, stats.range + 12) ?? []) {
    const dx = prop.x - origin.x;
    const dy = prop.y - origin.y;
    const along = dx * forwardX + dy * forwardY;
    const side = Math.abs(dy * forwardX - dx * forwardY);
    const distance = Math.hypot(dx, dy);
    const hits = kind === 'thrust' ? along > 0 && along <= stats.range + 9 && side <= thrustHalfWidth + 9
      : distance <= stats.range + 9 && (kind !== 'slash' || along >= distance * Math.cos(slashHalfAngle));
    if (hits) hitScenery(run, prop, damage);
  }
  addEffect(run, kind, origin, stats.range, angle, kind === 'thrust' ? .20 : .33);
}

function hitScenery(run: Run, prop: WorldProp, damage: number) {
  if (!run.world?.stageOne?.state.hitProp(prop, damage)) return;
  run.pickups.push({ x: prop.x, y: prop.y, kind: 'coin', worldId: prop.id });
  addEffect(run, 'coin', prop, 18, 0, .28);
}

function moveShots(run: Run, dt: number) {
  for (const shot of run.shots) {
    const travelTime = Math.min(dt, shot.time);
    shot.time -= dt;
    const speed = Math.hypot(shot.dx, shot.dy);
    const unitX = shot.dx / speed;
    const unitY = shot.dy / speed;
    let nearest = speed * travelTime;
    let target: Enemy | undefined;
    let scenery: WorldProp | undefined;
    for (const enemy of run.enemies) {
      if (enemy.health <= 0) continue;
      const dx = enemy.x - shot.x;
      const dy = enemy.y - shot.y;
      const along = dx * unitX + dy * unitY;
      const side = dy * unitX - dx * unitY;
      const overlap = (enemy.radius + 5) ** 2 - side * side;
      if (overlap < 0) continue;
      const extent = Math.sqrt(overlap);
      const entry = Math.max(0, along - extent);
      if (along + extent < 0 || entry > nearest || (target && entry === nearest)) continue;
      nearest = entry;
      target = enemy;
    }
    const collision = run.world?.stageOne?.collision;
    for (const prop of collision?.propsNear(shot.x, shot.y, nearest + 12) ?? []) {
      if (prop.art !== 'crate' && prop.art !== 'stacked_crates' && prop.art !== 'barrel') continue;
      const dx = prop.x - shot.x;
      const dy = prop.y - 5 - shot.y;
      const along = dx * unitX + dy * unitY;
      const side = Math.abs(dy * unitX - dx * unitY);
      if (along < 0 || along >= nearest || side > 12) continue;
      nearest = along;
      scenery = prop;
    }
    if (scenery) {
      hitScenery(run, scenery, shot.damage);
      shot.time = 0;
      continue;
    }
    if (target) {
      hit(run, target, shot.damage, unitX, unitY, weaponKnockback[shot.kind]);
      shot.time = 0;
      continue;
    }
    shot.x += shot.dx * travelTime;
    shot.y += shot.dy * travelTime;
  }
  run.shots = run.shots.filter((shot) => shot.time > 0);
}

function dropLoot(run: Run) {
  run.enemies = run.enemies.filter((enemy) => {
    if (enemy.health > 0) return true;
    run.kills += 1;
    if (enemy.kind === 'guardian') return false;
    if (enemy.kind === 'guard-captain') {
      run.world?.stageOne?.state.defeatedBosses.add('guard-captain');
      if (!run.practice) run.world?.stageOne?.state.events.add('fort-defense');
      run.finalBoss = 'defeated';
      run.guardCaptain = undefined;
      if (!run.practice) return false;
    } else if (isMiniBoss(enemy.kind)) {
      run.world?.stageOne?.state.defeatedBosses.add(enemy.kind);
      run.boss = 'defeated';
      if (enemy.kind === 'jester') run.jester = undefined;
    }
    if (isMiniBoss(enemy.kind) || enemy.kind === 'guard-captain') {
      const chest = openGround(run.world, enemy, 14) ?? run.player;
      const worldId = run.world?.stageOne ? `boss-chest-${enemy.id}` : undefined;
      run.pickups.push({ x: chest.x, y: chest.y, kind: 'treasure', worldId });
    }
    run.pickups.push({ x: enemy.x, y: enemy.y, kind: 'gem' });
    if (run.kills === 1 || run.kills % 3 === 0) {
      run.pickups.push({ x: enemy.x + 13, y: enemy.y - 8, kind: 'coin' });
    }
    const gear = rollEquipmentDrop(run.stage.number, run.excludedEquipment, run.random);
    if (gear) {
      run.excludedEquipment.add(gear.id);
      const chest = { x: enemy.x - 16, y: enemy.y + 10, kind: 'equipment' as const, id: gear.id };
      confine(chest, run.stage, 16);
      run.pickups.push(chest);
    }
    const roll = run.random();
    if (roll < fieldItemDropRate) {
      const id = fieldItemIds[Math.floor(roll / fieldItemDropRate * fieldItemIds.length)];
      const item = { x: enemy.x, y: enemy.y + 21, kind: 'field' as const, id };
      confine(item, run.stage, 16);
      run.pickups.push(item);
    }
    return false;
  });
}

function useFieldItem(run: Run, id: FieldItemId) {
  const { player } = run;
  const item = fieldItems[id];
  let message: string = item.message;

  if (id === 'ration') {
    const recovered = Math.min(25, run.stats.maxHealth - player.health);
    player.health += recovered;
    message = `체력 +${Math.ceil(recovered)}`;
    addEffect(run, id, player, 34, 0, .55);
  } else if (id === 'compass') {
    run.magnetUntil = run.elapsed + 3;
    addEffect(run, id, player, 108, 0, .65);
  } else {
    const radius = 185;
    for (const enemy of run.enemies) {
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius) continue;
      hit(run, enemy, 42, dx, dy, 65);
    }
    addEffect(run, id, player, radius, 0, .5);
  }

  run.itemNotice = { text: `${item.name} · ${message}`, until: run.elapsed + 2.7 };
}

function openTreasure(run: Run, chest: Point) {
  run.rewardCoins += 3;
  run.treasureChoices++;
  if (run.random() < treasureEquipmentChance) {
    const gear = rollChestEquipment(run.stage.number, run.excludedEquipment, run.random);
    if (gear) {
      run.excludedEquipment.add(gear.id);
      run.collectedEquipment.push(gear.id);
    }
  }

  const rolled = fieldItemIds[Math.floor(run.random() * fieldItemIds.length)];
  const item = rolled === 'ration' && run.player.health >= run.stats.maxHealth ? 'compass' : rolled;
  useFieldItem(run, item);
  addEffect(run, 'treasure', chest, 46, 0, .62);
  run.itemNotice = { text: `보물 상자 · 금화 +3 · ${fieldItems[item].name}`, until: run.elapsed + 2.7 };
  return item;
}

function collectLoot(run: Run, dt: number) {
  const { player, stats } = run;
  const earlyGiantBonus = run.sailor.id === 'giant' && run.level < 5 ? 0.4 : 0;
  const xpPerGem = Math.round(gemExperience * (stats.experienceMultiplier + earlyGiantBonus));
  let blast = false;
  run.pickups = run.pickups.filter((pickup) => {
    const dx = player.x - pickup.x;
    const dy = player.y - pickup.y;
    const distance = Math.hypot(dx, dy);
    if (pickup.kind === 'treasure') {
      if (distance > 24) return true;
      const state = run.world?.stageOne?.state;
      if (state && pickup.worldId) {
        if (state.opened.has(pickup.worldId)) return false;
        state.opened.add(pickup.worldId);
        state.events.add(pickup.worldId);
        state.rewards.add(pickup.worldId);
      }
      const item = openTreasure(run, pickup);
      blast ||= item === 'powder';
      return false;
    }
    if (pickup.kind === 'field') {
      if (distance > 23 || (pickup.id === 'ration' && player.health >= stats.maxHealth)) return true;
      useFieldItem(run, pickup.id);
      blast ||= pickup.id === 'powder';
      return false;
    }
    if (distance <= 18) {
      if (pickup.kind === 'equipment') run.collectedEquipment.push(pickup.id);
      else if (pickup.kind === 'coin') {
        run.rewardCoins += 1;
        if (pickup.worldId) run.world?.stageOne?.state.rewards.add(pickup.worldId);
      }
      else run.xp += xpPerGem;
      addEffect(run, pickup.kind, pickup, 22, 0, 0.35);
      return false;
    }
    const drawnToCompass = run.elapsed < run.magnetUntil && pickup.kind !== 'equipment';
    if (distance < (drawnToCompass ? Math.max(650, stats.pickupRadius) : stats.pickupRadius)) {
      const step = Math.min(distance, (drawnToCompass ? 520 : 340) * dt);
      pickup.x += dx / distance * step;
      pickup.y += dy / distance * step;
    }
    return true;
  });
  if (blast) dropLoot(run);
}
