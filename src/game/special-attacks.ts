import type { Point } from './stages';
import type { Enemy, EnemyHit, Run, Upgrade } from './survival';

export const specialLimit = 8;
export const specialRankLimit = 3;

const attacks = {
  petals: { name: '장미 산탄', glyph: '✿', description: '조준 방향에 여러 갈래의 장미 탄을 뿌립니다.', trait: 'damage', color: 0xf8959f, interval: 2.25, power: .65 },
  tide: { name: '파도 가르기', glyph: '➤', description: '칼날을 일직선으로 멀리 보내 적을 관통합니다.', trait: 'range', color: 0x89e8f2, interval: 2.3, power: 1.1 },
  hook: { name: '돌아오는 닻', glyph: '↶', description: '날아갔다 되돌아오며 양쪽 경로의 적을 벱니다.', trait: 'speed', color: 0xc3ddff, interval: 3, power: .93 },
  compass: { name: '나침반 칼날', glyph: '⟳', description: '선원 주위를 맴도는 칼날로 가까운 적을 벱니다.', trait: 'pickup', color: 0xffd484, interval: 2.8, power: .72 },
  chain: { name: '닻사슬 번개', glyph: 'ϟ', description: '가까운 적을 치고 이웃한 적에게 피해가 이어집니다.', trait: 'haste', color: 0xcab7ff, interval: 2.45, power: .95 },
  ink: { name: '먹물 함정', glyph: '◆', description: '발밑에 함정을 남겨 잠시 뒤 적을 둔화합니다.', trait: 'armor', color: 0x9a82e1, interval: 3.25, power: .95 },
  cannon: { name: '갑판 포격', glyph: '✹', description: '가까운 적의 위치에 표식을 남기고 범위를 포격합니다.', trait: 'damage', color: 0xffb579, interval: 3.45, power: 1.6 },
  lantern: { name: '유령 초롱', glyph: '✦', description: '푸른 불빛을 날려 가까운 적을 추적합니다.', trait: 'experience', color: 0xa3efd2, interval: 2.15, power: 1.22 },
  salt: { name: '소금 파문', glyph: '◎', description: '원형 충격파로 가까운 적을 크게 밀어냅니다.', trait: 'health', color: 0xf2e7b9, interval: 3.2, power: 1.07 },
  oath: { name: '붉은 선서', glyph: '✚', description: '조준 방향을 기준으로 네 방향에 칼날을 펼칩니다.', trait: 'range', color: 0xf37289, interval: 3.1, power: .74 },
} as const;

export type SpecialId = keyof typeof attacks;
export const specialAttacks = attacks;
const attackIds = Object.keys(attacks) as SpecialId[];
const knockback: Record<SpecialId, number> = {
  petals: 6, tide: 14, hook: 16, compass: 5, chain: 4, ink: 3, cannon: 24, lantern: 7, salt: 58, oath: 9,
};

export interface SpecialSlot {
  id: SpecialId;
  rank: number;
  evolved: boolean;
  timer: number;
}

export type SpecialShot = Point & {
  id: SpecialId;
  mode: 'fly' | 'return' | 'orbit' | 'seek';
  angle: number;
  speed: number;
  life: number;
  age: number;
  radius: number;
  damage: number;
  remaining: number;
  hitIds: Set<number>;
  returning?: boolean;
};

export type SpecialZone = Point & {
  id: 'ink' | 'cannon' | 'salt';
  radius: number;
  delay: number;
  age: number;
  damage: number;
  fired: boolean;
};

export interface SpecialArc {
  points: Point[];
  life: number;
}

