import type { Point } from '../stages';
import { stageOneWorldConfig } from './world-config';

export const stageOneTile = stageOneWorldConfig.tileSize;
export const stageOneChunkTiles = stageOneWorldConfig.tilesPerChunk;
export const stageOneChunk = stageOneTile * stageOneChunkTiles;
export const stageOneChunks = stageOneWorldConfig.chunksPerSide;
export const stageOneSize = stageOneChunk * stageOneChunks;
export const stageOneSeed = stageOneWorldConfig.seed;
export const stageOneRenderMargin = stageOneWorldConfig.renderMargin;
export const stageOneStart = { x: 16384, y: 28000 };

export function fromStart(x: number, y: number): Point {
  return { x: stageOneStart.x + x, y: stageOneStart.y + y };
}

export const stageOneRegions = {
  meadow: { name: '시작 초원', center: fromStart(0, 0), radius: 420 },
  forest: { name: '안개 숲', center: fromStart(-805, -770), radius: 425 },
  ruins: { name: '고대 유적', center: fromStart(-140, -1070), radius: 345 },
  village: { name: '버려진 마을', center: fromStart(-1110, -110), radius: 375 },
  outpost: { name: '해군 외곽 초소', center: fromStart(785, -770), radius: 350 },
  lake: { name: '안개 호수', center: fromStart(827, 280), radius: 525 },
  hideout: { name: '해적 은신처', center: fromStart(-665, 735), radius: 350 },
  fort: { name: '왕실 해군 요새', center: fromStart(1400, -1500), radius: 425 },
} as const;

export type RegionId = keyof typeof stageOneRegions;
export const fortArena = { ...stageOneRegions.fort.center, radius: 238 };

export const basins = [
  { ...fromStart(291, -220), rx: 134, ry: 115 },
  { ...fromStart(376, -250), rx: 99, ry: 83 },
  { ...fromStart(875, 450), rx: 245, ry: 195 },
  { ...fromStart(754, 475), rx: 184, ry: 132 },
  { ...fromStart(1018, 332), rx: 173, ry: 166 },
];

export const bridges = [
  { id: 'meadow-crossing', ...fromStart(312, 245), width: 171, height: 35 },
];

export const worldCaches = [
  { id: 'ruin-coffer', ...fromStart(-168, -1016), kind: 'treasure' },
  { id: 'village-provisions', ...fromStart(-1035, -44), kind: 'treasure' },
  { id: 'smuggler-cache', ...fromStart(-717, 737), kind: 'treasure' },
] as const;

export interface WorldProp extends Point {
  id: string;
  art: string;
  scale: number;
}
