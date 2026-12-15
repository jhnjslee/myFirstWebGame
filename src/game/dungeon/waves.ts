import type { EnemyId, EnemyStats } from './chapter';

interface SpawnGroup {
  kind: EnemyId;
  count: number;
  stats?: Partial<Omit<EnemyStats, 'name' | 'art' | 'behavior'>>;
}

type GroupEntry = readonly [EnemyId, number];
type Arrival = readonly [seconds: number, ...groups: GroupEntry[]];
interface Patrol { seconds: number; groups: readonly SpawnGroup[] }

export interface Wave {
  interval: number;
  cap: number;
  patrols: readonly Patrol[];
  pressure?: { health: number; speed: number };
}

const patrol = ([seconds, ...groups]: Arrival): Patrol => ({ seconds, groups: groups.map(([kind, count]) => ({ kind, count })) });
const along = (interval: number, cap: number, ...arrivals: Arrival[]): Wave => ({ interval, cap, patrols: arrivals.map(patrol) });
const wave = (interval: number, cap: number, ...groups: GroupEntry[]) => along(interval, cap, [0, ...groups]);
const pressure = (health: number, speed: number, base: Wave): Wave => ({ ...base, pressure: { health, speed } });

export const encounters: Record<string, readonly Wave[]> = {
  entrance: [
    pressure(1.13, 1.05, along(.62, 8,
      [0, ['recruit', 2], ['conscript', 1]], [4, ['recruit', 2]],
      [8, ['recruit', 2], ['conscript', 1]], [12, ['conscript', 2]],
      [16, ['recruit', 2], ['conscript', 1]], [20, ['recruit', 2]],
      [24, ['recruit', 1], ['shield', 1]], [28, ['conscript', 2], ['recruit', 1]],
      [32, ['navy', 2]], [36, ['recruit', 2], ['rifle', 1]],
      [40, ['navy', 2]], [44, ['recruit', 2], ['rifle', 1]],
      [48, ['conscript', 2], ['rifle', 1]], [52, ['navy', 2], ['shield', 1]],
      [56, ['conscript', 2], ['navy', 1]], [60, ['heavy', 1], ['rifle', 1], ['navy', 1]])),
  ],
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
  execution: [
    pressure(1.37, 1.25, along(.55, 16,
      [0, ['navy', 5]], [5, ['heavy', 2], ['support', 2]], [10, ['rifle', 2], ['navy', 3]],
      [15, ['heavy', 2], ['conscript', 3]], [20, ['elite', 1], ['navy', 2]], [25, ['shield', 2], ['rifle', 2]],
      [30, ['heavy', 2], ['navy', 3]], [35, ['conscript', 3], ['rifle', 2]],
      [40, ['shield', 2], ['navy', 3]], [45, ['rifle', 2], ['support', 2]],
      [50, ['heavy', 2], ['navy', 3]], [55, ['shield', 2], ['conscript', 3]], [60, ['elite', 1], ['navy', 3]])),
  ],
  final: [
    pressure(1.39, 1.35, along(.42, 18,
      [0, ['shield', 3], ['navy', 5]], [5, ['navy', 4], ['rifle', 2]],
      [10, ['navy', 4], ['shield', 3]], [15, ['rifle', 3], ['navy', 4]],
      [21, ['shield', 4], ['support', 3]], [27, ['navy', 4], ['rifle', 3]])),
    { interval: .42, cap: 19, pressure: { health: 1.54, speed: 1.35 }, patrols: [
      patrol([0, ['heavy', 3], ['navy', 5]]),
      patrol([5, ['navy', 4], ['rifle', 2]]),
      patrol([10, ['heavy', 2], ['elite', 1], ['navy', 4]]),
      patrol([15, ['elite', 1], ['navy', 4]]),
      patrol([20, ['navy', 3], ['rifle', 3]]),
      { seconds: 25, groups: [{ kind: 'jailer', count: 1, stats: { hp: 430, attackSeconds: 1.55 } }, { kind: 'heavy', count: 2 }, { kind: 'navy', count: 6 }] },
    ] },
  ],
};

export interface Spawn {
  kind: EnemyId;
  stats?: SpawnGroup['stats'];
  afterSeconds: number;
  patrol: number;
}

export function spawnOrder(wave: Wave, population: number) {
  return wave.patrols.flatMap(({ seconds, groups }, patrol) => {
    const order: SpawnGroup[] = [];
    const boss: SpawnGroup[] = [];
    const remaining = groups.map(({ kind, count }) => kind === 'jailer' ? 1 : Math.max(1, Math.round(count * population)));
    while (remaining.some((count) => count > 0)) {
      groups.forEach((group, index) => {
        if (remaining[index] <= 0) return;
        (group.kind === 'jailer' ? boss : order).push(group);
        remaining[index]--;
      });
    }
    order.splice(Math.floor(order.length * .65), 0, ...boss);
    return order.map(({ kind, stats }, index): Spawn => ({ kind, stats, afterSeconds: seconds + index * wave.interval, patrol }));
  });
}