export function specialChoices(run: Run, treasure: boolean) {
  const acquisitions: Upgrade[] = [];
  const enhancements: Upgrade[] = [];
  const evolutions: Upgrade[] = [];
  for (const id of attackIds) {
    const definition = attacks[id];
    const owned = run.specials.find((item) => item.id === id);
    if (!owned) {
      if (treasure && run.specials.length < specialLimit) acquisitions.push({
        id: `special-${id}`, glyph: definition.glyph, name: `${definition.name} · 신규`, description: definition.description,
        apply: (active) => { if (active.specials.length < specialLimit) active.specials.push({ id, rank: 1, evolved: false, timer: .28 }); },
      });
    } else if (owned.rank < specialRankLimit) {
      enhancements.push({
        id: `special-${id}`, glyph: definition.glyph, name: `${definition.name} · Lv. ${owned.rank + 1}`, description: '피해량과 범위가 늘고 재사용 시간이 줄어듭니다.',
        apply: () => { owned.rank++; },
      });
    } else if (treasure && !owned.evolved && run.passiveUpgrades.has(definition.trait)) {
      evolutions.push({
        id: `evolve-${id}`, glyph: definition.glyph, name: `${definition.name} · 진화`, description: '최종 효과가 열려 공격의 위력과 범위가 크게 늘어납니다.',
        apply: () => { owned.evolved = true; owned.timer = 0; },
      });
    }
  }
  return { acquisitions, enhancements, evolutions };
}

function nearest(enemies: readonly Enemy[], origin: Point, range: number, omitted?: Set<number>) {
  let target: Enemy | undefined;
  let shortest = range * range;
  for (const enemy of enemies) {
    if (enemy.health <= 0 || omitted?.has(enemy.id)) continue;
    const distance = (enemy.x - origin.x) ** 2 + (enemy.y - origin.y) ** 2;
    if (distance >= shortest) continue;
    shortest = distance;
    target = enemy;
  }
  return target;
}

function shoot(run: Run, id: SpecialId, angle: number, damage: number, mode: SpecialShot['mode'], life: number, speed: number, radius: number, hits: number) {
  run.specialShots.push({ id, x: run.player.x, y: run.player.y, mode, angle, speed, life, age: 0, damage, radius, remaining: hits, hitIds: new Set() });
}

function activate(run: Run, slot: SpecialSlot, hit: EnemyHit) {
  const { id, rank, evolved } = slot;
  const base = attacks[id];
  const size = 1 + (rank - 1) * .13 + (evolved ? .35 : 0);
  const damage = run.stats.damage * base.power * (1 + (rank - 1) * .28) * (evolved ? 1.55 : 1);
  const { player } = run;
  const angle = player.direction;
  const boost = evolved ? 1 : 0;

  switch (id) {
    case 'petals': {
      const spread = 1 + boost;
      for (let offset = -spread; offset <= spread; offset++) shoot(run, id, angle + offset * .23, damage, 'fly', .48 * size, 490, 6 * size, 1 + boost);
      break;
    }
    case 'tide':
      shoot(run, id, angle, damage, 'fly', .95 * size, 560, 10 * size, 5 + boost * 4);
      break;
    case 'hook':
      shoot(run, id, angle, damage, 'return', 1.26 * size, 365, 9 * size, Infinity);
      if (evolved) shoot(run, id, angle + .33, damage, 'return', 1.26 * size, 365, 9 * size, Infinity);
      break;
    case 'compass': {
      const count = 2 + boost;
      for (let i = 0; i < count; i++) shoot(run, id, i * Math.PI * 2 / count, damage, 'orbit', 2.05, 66 * size, 9 * size, Infinity);
      break;
    }
    case 'chain': {
      let origin: Point = player;
      const struck = new Set<number>();
      const points = [{ x: player.x, y: player.y }];
      for (let i = 0; i < 3 + boost * 2; i++) {
        const target = nearest(run.enemies, origin, (i === 0 ? 275 : 125) * size, struck);
        if (!target) break;
        struck.add(target.id);
        hit(target, damage * (1 - i * .11), target.x - origin.x, target.y - origin.y, knockback[id]);
        points.push({ x: target.x, y: target.y });
        origin = target;
      }
      if (points.length > 1) run.specialArcs.push({ points, life: .25 });
      break;
    }
    case 'ink':
    case 'cannon':
    case 'salt': {
      const center = id === 'cannon' ? nearest(run.enemies, player, 435) ?? { x: player.x + Math.cos(angle) * 135, y: player.y + Math.sin(angle) * 135 } : player;
      const radius = { ink: 91, cannon: 111, salt: 122 }[id] * size;
      const delay = { ink: .45, cannon: .52, salt: 0 }[id];
      run.specialZones.push({ id, x: center.x, y: center.y, radius, delay, age: 0, damage, fired: false });
      break;
    }
    case 'lantern':
      shoot(run, id, angle, damage, 'seek', 1.35 * size, 290, 9 * size, 1 + boost);
      if (evolved) shoot(run, id, angle - .42, damage, 'seek', 1.35 * size, 290, 9 * size, 2);
      break;
    case 'oath': {
      const count = 4 + boost * 4;
      for (let i = 0; i < count; i++) shoot(run, id, angle + i * Math.PI * 2 / count, damage, 'fly', .56 * size, 460, 7 * size, 2 + boost);
      break;
    }
  }
}

