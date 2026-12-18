import type { EnemyId, EnemyStats } from './chapter';

interface SpawnGroup {
  kind: EnemyId;
  count: number;
  stats?: Partial<Omit<EnemyStats, 'name' | 'art' | 'behavior'>>;
}

type GroupEntry = readonly [EnemyId, number];
type Arrival = readonly [seconds: number, ...groups: GroupEntry[]];
interface Patrol { seconds: number; groups: readonly SpawnGroup[] }

interface WaveDensity {
  frequency?: number;
  population?: number;
  packSize?: number;
  maxQuietSeconds?: number;
}

export interface Wave {
  interval: number;
  cap: number;
  patrols: readonly Patrol[];
  density?: WaveDensity;
  pressure?: { health: number; speed: number };
}

const patrol = ([seconds, ...groups]: Arrival): Patrol => ({ seconds, groups: groups.map(([kind, count]) => ({ kind, count })) });
const scripted = (interval: number, cap: number, ...arrivals: Arrival[]): Wave =>
  ({ interval, cap, patrols: arrivals.map(patrol), density: { packSize: 2 } });
const along = (interval: number, cap: number, ...arrivals: Arrival[]): Wave =>
  ({ ...scripted(interval, cap, ...arrivals), density: { packSize: 2, maxQuietSeconds: 2.25 } });
const wave = (interval: number, cap: number, ...groups: GroupEntry[]) =>
  ({ ...scripted(interval, cap, [0, ...groups]), density: { packSize: 2, maxQuietSeconds: 1.4 } });
const pressure = (health: number, speed: number, base: Wave): Wave => ({ ...base, pressure: { health, speed } });

export const encounters: Record<string, readonly Wave[]> = {
  entrance: [
    pressure(1.13, 1.05, scripted(.62, 8,
      [0, ['recruit', 2], ['conscript', 1]], [4, ['recruit', 2]],
      [8, ['recruit', 2], ['conscript', 1]], [12, ['conscript', 2]],
      [16, ['recruit', 2], ['conscript', 1]], [20, ['recruit', 2]],
      [24, ['recruit', 1], ['shield', 1]], [28, ['conscript', 2], ['recruit', 1]],
      [32, ['navy', 2]], [36, ['recruit', 2], ['rifle', 1]],
      [40, ['navy', 2]], [44, ['recruit', 2], ['rifle', 1]],
      [48, ['conscript', 2], ['rifle', 1]], [52, ['navy', 2], ['shield', 1]],
      [56, ['conscript', 2], ['navy', 1]], [60, ['heavy', 1], ['rifle', 1], ['navy', 1]])),
    wave(.50, 7, ['recruit', 4], ['navy', 2]),
    wave(.48, 7, ['navy', 4], ['rifle', 1], ['elite', 1]),
  ],
  courtyard: [
    wave(.46, 8, ['recruit', 4], ['navy', 3]),
    wave(.44, 9, ['navy', 5], ['rifle', 2]),
    along(.43, 9, [0, ['navy', 3], ['shield', 2]], [6, ['recruit', 2], ['rifle', 2]]),
  ],
  gate: [
    wave(.44, 9, ['navy', 5], ['shield', 2]),
    wave(.42, 9, ['rifle', 3], ['navy', 4]),
    along(.43, 10, [0, ['navy', 4], ['rifle', 2]], [6, ['heavy', 2], ['shield', 2]]),
  ],
  square: [
    wave(.46, 9, ['heavy', 2], ['navy', 5]),
    wave(.42, 10, ['rifle', 3], ['shield', 3], ['heavy', 2]),
    scripted(.46, 10, [0, ['navy', 5], ['heavy', 2]], [7, ['chapterMidboss', 1]]),
  ],
  street: [
    wave(.46, 9, ['navy', 4], ['bounty', 3]),
    wave(.44, 9, ['heavy', 3], ['bounty', 3], ['rifle', 2]),
    pressure(1.10, 1.07, along(.42, 10, [0, ['navy', 4], ['bounty', 2]], [7, ['heavy', 2], ['shield', 3]])),
  ],
  harborEntrance: [
    wave(.42, 10, ['heavy', 3], ['navy', 5]),
    pressure(1.12, 1.10, wave(.41, 11, ['rifle', 4], ['shield', 4])),
    pressure(1.12, 1.12, along(.42, 12, [0, ['navy', 5], ['heavy', 3]], [8, ['bounty', 3], ['rifle', 3]])),
  ],
  final: [
    pressure(1.14, 1.12, wave(.44, 11, ['shield', 4], ['navy', 6])),
    pressure(1.16, 1.14, along(.42, 12, [0, ['navy', 5], ['rifle', 3]], [8, ['heavy', 3], ['bounty', 2]])),
    scripted(.42, 12, [0, ['navy', 4], ['heavy', 2]], [8, ['jailer', 1]]),
  ],
};

export interface Spawn {
  kind: EnemyId;
  stats?: SpawnGroup['stats'];
  afterSeconds: number;
  patrol: number;
  pack: number;
}

export const isStageBoss = (kind: EnemyId) => kind === 'jailer' || kind === 'chapterMidboss';

export function spawnOrder(wave: Wave, population: number) {
  const frequency = Math.max(.1, wave.density?.frequency ?? 1);
  const countScale = population * Math.max(0, wave.density?.population ?? 1);
  const packSize = Math.max(1, Math.min(wave.cap, Math.floor(wave.density?.packSize ?? 1)));
  return wave.patrols.flatMap(({ seconds, groups }, patrol) => {
    const order: SpawnGroup[] = [];
    const boss: SpawnGroup[] = [];
    const remaining = groups.map(({ kind, count }) => isStageBoss(kind) || kind === 'elite' ? 1 : countScale === 0 ? 0 : Math.max(1, Math.round(count * countScale)));
    while (remaining.some((count) => count > 0)) {
      groups.forEach((group, index) => {
        if (remaining[index] <= 0) return;
        (isStageBoss(group.kind) ? boss : order).push(group);
        remaining[index]--;
      });
    }
    order.splice(Math.floor(order.length * .65), 0, ...boss);
    return order.map(({ kind, stats }, index): Spawn => {
      const pack = Math.floor(index / packSize);
      return { kind, stats, afterSeconds: seconds + pack * packSize * wave.interval / frequency, patrol, pack };
    });
  });
}
