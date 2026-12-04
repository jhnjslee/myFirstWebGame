import { enemyTraits, type EnemyKind } from './enemies';
import { clamp, type Point } from './stages';

export type NavyKind = 'conscript' | 'recruit';
type NavyPhase = 'chase' | 'windup' | 'attack' | 'recovery' | 'fallen';

export interface NavyAction {
  kind: NavyKind;
  phase: NavyPhase;
  angle: number;
  age: number;
}

export const navyPatterns = {
  conscript: { reach: 73, windup: .47, attack: .34, recovery: .48, fallen: 1.1 },
  recruit: { reach: 48, windup: .83, attack: .25, recovery: .63, fallen: .82 },
} as const;
export const conscriptChargeSpeed = 250;
export const recruitHalfSweep = .80;
export const navyDefeatSeconds = .39;
const recruitStumbleChance = .22;

export function createNavyAction(kind: EnemyKind): NavyAction | undefined {
  if (kind === 'conscript' || kind === 'recruit') return { kind, phase: 'chase', angle: Math.PI / 2, age: 0 };
}

interface NavyArena {
  move: (dx: number, dy: number) => void;
  hurt: (damage: number) => void;
  random: () => number;
}

function enter(action: NavyAction, phase: NavyPhase, age = 0) {
  action.phase = phase;
  action.age = age;
}

// Returns true while the enemy should use the shared chase and obstacle avoidance.
export function stepNavyEnemy(action: NavyAction, enemy: Point, player: Point, dt: number, arena: NavyArena) {
  const { kind } = action;
  const pattern = navyPatterns[kind];
  if (action.phase === 'chase') {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    action.angle = Math.atan2(dy, dx);
    if (Math.hypot(dx, dy) > pattern.reach) {
      action.age += dt;
      return true;
    }
    enter(action, 'windup');
    return false;
  }

  action.age += dt;
  let attackSeconds = dt;
  if (action.phase === 'windup') {
    if (action.age < pattern.windup) return false;
    attackSeconds = action.age - pattern.windup;
    enter(action, 'attack', attackSeconds);
    if (kind === 'recruit') {
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      const inFront = dx * Math.cos(action.angle) + dy * Math.sin(action.angle);
      if (distance <= pattern.reach && inFront >= distance * Math.cos(recruitHalfSweep)) arena.hurt(enemyTraits[kind].damage);
    }
  }

  if (action.phase === 'attack') {
    if (kind === 'conscript') {
      const x = enemy.x;
      const y = enemy.y;
      const step = Math.min(attackSeconds, Math.max(0, pattern.attack - (action.age - attackSeconds))) * conscriptChargeSpeed;
      arena.move(Math.cos(action.angle) * step, Math.sin(action.angle) * step);
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const traveled = dx * dx + dy * dy;
      const fraction = traveled > 0 ? clamp(((player.x - x) * dx + (player.y - y) * dy) / traveled, 0, 1) : 0;
      const touch = Math.hypot(player.x - x - dx * fraction, player.y - y - dy * fraction) <= enemyTraits[kind].radius + 13;
      if (touch) {
        arena.hurt(enemyTraits[kind].damage);
        enter(action, 'recovery');
      } else if (action.age >= pattern.attack || (step > 0 && traveled < step * step * .25)) {
        enter(action, 'fallen');
      }
    } else if (action.age >= pattern.attack) {
      enter(action, arena.random() < recruitStumbleChance ? 'fallen' : 'recovery');
    }
    return false;
  }
  if ((action.phase === 'fallen' || action.phase === 'recovery') && action.age >= pattern[action.phase]) enter(action, 'chase');
  return false;
}
