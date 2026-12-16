import { vfxPartyScreenX } from './dungeon-vfx-settings';
import type { ExpeditionRun, FieldPoint } from './game/dungeon/expedition-state';

const farFloor = .505;
const nearFloor = .865;
export const backdropAnchorY = .61;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export interface DungeonProjection {
  left: number;
  top: number;
  width: number;
  height: number;
  spriteWidth: number;
}

export function dungeonProjection(width: number, height: number, artWidth: number, artHeight: number,
  floor?: { far: number; near: number }): DungeonProjection {
  const backdropHeight = Math.max(height, width * artHeight / artWidth);
  const backdropTop = (height - backdropHeight) * backdropAnchorY;
  const far = clamp(backdropTop + (floor?.far ?? farFloor) * backdropHeight, height * .4, height * (floor ? .80 : .57));
  const near = clamp(backdropTop + (floor?.near ?? nearFloor) * backdropHeight, far + height * (floor ? .085 : .20), height * (floor ? .94 : .81));
  const floorHeight = (near - far) / (nearFloor - farFloor);
  const inset = Math.min(24, width * .025);
  return {
    left: inset,
    top: far - farFloor * floorHeight,
    width: width - inset * 2,
    height: floorHeight,
    spriteWidth: Math.min(width, height * 16 / 9),
  };
}

export function zoomDungeonProjection(projection: DungeonProjection, scale: number): DungeonProjection {
  return {
    left: projection.left + projection.width * vfxPartyScreenX * (1 - scale),
    top: projection.top + projection.height * nearFloor * (1 - scale),
    width: projection.width * scale,
    height: projection.height * scale,
    spriteWidth: projection.spriteWidth * scale,
  };
}

export function followDungeonParty(points: readonly FieldPoint[], camera: number, projection: DungeonProjection, viewportWidth: number) {
  if (!points.length) return camera;
  const center = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const worldXAt = (screenRatio: number) => (viewportWidth * screenRatio - projection.left) / projection.width;
  return clamp(camera, center - worldXAt(.35), center - worldXAt(.30));
}

export function projectDungeonPoint(point: FieldPoint, projection: DungeonProjection): FieldPoint {
  return { x: projection.left + point.x * projection.width, y: projection.top + point.y * projection.height };
}

export function dungeonPointStyle({ x, y }: FieldPoint) {
  return `--x:calc(var(--world-left) + ${x} * var(--world-width));--y:calc(var(--world-top) + ${y} * var(--world-height))`;
}

export function setDungeonProjection(arena: HTMLElement, projection: DungeonProjection) {
  for (const [key, value] of Object.entries({
    'world-left': projection.left, 'world-top': projection.top, 'world-width': projection.width,
    'world-height': projection.height, 'sprite-width': projection.spriteWidth,
  })) arena.style.setProperty(`--${key}`, `${value}px`);
  arena.style.setProperty('--map-zoom-origin', `${projection.top + projection.height * nearFloor}px`);
  arena.style.setProperty('--backdrop-anchor-y', `${backdropAnchorY * 100}%`);
}

// Spread only the preparation preview, retaining the simulated left-to-right order.
export function stagingX(run: ExpeditionRun, unit: ExpeditionRun['party'][number]) {
  if (run.phase !== 'launch' && run.phase !== 'prepare') return unit.x;
  const start = Math.min(...run.party.map(other => other.x));
  const rank = run.party.filter(other => other.x < unit.x || other.x === unit.x && other.slot < unit.slot).length;
  return start + rank * .085;
}
