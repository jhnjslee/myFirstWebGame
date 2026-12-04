export const enemyTraits = {
  wraith: { health: 19, speed: 57, radius: 13, damage: 0, knockback: 1 },
  runner: { health: 13, speed: 94, radius: 10, damage: -3, knockback: 1 },
  armored: { health: 48, speed: 40, radius: 17, damage: 7, knockback: .5 },
  gunner: { health: 34, speed: 68, radius: 14, damage: -2, knockback: .9 },
  conscript: { health: 10, speed: 57, radius: 11, damage: 5, knockback: 1 },
  recruit: { health: 19, speed: 66, radius: 12, damage: 9, knockback: .9 },
  boss: { health: 235, speed: 79, radius: 29, damage: 10, knockback: .24 },
  jester: { health: 235, speed: 84, radius: 29, damage: 7, knockback: .24 },
  'guard-captain': { health: 345, speed: 93, radius: 30, damage: 0, knockback: .20 },
  guardian: { health: 720, speed: 96, radius: 37, damage: 13, knockback: .14 },
} as const;

export type EnemyKind = keyof typeof enemyTraits;
export const enemyKinds = Object.keys(enemyTraits) as EnemyKind[];
export type MiniBossKind = 'boss' | 'jester';

export function isMiniBoss(kind: EnemyKind): kind is MiniBossKind {
  return kind === 'boss' || kind === 'jester';
}

const waves: readonly { from: number; interval: number; group: number; kinds: readonly EnemyKind[] }[] = [
  { from: 65, interval: .92, group: 3, kinds: ['wraith', 'runner', 'armored', 'gunner'] },
  { from: 45, interval: 1.03, group: 2, kinds: ['wraith', 'runner', 'armored', 'gunner'] },
  { from: 42, interval: 1.03, group: 2, kinds: ['wraith', 'runner', 'armored'] },
  { from: 20, interval: 1.4, group: 2, kinds: ['wraith', 'runner'] },
  { from: 0, interval: 1.12, group: 1, kinds: ['wraith'] },
];

const meadowRanks = ['recruit', 'recruit', 'conscript'] as const;
const meadowWaves = [
  { from: 65, interval: .85, group: 3, kinds: meadowRanks },
  { from: 42, interval: 1.02, group: 2, kinds: meadowRanks },
  { from: 20, interval: 1.27, group: 2, kinds: meadowRanks },
  { from: 0, interval: 1.12, group: 1, kinds: meadowRanks },
];

export function enemyWave(elapsed: number, meadow = false) {
  return (meadow ? meadowWaves : waves).find((wave) => elapsed >= wave.from)!;
}