function moveSpecialShot(run: Run, shot: SpecialShot, dt: number) {
  if (shot.mode === 'orbit') {
    shot.angle += 4 * dt;
    shot.x = run.player.x + Math.cos(shot.angle) * shot.speed;
    shot.y = run.player.y + Math.sin(shot.angle) * shot.speed;
    return;
  }
  if (shot.mode === 'return' && shot.age >= shot.life * .46) {
    if (!shot.returning) shot.hitIds.clear();
    shot.returning = true;
    const dx = run.player.x - shot.x;
    const dy = run.player.y - shot.y;
    if (dx * dx + dy * dy < 18 ** 2) shot.remaining = 0;
    shot.angle = Math.atan2(dy, dx);
  } else if (shot.mode === 'seek') {
    const target = nearest(run.enemies, shot, 260, shot.hitIds);
    if (target) {
      const angle = Math.atan2(target.y - shot.y, target.x - shot.x);
      const difference = Math.atan2(Math.sin(angle - shot.angle), Math.cos(angle - shot.angle));
      shot.angle += Math.max(-dt * 8, Math.min(dt * 8, difference));
    }
  }
  shot.x += Math.cos(shot.angle) * shot.speed * dt;
  shot.y += Math.sin(shot.angle) * shot.speed * dt;
}

export function stepSpecials(run: Run, dt: number, hit: EnemyHit) {
  for (const slot of run.specials) {
    slot.timer -= dt;
    if (slot.timer > 0) continue;
    slot.timer = attacks[slot.id].interval * (1 - (slot.rank - 1) * .1) * (slot.evolved ? .82 : 1);
    activate(run, slot, hit);
  }

  run.specialShots = run.specialShots.filter((shot) => {
    shot.age += dt;
    if (shot.age >= shot.life) return false;
    moveSpecialShot(run, shot, dt);
    if (shot.remaining <= 0) return false;
    for (const enemy of run.enemies) {
      if (enemy.health <= 0 || shot.hitIds.has(enemy.id)) continue;
      if ((enemy.x - shot.x) ** 2 + (enemy.y - shot.y) ** 2 > (shot.radius + enemy.radius) ** 2) continue;
      shot.hitIds.add(enemy.id);
      const dx = shot.mode === 'orbit' ? enemy.x - run.player.x : Math.cos(shot.angle);
      const dy = shot.mode === 'orbit' ? enemy.y - run.player.y : Math.sin(shot.angle);
      hit(enemy, shot.damage, dx, dy, knockback[shot.id]);
      if (--shot.remaining <= 0) return false;
    }
    return true;
  });

  run.specialZones = run.specialZones.filter((zone) => {
    zone.age += dt;
    if (zone.age >= zone.delay && !zone.fired) {
      zone.fired = true;
      for (const enemy of run.enemies) {
        if (enemy.health <= 0) continue;
        const dx = enemy.x - zone.x;
        const dy = enemy.y - zone.y;
        const distance = Math.hypot(dx, dy);
        if (distance > zone.radius + enemy.radius) continue;
        hit(enemy, zone.damage, dx, dy, knockback[zone.id]);
        if (zone.id === 'ink') enemy.slowTime = Math.max(enemy.slowTime, 2.2);
      }
    }
    return zone.age < zone.delay + .4;
  });
  for (const arc of run.specialArcs) arc.life -= dt;
  run.specialArcs = run.specialArcs.filter((arc) => arc.life > 0);
}
