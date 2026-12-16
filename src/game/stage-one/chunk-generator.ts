import type { Point } from '../stages';
import { autoTile, groundAccentAt, groundAt, groundKinds, surfaceAt } from './auto-tile';
import { groundToneAt, terrainNoise, worldHash } from './biomes';
import { stageOneChunk, stageOneChunkTiles, stageOneStart, stageOneTile, type WorldProp } from './layout';
import { generateClusters, type ClusterCenter } from './object-clusters';
import { propFootprints } from './props';
import { SpatialHash, type Bounds } from './spatial-hash';
import { authoredInChunk, reservedSite } from './structures';
import { stageOneWorldConfig } from './world-config';

export interface PropCollider extends Bounds { prop: WorldProp }
export interface StageOneChunk {
  key: string;
  x: number;
  y: number;
  ground: Uint16Array;
  accents: Uint8Array;
  tones: Uint8Array;
  banks: Map<number, Uint8Array>;
  spawns: Point[];
  props: WorldProp[];
  clusters: ClusterCenter[];
  colliders: SpatialHash<PropCollider>;
}

export const chunkKey = (cx: number, cy: number) => `${cx},${cy}`;
export const tileKind = (cell: number) => cell & 3;
export const tileMask = (cell: number) => (cell >>> 2) & 255;
export const tileVariant = (cell: number) => cell >>> 10;
export const bankPitch = 4;
export const bankSide = stageOneTile / bankPitch;
export const bankStride = bankSide + 2;
export const shadeSamples = stageOneChunkTiles + 1;

export function generateChunk(cx: number, cy: number, seed: number) {
  const size = stageOneChunkTiles;
  const side = size + 2;
  const tx = cx * size;
  const ty = cy * size;
  const x = cx * stageOneChunk;
  const y = cy * stageOneChunk;
  const key = chunkKey(cx, cy);
  const halo = new Uint8Array(side * side);
  for (let row = -1; row <= size; row++) {
    for (let col = -1; col <= size; col++) halo[(row + 1) * side + col + 1] = groundAt(tx + col, ty + row, seed);
  }
  const sample = (col: number, row: number) => halo[(row + 1) * side + col + 1];
  const ground = new Uint16Array(size * size);
  const accents = new Uint8Array(ground.length);
  const tones = new Uint8Array(shadeSamples ** 2 * 2);
  const banks = new Map<number, Uint8Array>();
  const spawns: Point[] = [];
  for (let row = 0; row < shadeSamples; row++) for (let col = 0; col < shadeSamples; col++) {
    const px = x + col * stageOneTile;
    const py = y + row * stageOneTile;
    const index = (row * shadeSamples + col) * 2;
    tones[index] = groundToneAt(px, py, seed);
    tones[index + 1] = Math.round(40 + terrainNoise(px, py, 210, seed + 414) * 73);
  }
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const kind = sample(col, row);
      const variant = worldHash(tx + col, ty + row, seed) & 7;
      const index = row * size + col;
      const mask = autoTile(sample, col, row, kind);
      ground[index] = kind | (mask << 2) | (variant << 10);
      const left = x + col * stageOneTile;
      const top = y + row * stageOneTile;
      accents[index] = groundAccentAt(left + stageOneTile / 2, top + stageOneTile / 2, seed, kind);
      if (mask !== 255) {
        const bank = new Uint8Array(bankStride ** 2);
        for (let py = 0; py < bankStride; py++) for (let px = 0; px < bankStride; px++) {
          const surface = surfaceAt(left + (px - .5) * bankPitch, top + (py - .5) * bankPitch, seed);
          bank[py * bankStride + px] = groundKinds.indexOf(surface);
        }
        banks.set(index, bank);
      }
    }
  }

  const generated = generateClusters({ left: x, top: y, right: x + stageOneChunk, bottom: y + stageOneChunk }, seed);
  const props = [...authoredInChunk(key), ...generated.props];
  const colliders = new SpatialHash<PropCollider>();
  for (const prop of props) for (const bounds of propFootprints(prop)) colliders.add({ ...bounds, prop }, bounds);
  const clearance = stageOneWorldConfig.spawnClearance;
  for (let row = (4 - ty % 3) % 3; row < size; row += 3) {
    for (let col = (4 - tx % 3) % 3; col < size; col += 3) {
      if (sample(col, row) === 3) continue;
      const hash = worldHash(tx + col, ty + row, seed + 62);
      const px = x + col * stageOneTile + 8 + (hash & 15);
      const py = y + row * stageOneTile + 8 + ((hash >>> 7) & 15);
      if (Math.hypot(px - stageOneStart.x, py - stageOneStart.y) < stageOneWorldConfig.initialClearing
        || reservedSite(px, py, clearance) || surfaceAt(px, py, seed) === 'water') continue;
      const area = { left: px - clearance, top: py - clearance, right: px + clearance, bottom: py + clearance };
      if (colliders.some(area, (hit) => hit.left <= area.right && hit.right >= area.left && hit.top <= area.bottom && hit.bottom >= area.top)) continue;
      spawns.push({ x: px, y: py });
    }
  }
  return { key, x, y, ground, accents, tones, banks, props, spawns, clusters: generated.centers, colliders } satisfies StageOneChunk;
}

export function chunkGround(chunk: StageOneChunk, tileX: number, tileY: number) {
  const tx = tileX - chunk.x / stageOneTile;
  const ty = tileY - chunk.y / stageOneTile;
  return groundKinds[tileKind(chunk.ground[ty * stageOneChunkTiles + tx])];
}
