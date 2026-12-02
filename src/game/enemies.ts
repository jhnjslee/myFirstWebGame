export const enemyTraits = {
  wraith: { health: 19, speed: 57, radius: 13, damage: 0 },
  runner: { health: 13, speed: 94, radius: 10, damage: -3 },
  armored: { health: 48, speed: 40, radius: 17, damage: 7 },
  gunner: { health: 34, speed: 68, radius: 14, damage: -2 },
  boss: { health: 235, speed: 79, radius: 29, damage: 10 },
  jester: { health: 235, speed: 84, radius: 29, damage: 7 },
  guardian: { health: 720, speed: 96, radius: 37, damage: 13 },
} as const;

export type EnemyKind = keyof typeof enemyTraits;
export const enemyKinds = Object.keys(enemyTraits) as EnemyKind[];

const waves: readonly { from: number; interval: number; group: number; kinds: readonly EnemyKind[] }[] = [
  { from: 65, interval: .92, group: 3, kinds: ['wraith', 'runner', 'armored', 'gunner'] },
  { from: 45, interval: 1.03, group: 2, kinds: ['wraith', 'runner', 'armored', 'gunner'] },
  { from: 42, interval: 1.03, group: 2, kinds: ['wraith', 'runner', 'armored'] },
  { from: 20, interval: 1.4, group: 2, kinds: ['wraith', 'runner'] },
  { from: 0, interval: 1.12, group: 1, kinds: ['wraith'] },
];

export function enemyWave(elapsed: number) {
  return waves.find((wave) => elapsed >= wave.from)!;
}
