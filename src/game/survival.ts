import type { Sailor, Stats } from './characters';
import { enemyTraits, enemyWave, type EnemyKind } from './enemies';
import { rollChestEquipment, rollEquipmentDrop, type EquipmentId } from './equipment';
import { fieldItemIds, fieldItems, type FieldItemId } from './field-items';
import { clamp, type BattleView, type Point, type Stage } from './stages';

const gemExperience = 5;
const maxEnemies = 130;
const fieldItemDropRate = .05;
const treasureInterval = 20;
const treasureEquipmentChance = .12;

type Enemy = Point & { id: number; kind: EnemyKind; health: number; speed: number; radius: number; hitTime: number };
type Pickup = Point & ({ kind: 'gem' | 'coin' | 'treasure' } | { kind: 'equipment'; id: EquipmentId } | { kind: 'field'; id: FieldItemId });
type Shot = Point & { dx: number; dy: number; time: number; damage: number };
type Effect = Point & { kind: 'slash' | 'wave' | 'anchor' | 'gem' | 'coin' | 'equipment' | 'treasure' | 'hit' | FieldItemId; radius: number; angle: number; time: number; duration: number };
type Phase = 'playing' | 'level-up' | 'paused' | 'defeated' | 'survived' | 'retreated';

export interface Upgrade {
  id: string;
  glyph: string;
  name: string;
  description: string;
  apply: (run: Run) => void;
}

const upgradePool: Upgrade[] = [
  { id: 'damage', glyph: '✷', name: '날 세우기', description: '공격력 +25%', apply: ({ stats }) => { stats.damage *= 1.25; } },
  { id: 'haste', glyph: 'ϟ', name: '재빠른 손놀림', description: '공격 간격 17% 감소', apply: ({ stats }) => { stats.cooldown *= 0.83; } },
  { id: 'speed', glyph: '➤', name: '순풍의 걸음', description: '이동 속도 +12%', apply: ({ stats }) => { stats.speed *= 1.12; } },
  { id: 'range', glyph: '◎', name: '넓어지는 파도', description: '공격 범위 +18%', apply: ({ stats }) => { stats.range *= 1.18; } },
  { id: 'health', glyph: '+', name: '선원의 응급약', description: '최대 체력 +20 · 체력 20 회복', apply: (run) => { run.stats.maxHealth += 20; run.player.health += 20; } },
  { id: 'armor', glyph: '◆', name: '두꺼운 코트', description: '방어력 +2', apply: ({ stats }) => { stats.armor += 2; } },
  { id: 'pickup', glyph: '◈', name: '보물의 나침반', description: '아이템 수집 반경 +30', apply: ({ stats }) => { stats.pickupRadius += 30; } },
  { id: 'experience', glyph: '✦', name: '항해 일지', description: '경험치 배율 +20%p', apply: ({ stats }) => { stats.experienceMultiplier += 0.2; } },
];

export interface Run {
  sailor: Sailor;
  stage: Stage;
  stats: Stats;
  player: Point & { health: number; direction: number; moving: boolean; hurtTime: number };
  phase: Phase;
  elapsed: number;
  attackTimer: number;
  spawnTimer: number;
  nextTreasureAt: number;
  kills: number;
  rewardCoins: number;
  collectedEquipment: EquipmentId[];
  excludedEquipment: Set<EquipmentId>;
  xp: number;
  level: number;
  magnetUntil: number;
  itemNotice?: { text: string; until: number };
  choices: Upgrade[];
  enemies: Enemy[];
  pickups: Pickup[];
  shots: Shot[];
  effects: Effect[];
  entityId: number;
  random: () => number;
}

export function createRun(sailor: Sailor, stage: Stage, stats: Stats, random = Math.random, ownedEquipment: readonly EquipmentId[] = []): Run {
  const x = stage.width / 2;
  const y = stage.height / 2;
  const run: Run = {
    sailor, stage, stats: { ...stats }, player: { x, y, health: stats.maxHealth, direction: 0, moving: false, hurtTime: 0 },
    phase: 'playing', elapsed: 0, attackTimer: 0, spawnTimer: 2.8, nextTreasureAt: treasureInterval, kills: 0, rewardCoins: 0, xp: 0, level: 1,
    collectedEquipment: [], excludedEquipment: new Set(ownedEquipment), magnetUntil: 0,
    choices: [], enemies: [], pickups: (stage.supplies ?? []).map((item) => ({ ...item, kind: 'field' })),
    shots: [], effects: [], entityId: 0, random,
  };
  addEnemy(run, x + 148, y + 25);
  addEnemy(run, x - 165, y + 83);
  addEnemy(run, x + 25, y - 183);
  return run;
}

export function xpRequired(level: number) {
  return 15 + (level - 1) * 9;
}

export function actualDamage(run: Run) {
  const bonus = run.sailor.id === 'captain' ? Math.min(12, Math.floor(run.kills / 5)) : 0;
  return Math.round(run.stats.damage + bonus);
}

