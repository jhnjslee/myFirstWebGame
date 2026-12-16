import type { Point } from '../stages';
import { surfaceAt } from './auto-tile';
import { regionAt, terrainNoise, worldHash } from './biomes';
import { bridges, stageOneSize, stageOneStart, type RegionId, type WorldProp } from './layout';
import { propFootprints } from './props';
import { reservedSite } from './structures';
import { stageOneWorldConfig } from './world-config';
import type { Bounds } from './spatial-hash';

interface ClusterRule {
  chance: number;
  radius: number;
  count: number;
  large: readonly string[];
  undergrowth: readonly string[];
}

const clusters = {
  meadow: { chance: .38, radius: 81, count: 4, large: ['oak_small', 'rock_c'], undergrowth: ['wild_white', 'wild_yellow', 'wild_purple'] },
  forest: { chance: .94, radius: 103, count: 12, large: ['oak_large', 'pine_a', 'pine_b', 'oak_small'], undergrowth: ['ivy', 'wild_purple', 'stump', 'rock_c'] },
  ruins: { chance: .60, radius: 85, count: 6, large: ['pine_b', 'rock_b', 'moss_rubble', 'dead_tree'], undergrowth: ['ivy', 'wild_white'] },
  village: { chance: .48, radius: 88, count: 5, large: ['oak_small', 'dead_tree', 'rock_a'], undergrowth: ['wild_yellow', 'ivy', 'stump'] },
  outpost: { chance: .47, radius: 82, count: 4, large: ['pine_a', 'rock_c', 'rock_a'], undergrowth: ['wild_yellow', 'wild_white'] },
  lake: { chance: .80, radius: 90, count: 7, large: ['oak_small', 'rock_a', 'reeds', 'reeds'], undergrowth: ['reeds', 'reeds', 'wild_purple'] },
  hideout: { chance: .66, radius: 97, count: 8, large: ['pine_a', 'oak_large', 'pine_b', 'rock_b'], undergrowth: ['wild_yellow', 'ivy', 'stump'] },
  fort: { chance: .55, radius: 83, count: 5, large: ['pine_b', 'rock_a', 'rock_b'], undergrowth: ['wild_white', 'wild_yellow'] },
} satisfies Record<RegionId, ClusterRule>;

const pitch = 202;
const centerJitter = 63;
const spacing = 166;
const angle = Math.PI * (3 - Math.sqrt(5));
const random01 = (hash: number) => hash / 2 ** 32;

function allowed(prop: WorldProp, seed: number) {
  const { x, y } = prop;
  const feet = propFootprints(prop);
  const solid = feet.length > 0;
  if (x < 28 || y < 28 || x >= stageOneSize - 28 || y >= stageOneSize - 28) return false;
  if (reservedSite(x, y, solid ? 24 : 3) || surfaceAt(x, y, seed) === 'water') return false;
  if (!solid) return true;
  if (Math.hypot(x - stageOneStart.x, y - stageOneStart.y) < stageOneWorldConfig.initialClearing) return false;
  if (bridges.some((bridge) => Math.abs(x - bridge.x) < bridge.width / 2 + 38 && Math.abs(y - bridge.y) < 64)) return false;
  const margin = stageOneWorldConfig.roadClearance;
  return surfaceAt(x, y, seed) === 'grass' && feet.every((foot) =>
    [foot.left - margin, (foot.left + foot.right) / 2, foot.right + margin].every((px) =>
      [foot.top - margin, foot.bottom + margin].every((py) => surfaceAt(px, py, seed) === 'grass')));
}

export interface ClusterCenter extends Point { id: string; radius: number }

export function generateClusters(bounds: Bounds, seed: number) {
  const props: WorldProp[] = [];
  const centers: ClusterCenter[] = [];
  type Candidate = Point & { rank: number; rule: ClusterRule };
  const candidates = new Map<string, Candidate | undefined>();
  const candidateAt = (col: number, row: number) => {
    const key = `${col},${row}`;
    if (candidates.has(key)) return candidates.get(key);
    const x = (col + .5) * pitch + (random01(worldHash(col, row, seed + 510)) - .5) * centerJitter * 2;
    const y = (row + .5) * pitch + (random01(worldHash(col, row, seed + 511)) - .5) * centerJitter * 2;
    const rule = clusters[regionAt(x, y, seed)];
    const rank = random01(worldHash(col, row, seed + 512));
    const cover = .48 + .74 * terrainNoise(x, y, 410, seed + 93);
    const candidate = rank <= rule.chance * cover && x >= 0 && y >= 0 && x < stageOneSize && y < stageOneSize
      && !reservedSite(x, y, 23) ? { x, y, rule, rank } : undefined;
    candidates.set(key, candidate);
    return candidate;
  };
  for (let row = Math.floor(bounds.top / pitch) - 1; row <= Math.floor(bounds.bottom / pitch) + 1; row++) {
    for (let col = Math.floor(bounds.left / pitch) - 1; col <= Math.floor(bounds.right / pitch) + 1; col++) {
      const candidate = candidateAt(col, row);
      if (!candidate) continue;
      const { x, y, rule, rank } = candidate;
      const near: Candidate[] = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const other = candidateAt(col + dx, row + dy);
        if (other && other !== candidate) near.push(other);
      }
      if (near.some((other) => other.rank < rank && Math.hypot(other.x - x, other.y - y) < spacing)) continue;
      const id = `cluster/${col},${row}`;
      const group: WorldProp[] = [];
      const rotation = random01(worldHash(col, row, seed + 513)) * Math.PI * 2;
      const spread = rule.radius * (.82 + random01(worldHash(col, row, seed + 514)) * .23);
      for (let index = 0; index < rule.count + 6; index++) {
        const variant = worldHash(col, row, seed + 541 + index * 137);
        const radius = index === 0 ? 0 : spread * (.24 + .74 * Math.sqrt(index / (rule.count + 6)));
        const direction = index * angle + rotation;
        const px = Math.round(x + Math.cos(direction) * radius);
        const py = Math.round(y + Math.sin(direction) * radius * .83);
        const pool = index < rule.count ? rule.large : rule.undergrowth;
        const art = pool[variant % pool.length];
        const scale = .79 + ((variant >>> 7) & 15) * .027;
        const prop = { id: `${id}/${index}`, art, scale, x: px, y: py };
        const gap = propFootprints(prop).length ? 27 : 12;
        if (group.some((point) => Math.hypot(point.x - px, point.y - py) < gap) || !allowed(prop, seed)) continue;
        if (gap === 27 && near.some((other) => Math.hypot(other.x - x, other.y - y) >= spacing
          && Math.hypot(other.x - px, other.y - py) < Math.hypot(x - px, y - py) + 16)) continue;
        group.push(prop);
        if (px >= bounds.left && px < bounds.right && py >= bounds.top && py < bounds.bottom) props.push(prop);
      }
      if (group.length && x >= bounds.left && x < bounds.right && y >= bounds.top && y < bounds.bottom) centers.push({ id, x, y, radius: spread });
    }
  }
  return { props, centers };
}
