import { stageOneRegions, stageOneSeed, type RegionId } from './layout';
import { stageOneWorldConfig } from './world-config';

export const regionIds = Object.keys(stageOneRegions) as RegionId[];
export const biomes = {
  meadow: { tint: '#5b6040', fog: '#b8c8af', recruit: .16, ranged: .07, threat: 1 },
  forest: { tint: '#182e2a', fog: '#a6b5c2', recruit: .12, ranged: .04, threat: 1.12 },
  ruins: { tint: '#596154', fog: '#a6acb8', recruit: .19, ranged: .16, threat: 1.15 },
  village: { tint: '#5d5147', fog: '#c2aea0', recruit: .15, ranged: .12, threat: 1.09 },
  outpost: { tint: '#4a4d39', fog: '#b5b597', recruit: .23, ranged: .28, threat: 1.23 },
  lake: { tint: '#273f38', fog: '#b0c9cb', recruit: .17, ranged: .14, threat: 1.13 },
  hideout: { tint: '#474f30', fog: '#b4bc92', recruit: .10, ranged: .05, threat: 1.04 },
  fort: { tint: '#484956', fog: '#aeb5c4', recruit: .24, ranged: .34, threat: 1.31 },
} satisfies Record<RegionId, { tint: string; fog: string; recruit: number; ranged: number; threat: number }>;

export function worldHash(x: number, y: number, seed: number) {
  let hash = Math.imul(x, 0x165667b1) ^ Math.imul(y, 0x27d4eb2d) ^ seed;
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}

export function terrainNoise(x: number, y: number, period: number, seed: number) {
  const cx = Math.floor(x / period);
  const cy = Math.floor(y / period);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const dx = smooth(x / period - cx);
  const dy = smooth(y / period - cy);
  return mix(
    mix(worldHash(cx, cy, seed), worldHash(cx + 1, cy, seed), dx),
    mix(worldHash(cx, cy + 1, seed), worldHash(cx + 1, cy + 1, seed), dx), dy,
  ) / 2 ** 32;
}

export function regionAt(x: number, y: number, seed: number = stageOneSeed): RegionId {
  const { period, amplitude } = stageOneWorldConfig.regionWarp;
  const px = x + (terrainNoise(x, y, period, seed + 89) - .5) * amplitude;
  const py = y + (terrainNoise(x, y, period, seed + 113) - .5) * amplitude;
  let closest: RegionId = 'meadow';
  let distance = Infinity;
  for (const id of regionIds) {
    const { center, radius } = stageOneRegions[id];
    const score = ((px - center.x) ** 2 + (py - center.y) ** 2) / (radius * radius);
    if (score >= distance) continue;
    closest = id;
    distance = score;
  }
  return distance <= 25 ? closest : 'meadow';
}

export function groundToneAt(x: number, y: number, seed: number) {
  return regionIds.indexOf(regionAt(x, y, seed));
}
