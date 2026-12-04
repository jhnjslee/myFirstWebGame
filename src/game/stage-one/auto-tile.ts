import { basins, fortArena, routes, stageOneSize, stageOneTile } from './layout';
import { terrainNoise } from './biomes';

export const groundKinds = ['grass', 'dirt', 'stone', 'water'] as const;
export type GroundKind = typeof groundKinds[number];
export const edges = { north: 1, east: 2, south: 4, west: 8, ne: 16, se: 32, sw: 64, nw: 128 };

function sectorDistance(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
}

export function surfaceAt(x: number, y: number, seed: number): GroundKind {
  if (x < 0 || y < 0 || x >= stageOneSize || y >= stageOneSize) return 'grass';
  const ripple = (terrainNoise(x, y, 78, seed + 18) - .5) * 34;
  for (const { x: cx, y: cy, rx, ry } of basins) {
    if (Math.abs(x - cx) > rx + 20 || Math.abs(y - cy) > ry + 20) continue;
    if (((x - cx) / (rx + ripple)) ** 2 + ((y - cy) / (ry + ripple)) ** 2 < 1) return 'water';
  }
  let ground: GroundKind = (x - fortArena.x) ** 2 + (y - fortArena.y) ** 2 < (151 + ripple) ** 2 ? 'stone' : 'grass';
  for (const route of routes) {
    if (x < route.left || x > route.right || y < route.top || y > route.bottom) continue;
    const width = Math.max(19, route.radius + ripple * .65);
    if (!route.segments.some(({ ax, ay, bx, by }) => sectorDistance(x, y, ax, ay, bx, by) < width * width)) continue;
    if (route.kind === 'water') return 'water';
    if (ground !== 'stone') ground = route.kind;
  }
  return ground;
}

export function groundAt(tileX: number, tileY: number, seed: number) {
  return groundKinds.indexOf(surfaceAt((tileX + .5) * stageOneTile, (tileY + .5) * stageOneTile, seed));
}

export function autoTile(sample: (x: number, y: number) => number, x: number, y: number, kind: number) {
  const n = sample(x, y - 1) === kind;
  const e = sample(x + 1, y) === kind;
  const s = sample(x, y + 1) === kind;
  const w = sample(x - 1, y) === kind;
  return (n ? edges.north : 0) | (e ? edges.east : 0) | (s ? edges.south : 0) | (w ? edges.west : 0)
    | (n && e && sample(x + 1, y - 1) === kind ? edges.ne : 0)
    | (s && e && sample(x + 1, y + 1) === kind ? edges.se : 0)
    | (s && w && sample(x - 1, y + 1) === kind ? edges.sw : 0)
    | (n && w && sample(x - 1, y - 1) === kind ? edges.nw : 0);
}
