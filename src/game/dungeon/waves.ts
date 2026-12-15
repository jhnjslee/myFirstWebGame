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
    pressure(1.13, 1.05, along(.48, 9,
      [0, ['recruit', 3], ['conscript', 1]], [7.5, ['recruit', 3], ['conscript', 1]],
      [15, ['conscript', 2], ['recruit', 2]], [22.5, ['recruit', 3], ['shield', 1]],
      [30, ['recruit', 2], ['conscript', 2]], [37.5, ['navy', 2], ['recruit', 2], ['rifle', 1]],
      [45, ['recruit', 3], ['rifle', 2]], [52.5, ['conscript', 2], ['navy', 2], ['shield', 1]],
      [60, ['navy', 2], ['heavy', 1], ['rifle', 1], ['conscript', 1]])),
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
    pressure(1.37, 1.25, along(.49, 16,
      [0, ['navy', 5]], [9, ['heavy', 2], ['support', 3]], [18, ['rifle', 3], ['navy', 4]],
      [27, ['heavy', 3], ['conscript', 4]], [36, ['elite', 1], ['navy', 5]],
      [45, ['shield', 3], ['rifle', 2]], [54, ['heavy', 3], ['navy', 4]], [60, ['elite', 1], ['navy', 3]])),
  ],
  final: [
    pressure(1.39, 1.35, along(.35, 18, [0, ['shield', 5], ['navy', 7]], [11, ['rifle', 3], ['navy', 5]],
      [22, ['shield', 5], ['rifle', 4], ['support', 4]])),
    { interval: .39, cap: 19, pressure: { health: 1.54, speed: 1.35 }, patrols: [
      patrol([0, ['heavy', 3], ['navy', 6]]),
      patrol([12, ['heavy', 3], ['elite', 2], ['navy', 8]]),
      { seconds: 26, groups: [{ kind: 'jailer', count: 1, stats: { hp: 430, attackSeconds: 1.55 } }, { kind: 'heavy', count: 2 }, { kind: 'navy', count: 6 }] },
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
