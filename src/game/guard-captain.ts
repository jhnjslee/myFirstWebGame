import type { EnemyKind } from './enemies';
import type { NavyKind } from './navy-enemies';
import type { Point } from './stages';
import type { Enemy } from './survival';

export const guardCaptainName = '경비대장';
export const guardCaptainPatterns = {
  sweep: { windup: .68, active: .30, recovery: .76, range: 122, damage: 24 },
  dash: { windup: .76, active: .36, recovery: .79, range: 232, damage: 29 },
  slam: { windup: .99, active: .42, recovery: .89, range: 134, damage: 32 },
  rally: { windup: .92, active: .48, recovery: .64, range: 118, damage: 0 },
} as const;
export const guardSweepHalfAngle = .84;
export const guardDashHalfWidth = 30;
const enragedTempo = 1.28;
const rotation = ['sweep', 'dash', 'slam'] as const;

type Pattern = keyof typeof guardCaptainPatterns;
type Reinforcement = Point & { kind: NavyKind };
export interface GuardCaptainAttack {
  kind: Pattern;
  origin: Point;
  angle: number;
  distance: number;
  age: number;
  hit: boolean;
  summons: Reinforcement[];
}

export interface GuardCaptainFight {
  enemy: Enemy;
  recovery: number;
  nextPattern: number;
  enraged: boolean;
  attack?: GuardCaptainAttack;
}

interface GuardCaptainArena {
  blocked: (point: Point, radius: number) => boolean;
  hurt: (damage: number) => void;
  summon: (point: Point, kind: EnemyKind) => void;
}

export function createGuardCaptainFight(enemy: Enemy): GuardCaptainFight {
  return { enemy, recovery: .4, nextPattern: 0, enraged: false };
}

function dashDistance(origin: Point, angle: number, radius: number, blocked: GuardCaptainArena['blocked']) {
  const range = guardCaptainPatterns.dash.range;
  const steps = Math.ceil(range / 8);
  const dx = Math.cos(angle) * range / steps;
  const dy = Math.sin(angle) * range / steps;
  for (let index = 1; index <= steps; index++) {
    if (blocked({ x: origin.x + dx * index, y: origin.y + dy * index }, radius)) return range * (index - 1) / steps;
  }
  return range;
}

function beginAttack(fight: GuardCaptainFight, player: Point, arena: GuardCaptainArena) {
  const { enemy } = fight;
  const origin = { x: enemy.x, y: enemy.y };
  const dx = player.x - origin.x;
  const dy = player.y - origin.y;
  const angle = Math.atan2(dy, dx);
  let kind: Pattern = !fight.enraged && enemy.health <= enemy.maxHealth / 2 ? 'rally' : rotation[fight.nextPattern];
  if (kind !== 'rally' && Math.hypot(dx, dy) > guardCaptainPatterns[kind].range) return;
  let distance: number = guardCaptainPatterns[kind].range;
  if (kind === 'dash') {
    distance = dashDistance(origin, angle, enemy.radius, arena.blocked);
    if (distance < 48) {
      kind = 'sweep';
      distance = guardCaptainPatterns.sweep.range;
      if (Math.hypot(dx, dy) > distance) return;
    }
  }
  const summons: Reinforcement[] = [];
  if (kind === 'rally') {
    for (let index = 0; index < 8 && summons.length < 4; index++) {
      const heading = angle + (index + .5) * Math.PI / 4;
      const x = origin.x + Math.cos(heading) * distance;
      const y = origin.y + Math.sin(heading) * distance;
      if (Math.hypot(player.x - x, player.y - y) < 44 || arena.blocked({ x, y }, 18)) continue;
      summons.push({ x, y, kind: summons.length % 2 ? 'conscript' : 'recruit' });
    }
  } else {
    fight.nextPattern = (fight.nextPattern + 1) % rotation.length;
  }
  enemy.knockback = undefined;
  fight.attack = { kind, origin, angle, distance, age: 0, hit: false, summons };
}

export function stepGuardCaptain(fight: GuardCaptainFight, player: Point, dt: number, arena: GuardCaptainArena) {
  const { enemy, attack } = fight;
  if (enemy.health <= 0) return;
  const step = dt * (fight.enraged ? enragedTempo : 1);
  if (!attack) {
    fight.recovery = Math.max(0, fight.recovery - step);
    if (fight.recovery === 0) beginAttack(fight, player, arena);
    return;
  }

  const pattern = guardCaptainPatterns[attack.kind];
  const previousAge = attack.age;
  attack.age += step;
  if (attack.age < pattern.windup) return;
  const { origin, angle, distance } = attack;
  const x = player.x - origin.x;
  const y = player.y - origin.y;

  if (attack.kind === 'dash') {
    const progress = (age: number) => Math.min(1, Math.max(0, (age - pattern.windup) / pattern.active));
    const previous = distance * progress(previousAge);
    const next = distance * progress(attack.age);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    enemy.x = origin.x + dx * next;
    enemy.y = origin.y + dy * next;
    const along = x * dx + y * dy;
    if (!attack.hit && along >= previous && along <= next && Math.abs(y * dx - x * dy) <= guardDashHalfWidth) {
      attack.hit = true;
      arena.hurt(pattern.damage);
    }
  } else if (previousAge < pattern.windup) {
    if (attack.kind === 'rally') {
      for (const point of attack.summons) arena.summon(point, point.kind);
      fight.enraged = true;
    } else {
      const playerDistance = Math.hypot(x, y);
      const forward = x * Math.cos(angle) + y * Math.sin(angle);
      if (playerDistance <= distance && (attack.kind === 'slam' || forward >= playerDistance * Math.cos(guardSweepHalfAngle))) {
        arena.hurt(pattern.damage);
      }
    }
  }
  if (attack.age >= pattern.windup + pattern.active) {
    fight.attack = undefined;
    fight.recovery = pattern.recovery;
  }
}
