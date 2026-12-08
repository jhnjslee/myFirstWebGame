import type { EnemyId, EnemyStats } from './chapter';

interface SpawnGroup {
  kind: EnemyId;
  count: number;
  stats?: Partial<Omit<EnemyStats, 'name' | 'art' | 'behavior'>>;
}

export interface Wave {
  interval: number;
  cap: number;
  groups: readonly SpawnGroup[];
  direction?: 'right' | 'left';
  pressure?: { health: number; speed: number };
}

const wave = (interval: number, cap: number, ...groups: [EnemyId, number][]): Wave => ({
  interval, cap, groups: groups.map(([kind, count]) => ({ kind, count })),
});

const pressure = (health: number, speed: number, base: Wave): Wave => ({ ...base, pressure: { health, speed } });

export const encounters: Record<string, readonly Wave[]> = {
  entrance: [wave(.44, 7, ['recruit', 7])],
  corridor: [
    wave(.33, 9, ['recruit', 10]),
    wave(.29, 12, ['recruit', 15]),
    wave(.27, 14, ['navy', 20]),
    pressure(1.11, 1.08, wave(.26, 15, ['navy', 17], ['shield', 8])),
    pressure(1.18, 1.15, wave(.24, 16, ['navy', 15], ['shield', 9], ['rifle', 6])),
    pressure(1.29, 1.24, wave(.22, 18, ['recruit', 11], ['conscript', 12], ['navy', 8], ['support', 4])),
    pressure(1.34, 1.30, wave(.22, 20, ['navy', 18], ['shield', 10], ['heavy', 8], ['rifle', 4])),
    pressure(1.42, 1.33, wave(.20, 21, ['recruit', 13], ['heavy', 7], ['conscript', 11], ['elite', 2], ['support', 5])),
    pressure(1.49, 1.38, wave(.18, 23, ['navy', 17], ['conscript', 12], ['rifle', 7], ['heavy', 8], ['support', 4])),
    pressure(1.53, 1.39, wave(.24, 20, ['navy', 12], ['shield', 8], ['rifle', 6], ['heavy', 5], ['jailer', 1])),
  ],
  ambush: [wave(.23, 14, ['navy', 8], ['conscript', 8], ['rifle', 3])],
  execution: [pressure(1.32, 1.32, wave(.21, 18, ['heavy', 7], ['navy', 12], ['elite', 2], ['support', 4]))],
  final: [
    pressure(1.39, 1.35, wave(.2, 20, ['shield', 10], ['navy', 12], ['rifle', 7], ['support', 4])),
    { interval: .23, cap: 21, pressure: { health: 1.48, speed: 1.4 }, groups: [{ kind: 'jailer', count: 1, stats: { hp: 430, attackSeconds: 1.55 } }, { kind: 'heavy', count: 8 }, { kind: 'elite', count: 2 }, { kind: 'navy', count: 18 }] },
  ],
};

export interface Spawn {
  kind: EnemyId;
  stats?: SpawnGroup['stats'];
}

export function spawnOrder(wave: Wave) {
  const order: Spawn[] = [];
  const boss: Spawn[] = [];
  const remaining = wave.groups.map((group) => group.count);
  while (remaining.some((count) => count > 0)) {
    wave.groups.forEach(({ kind, stats }, index) => {
      if (remaining[index] <= 0) return;
      (kind === 'jailer' ? boss : order).push({ kind, stats });
      remaining[index]--;
    });
  }
  order.splice(Math.floor(order.length * .65), 0, ...boss);
  return order;
}
