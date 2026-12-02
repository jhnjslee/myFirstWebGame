import type { Point } from './stages';
import type { Enemy } from './survival';

export const jesterName = '매듭 광대 루프';
export const jesterPatterns = {
  gloves: { windup: .68, travelTime: 1.65, reach: 242, damage: 21, recovery: 1.03 },
  boots: { windup: .78, travelTime: 1.68, reach: 138, damage: 25, recovery: 1.18 },
} as const;

type AttackKind = keyof typeof jesterPatterns;
type Part = Point & { radius: number };

interface JesterAttack {
  kind: AttackKind;
  angle: number;
  age: number;
  parts: Part[];
}

export interface JesterFight {
  enemy: Enemy;
  recovery: number;
  next: AttackKind;
  attack?: JesterAttack;
}

export function createJesterFight(enemy: Enemy): JesterFight {
  return { enemy, recovery: .52, next: 'gloves' };
}

export function gloveAngle(aim: number, index: number) {
  return aim + (index === 0 ? -.27 : .27);
}

export function stepJester(fight: JesterFight, player: Point, dt: number, hurt: (damage: number) => void) {
  const { enemy } = fight;
  if (!fight.attack) {
    fight.recovery -= dt;
    if (fight.recovery > 0) return;
    const kind = fight.next;
    fight.next = kind === 'gloves' ? 'boots' : 'gloves';
    fight.attack = { kind, angle: Math.atan2(player.y - enemy.y, player.x - enemy.x), age: 0, parts: [] };
    return;
  }

  const attack = fight.attack;
  const pattern = jesterPatterns[attack.kind];
  attack.age += dt;
  const progress = (attack.age - pattern.windup) / pattern.travelTime;
  if (progress < 0) return;
  if (progress >= 1) {
    fight.attack = undefined;
    fight.recovery = pattern.recovery;
    return;
  }

  const origin = enemy.radius + 7;
  const distance = origin + Math.sin(progress * Math.PI) * (pattern.reach - origin);
  for (let index = 0; index < 2; index++) {
    const direction = attack.kind === 'gloves'
      ? gloveAngle(attack.angle, index)
      : attack.angle + index * Math.PI + progress * Math.PI * 3;
    const x = enemy.x + Math.cos(direction) * distance;
    const y = enemy.y + Math.sin(direction) * distance;
    const radius = attack.kind === 'gloves' ? 12 : 14;
    attack.parts[index] = { x, y, radius };
    if ((player.x - x) ** 2 + (player.y - y) ** 2 <= (radius + 13) ** 2) hurt(pattern.damage);
  }
}
