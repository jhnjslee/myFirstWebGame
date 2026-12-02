import type { EnemyKind } from './enemies';
import type { Point } from './stages';
import type { Enemy, Run } from './survival';

export const guardianName = '심해의 문지기';
const turn = Math.PI * 2;

interface Volley {
  delay: number;
  count: number;
  step: number;
  offset: number;
  speed: number;
  damage: number;
}

interface Pattern {
  name: string;
  windup: number;
  recovery: number;
  volleys: readonly Volley[];
  summons?: readonly EnemyKind[];
}

const patterns: Record<1 | 2 | 3, readonly Pattern[]> = {
  1: [
    { name: '조준 산탄', windup: .82, recovery: 1.28, volleys: [
      { delay: 0, count: 7, step: .16, offset: 0, speed: 249, damage: 22 },
    ] },
    { name: '교차 포격', windup: .92, recovery: 1.32, volleys: [
      { delay: 0, count: 5, step: .17, offset: -.26, speed: 235, damage: 22 },
      { delay: .22, count: 5, step: .17, offset: .26, speed: 270, damage: 22 },
    ] },
  ],
  2: [
    { name: '파도 탄막', windup: .85, recovery: 1.24, volleys: [
      { delay: 0, count: 15, step: turn / 18, offset: Math.PI, speed: 205, damage: 24 },
      { delay: .28, count: 16, step: turn / 19, offset: Math.PI + .18, speed: 234, damage: 24 },
    ] },
    { name: '망령 소환', windup: 1, recovery: 1.24, volleys: [], summons: ['runner', 'runner', 'armored'] },
  ],
  3: [
    { name: '심해 연사', windup: .72, recovery: 1.16, volleys: [
      { delay: 0, count: 9, step: .135, offset: -.28, speed: 268, damage: 29 },
      { delay: .19, count: 9, step: .135, offset: 0, speed: 288, damage: 29 },
      { delay: .38, count: 9, step: .135, offset: .28, speed: 308, damage: 29 },
    ] },
    { name: '봉인 붕괴', windup: .82, recovery: 1.24, volleys: [
      { delay: 0, count: 18, step: turn / 22, offset: Math.PI, speed: 220, damage: 27 },
      { delay: .30, count: 19, step: turn / 23, offset: Math.PI + .31, speed: 272, damage: 27 },
    ] },
    { name: '포수 소환', windup: .92, recovery: 1.12, volleys: [], summons: ['gunner', 'runner'] },
  ],
};

type Summon = Point & { kind: EnemyKind };

interface GuardianAttack {
  pattern: Pattern;
  angle: number;
  age: number;
  nextVolley: number;
  summons: Summon[];
}

export interface GuardianFight {
  enemy: Enemy;
  phase: 1 | 2 | 3;
  transition: number;
  recovery: number;
  nextPattern: number;
  attack?: GuardianAttack;
}

export function createGuardianFight(enemy: Enemy): GuardianFight {
  return { enemy, phase: 1, transition: 0, recovery: .56, nextPattern: 0 };
}

export function damageGuardian(fight: GuardianFight, damage: number) {
  const { enemy, phase } = fight;
  if (enemy.health <= 0 || fight.transition > 0) return false;

  const floor = (3 - phase) * enemy.maxHealth / 3;
  enemy.health = Math.max(floor, enemy.health - damage);
  enemy.hitTime = .13;
  if (enemy.health > floor) return false;
  fight.attack = undefined;
  if (phase < 3) {
    fight.phase = phase === 1 ? 2 : 3;
    fight.transition = 1;
    fight.recovery = .28;
    fight.nextPattern = 0;
  }
  return true;
}

export function volleyAngle(aim: number, volley: Volley, shot: number) {
  return aim + volley.offset + (shot - (volley.count - 1) / 2) * volley.step;
}

function beginAttack(run: Run, fight: GuardianFight): GuardianAttack {
  const { player, stage } = run;
  const { enemy, phase } = fight;
  const pool = patterns[phase];
  const pattern = pool[fight.nextPattern];
  fight.nextPattern = (fight.nextPattern + 1) % pool.length;
  const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  const summons: Summon[] = [];
  if (pattern.summons) {
    const points = [{ x: 130, y: 130 }, { x: stage.width - 130, y: 130 },
      { x: 130, y: stage.height - 130 }, { x: stage.width - 130, y: stage.height - 130 }];
    points.sort((a, b) => Math.hypot(b.x - player.x, b.y - player.y) - Math.hypot(a.x - player.x, a.y - player.y));
    const minions = run.enemies.length - 1;
    for (const [index, kind] of pattern.summons.entries()) {
      if (minions + index >= 7) break;
      summons.push({ ...points[index], kind });
    }
  }
  return { pattern, angle, age: 0, nextVolley: 0, summons };
}

export function stepGuardian(run: Run, seconds: number, spawn: (summon: Summon) => void) {
  const fight = run.guardian;
  if (!fight || fight.enemy.health <= 0) return;
  if (fight.transition > 0) {
    fight.transition = Math.max(0, fight.transition - seconds);
    return;
  }

  if (!fight.attack) {
    fight.recovery -= seconds;
    if (fight.recovery <= 0) fight.attack = beginAttack(run, fight);
    return;
  }

  const { enemy, phase, attack } = fight;
  attack.age += seconds;
  const sinceWindup = attack.age - attack.pattern.windup;
  if (sinceWindup < 0) return;
  for (const summon of attack.summons) spawn(summon);
  attack.summons.length = 0;
  const { volleys } = attack.pattern;
  while (attack.nextVolley < volleys.length) {
    const volley = volleys[attack.nextVolley];
    if (sinceWindup < volley.delay) return;
    for (let index = 0; index < volley.count; index++) {
      const angle = volleyAngle(attack.angle, volley, index);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      run.hostileShots.push({
        x: enemy.x + dx * (enemy.radius + 4), y: enemy.y + dy * (enemy.radius + 4),
        dx: dx * volley.speed, dy: dy * volley.speed, time: 4.4, damage: volley.damage, guardianPhase: phase,
      });
    }
    attack.nextVolley++;
  }
  fight.attack = undefined;
  fight.recovery = attack.pattern.recovery;
}