function queueLevelUp(run: Run) {
  const requirement = xpRequired(run.level);
  if (run.xp < requirement) return;
  run.xp -= requirement;
  run.level += 1;
  run.phase = 'level-up';
  const available = [...upgradePool];
  run.choices = Array.from({ length: 3 }, () => {
    const index = Math.floor(run.random() * available.length);
    return available.splice(index, 1)[0];
  });
}

export function pickUpgrade(run: Run, upgradeId: string) {
  if (run.phase !== 'level-up') return false;
  const choice = run.choices.find((upgrade) => upgrade.id === upgradeId);
  if (!choice) return false;

  choice.apply(run);
  run.choices = [];
  run.phase = 'playing';
  queueLevelUp(run);
  finishStage(run);
  return true;
}

export function advanceRun(run: Run, seconds: number, input: Point, aim?: Point, aimDirection?: Point, view?: BattleView, autoAim = false) {
  if (run.phase !== 'playing') return;
  const dt = Math.min(seconds, 0.045, run.stage.duration - run.elapsed);
  run.elapsed += dt;
  movePlayer(run, dt, input);
  spawnWave(run, dt, view);
  spawnTreasure(run, view);

  for (const effect of run.effects) effect.time += dt;
  run.effects = run.effects.filter((effect) => effect.time < effect.duration);
  moveEnemies(run, dt);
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
  dropLoot(run);
  collectLoot(run, dt);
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
  if (run.phase !== 'playing' || run.elapsed < run.stage.duration) return;
  run.phase = 'survived';
  run.rewardCoins += run.stage.clearReward;
}

function confine(point: Point, stage: Stage, margin: number) {
  point.x = clamp(point.x, margin, stage.width - margin);
  point.y = clamp(point.y, margin, stage.height - margin);
}

function movePlayer(run: Run, dt: number, input: Point) {
  const { player } = run;
  const length = Math.hypot(input.x, input.y);
  player.hurtTime = Math.max(0, player.hurtTime - dt);
  player.moving = length > 0;
  if (!player.moving) return;

  player.direction = Math.atan2(input.y, input.x);
  player.x += (input.x / Math.max(length, 1)) * run.stats.speed * dt;
  player.y += (input.y / Math.max(length, 1)) * run.stats.speed * dt;
  confine(player, run.stage, 19);
}

function addEnemy(run: Run, x: number, y: number, kind: EnemyKind = 'wraith') {
  const traits = enemyTraits[kind];
  const health = traits.health + Math.floor(run.elapsed / 12) * 5;
  const speed = traits.speed + run.random() * 14 + run.elapsed * 0.29;
  run.enemies.push({ id: run.entityId++, kind, x, y, health, speed, radius: traits.radius, hitTime: 0 });
}

function spawnWave(run: Run, dt: number, view?: BattleView) {
  run.spawnTimer -= dt;
  if (run.spawnTimer > 0 || run.enemies.length >= maxEnemies) return;
  const wave = enemyWave(run.elapsed);
  run.spawnTimer = wave.interval;
  const count = Math.min(wave.group, maxEnemies - run.enemies.length);
  for (let index = 0; index < count; index += 1) {
    const spawn = enemySpawnPoint(run, view);
    addEnemy(run, spawn.x, spawn.y, wave.kinds[run.entityId % wave.kinds.length]);
  }
}

