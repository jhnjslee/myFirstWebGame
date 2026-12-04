import { stageOneRegions, stageOneSeed, type RegionId } from './layout';

export const regionIds = Object.keys(stageOneRegions) as RegionId[];
export const biomes = {
  meadow: { tint: '#5b6040', fog: '#b8c8af', density: .30, recruit: .70, ranged: .07, threat: 1, plants: ['oak_small', 'oak_large', 'rock_c', 'wild_white', 'wild_yellow'] },
  forest: { tint: '#182e2a', fog: '#a6b5c2', density: .59, recruit: .42, ranged: .04, threat: 1.12, plants: ['pine_a', 'pine_b', 'oak_large', 'stump', 'wild_purple'] },
  ruins: { tint: '#596154', fog: '#a6acb8', density: .44, recruit: .62, ranged: .16, threat: 1.15, plants: ['rock_b', 'moss_rubble', 'rock_c', 'dead_tree', 'ivy'] },
  village: { tint: '#5d5147', fog: '#c2aea0', density: .38, recruit: .50, ranged: .12, threat: 1.09, plants: ['oak_small', 'dead_tree', 'stump', 'rock_a', 'reeds'] },
  outpost: { tint: '#4a4d39', fog: '#b5b597', density: .29, recruit: .82, ranged: .28, threat: 1.23, plants: ['oak_small', 'rock_a', 'rock_c', 'reeds', 'stump'] },
  lake: { tint: '#273f38', fog: '#b0c9cb', density: .42, recruit: .56, ranged: .14, threat: 1.13, plants: ['reeds', 'dead_tree', 'rock_a', 'wild_purple', 'oak_small'] },
  hideout: { tint: '#474f30', fog: '#b4bc92', density: .44, recruit: .36, ranged: .05, threat: 1.04, plants: ['pine_a', 'oak_large', 'rock_b', 'stump', 'wild_yellow'] },
  fort: { tint: '#484956', fog: '#aeb5c4', density: .24, recruit: .91, ranged: .34, threat: 1.31, plants: ['rock_a', 'moss_rubble', 'rock_b', 'dead_tree', 'reeds'] },
} satisfies Record<RegionId, { tint: string; fog: string; density: number; recruit: number; ranged: number; threat: number; plants: readonly string[] }>;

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

export function regionAt(x: number, y: number): RegionId {
  let closest: RegionId = 'meadow';
  let distance = Infinity;
  for (const id of regionIds) {
    const { center, radius } = stageOneRegions[id];
    const score = ((x - center.x) ** 2 + (y - center.y) ** 2) / (radius * radius);
    if (score >= distance) continue;
    closest = id;
    distance = score;
  }
  return distance <= 25 ? closest : 'meadow';
}

export function groundToneAt(x: number, y: number, radius = 290) {
  const offsetX = (terrainNoise(x, y, radius, stageOneSeed + 89) - .5) * radius;
  const offsetY = (terrainNoise(x, y, radius, stageOneSeed + 113) - .5) * radius;
  return regionIds.indexOf(regionAt(x + offsetX, y + offsetY));
}
