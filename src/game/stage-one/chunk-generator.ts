import type { Point } from '../stages';
import { autoTile, groundAt, groundKinds, surfaceAt } from './auto-tile';
import { biomes, groundToneAt, regionAt, terrainNoise, worldHash } from './biomes';
import { authoredProps, bridges, fortArena, stageOneChunk, stageOneChunkTiles, stageOneStart, stageOneTile, type WorldProp } from './layout';
import { propFootprints } from './props';
import { SpatialHash, type Bounds } from './spatial-hash';

export interface PropCollider extends Bounds { prop: WorldProp }
export interface StageOneChunk {
  key: string;
  x: number;
  y: number;
  ground: Uint16Array;
  tones: Uint8Array;
  banks: Map<number, Uint8Array>;
  spawns: Point[];
  props: WorldProp[];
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
  const tones = new Uint8Array(shadeSamples ** 2 * 2);
  const banks = new Map<number, Uint8Array>();
  const spawns: Point[] = [];
  for (let row = 0; row < shadeSamples; row++) for (let col = 0; col < shadeSamples; col++) {
    const px = x + col * stageOneTile;
    const py = y + row * stageOneTile;
    const index = (row * shadeSamples + col) * 2;
    tones[index] = groundToneAt(px, py);
    tones[index + 1] = Math.round(59 + terrainNoise(px, py, 135, seed + 414) * 66);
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
      if (mask !== 255) {
        const bank = new Uint8Array(bankStride ** 2);
        for (let py = 0; py < bankStride; py++) for (let px = 0; px < bankStride; px++) {
          const surface = surfaceAt(left + (px - .5) * bankPitch, top + (py - .5) * bankPitch, seed);
          bank[py * bankStride + px] = groundKinds.indexOf(surface);
        }
        banks.set(index, bank);
      }
      if (kind !== 3 && col % 3 === 1 && row % 3 === 1) {
        const hash = worldHash(tx + col, ty + row, seed + 62);
        spawns.push({ x: left + 8 + (hash & 15), y: top + 8 + ((hash >>> 7) & 15) });
      }
    }
  }

  const props = authoredProps.filter((prop) => prop.x >= x && prop.x < x + stageOneChunk && prop.y >= y && prop.y < y + stageOneChunk);
  for (let row = 1; row < size; row += 3) {
    for (let col = 1; col < size; col += 3) {
      const random = worldHash(tx + col, ty + row, seed + 23);
      const px = x + col * stageOneTile + (random & 31);
      const py = y + row * stageOneTile + ((random >>> 5) & 31);
      const style = biomes[regionAt(px, py)];
      if (((random >>> 24) & 255) / 255 > style.density || tileKind(ground[row * size + col]) !== 0) continue;
      if (Math.hypot(px - fortArena.x, py - fortArena.y) < fortArena.radius - 18) continue;
      if (bridges.some((bridge) => Math.hypot(px - bridge.x, py - bridge.y) < 105)) continue;
      const nearRoad = [sample(col - 1, row), sample(col + 1, row), sample(col, row + 1), sample(col, row - 1)].some((value) => value !== 0);
      const art = nearRoad || Math.hypot(px - stageOneStart.x, py - stageOneStart.y) < 87
        ? ['wild_white', 'wild_yellow', 'wild_purple', 'reeds'][random % 4]
        : style.plants[random % style.plants.length];
      if (authoredProps.some((prop) => Math.hypot(px - prop.x, py - prop.y) < 46)) continue;
      props.push({ id: `${key}:${col},${row}`, x: px, y: py, art, scale: .86 + ((random >>> 11) & 7) * .045 });
    }
  }

  const colliders = new SpatialHash<PropCollider>();
  for (const prop of props) for (const bounds of propFootprints(prop)) colliders.add({ ...bounds, prop }, bounds);
  return { key, x, y, ground, tones, banks, props, spawns, colliders } satisfies StageOneChunk;
}

export function chunkGround(chunk: StageOneChunk, tileX: number, tileY: number) {
  const tx = tileX - chunk.x / stageOneTile;
  const ty = tileY - chunk.y / stageOneTile;
  return groundKinds[tileKind(chunk.ground[ty * stageOneChunkTiles + tx])];
}