function enemySpawnPoint(run: Run, view?: BattleView) {
  const { player, stage } = run;
  const fraction = run.random();
  if (view && view.width > 0 && view.height > 0) {
    const margin = 64;
    const distance = 270;
    const x = clamp(view.x + view.width * fraction, 18, stage.width - 18);
    const y = clamp(view.y + view.height * fraction, 18, stage.height - 18);
    const edges = [
      { x: Math.min(view.x - margin, player.x - distance), y },
      { x: Math.max(view.x + view.width + margin, player.x + distance), y },
      { x, y: Math.min(view.y - margin, player.y - distance) },
      { x, y: Math.max(view.y + view.height + margin, player.y + distance) },
    ].filter((point) => point.x >= 18 && point.x <= stage.width - 18 && point.y >= 18 && point.y <= stage.height - 18);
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
  if (run.elapsed < run.nextTreasureAt || run.elapsed >= run.stage.duration) return;
  run.nextTreasureAt += treasureInterval;
  const { player, stage } = run;
  const visible = view && view.width >= 120 && view.height >= 120 ? view : undefined;
  const range = visible ? Math.min(155, Math.min(visible.width, visible.height) * .32) : 140;
  const left = Math.max(18, (visible?.x ?? 0) + 22);
  const right = Math.min(stage.width - 18, visible ? visible.x + visible.width - 22 : stage.width - 18);
  const top = Math.max(18, (visible?.y ?? 0) + 22);
  const bottom = Math.min(stage.height - 18, visible ? visible.y + visible.height - 22 : stage.height - 18);
  const points = [[range, 0], [-range, 0], [0, range], [0, -range]].map(([dx, dy]) => ({
    x: clamp(player.x + dx, left, right), y: clamp(player.y + dy, top, bottom),
  }));
  const room = points.filter((point) => Math.hypot(point.x - player.x, point.y - player.y) >= range * .65);
  const pool = room.length ? room : points;
  const point = pool[Math.floor(run.random() * pool.length)];
  run.pickups.push({ ...point, kind: 'treasure' });
}

function moveEnemies(run: Run, dt: number) {
  const { player, stats } = run;
  for (const enemy of run.enemies) {
    enemy.hitTime = Math.max(0, enemy.hitTime - dt);
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    const border = enemy.radius + 13;
    if (distance > border) {
      const step = Math.min(distance - border, enemy.speed * dt);
      enemy.x += dx / distance * step;
      enemy.y += dy / distance * step;
    } else if (player.hurtTime === 0) {
      const damage = 11 + enemyTraits[enemy.kind].damage + Math.floor(run.elapsed / 25) * 2;
      player.health = Math.max(0, player.health - Math.max(1, damage - stats.armor));
      player.hurtTime = 0.66;
      enemy.x -= (dx / (distance || 1)) * 20;
      enemy.y -= (dy / (distance || 1)) * 20;
      addEffect(run, 'hit', player, 35, 0, 0.32);
    }
  }
}

function addEffect(run: Run, kind: Effect['kind'], point: Point, radius: number, angle: number, duration: number) {
  run.effects.push({ kind, x: point.x, y: point.y, radius, angle, duration, time: 0 });
}

function hit(enemy: Enemy, damage: number) {
  enemy.health -= damage;
  enemy.hitTime = 0.13;
}

export const slashHalfAngle = 0.84;

function stepWeapon(run: Run, dt: number) {
  run.attackTimer = Math.max(0, run.attackTimer - dt);
  if (run.attackTimer > 0) return;
  const { player, stats } = run;
  run.attackTimer = stats.cooldown;
  const angle = player.direction;
  const damage = actualDamage(run);
  if (run.sailor.id === 'wanderer') {
    const speed = 530;
    run.shots.push({ x: player.x, y: player.y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed, time: (stats.range + 40) / speed, damage });
    return;
  }

  const kind = run.sailor.id === 'captain' ? 'slash' : run.sailor.id === 'diva' ? 'wave' : 'anchor';
  const offset = kind === 'slash' ? 0 : stats.range * .3;
  const origin = { x: player.x + Math.cos(angle) * offset, y: player.y + Math.sin(angle) * offset };
  for (const enemy of run.enemies) {
    const dx = enemy.x - origin.x;
    const dy = enemy.y - origin.y;
    const distance = Math.hypot(dx, dy);
    if (distance > stats.range) continue;
    if (kind === 'slash' && Math.cos(Math.atan2(dy, dx) - angle) < Math.cos(slashHalfAngle)) continue;
    hit(enemy, damage);
    if (kind === 'anchor' && distance > 0) {
      enemy.x += dx / distance * 37;
      enemy.y += dy / distance * 37;
      confine(enemy, run.stage, 18);
    }
  }
  addEffect(run, kind, origin, stats.range, angle, 0.33);
}

function moveShots(run: Run, dt: number) {
  for (const shot of run.shots) {
    const travelTime = Math.min(dt, shot.time);
    shot.time -= dt;
    shot.x += shot.dx * travelTime;
    shot.y += shot.dy * travelTime;
    const hitEnemy = run.enemies.find((enemy) => enemy.health > 0 && Math.hypot(enemy.x - shot.x, enemy.y - shot.y) <= enemy.radius + 5);
    if (!hitEnemy) continue;
    hit(hitEnemy, shot.damage);
    shot.time = 0;
  }
  run.shots = run.shots.filter((shot) => shot.time > 0);
}

function dropLoot(run: Run) {
  run.enemies = run.enemies.filter((enemy) => {
    if (enemy.health > 0) return true;
    run.kills += 1;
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
      hit(enemy, 42);
      enemy.x += dx / Math.max(1, distance) * 65;
      enemy.y += dy / Math.max(1, distance) * 65;
      confine(enemy, run.stage, 18);
    }
    addEffect(run, id, player, radius, 0, .5);
  }

  run.itemNotice = { text: `${item.name} · ${message}`, until: run.elapsed + 2.7 };
}

function openTreasure(run: Run, chest: Point) {
  run.rewardCoins += 3;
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
  run.itemNotice = { text: `보급 상자 · 금화 +3 · ${fieldItems[item].name}`, until: run.elapsed + 2.7 };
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
      else if (pickup.kind === 'coin') run.rewardCoins += 1;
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
  queueLevelUp(run);
}
