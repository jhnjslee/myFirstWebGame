import type { BattleView, Biome, Point } from './stages';
import { WorldManager } from './stage-one/world-manager';

export const chunkSize = 432;
export type Obstacle = Point & ({ kind: 'lake' | 'tree' | 'rock'; radius: number } | { kind: 'wall'; width: number; height: number });
export interface MeadowChunk {
  x: number;
  y: number;
  obstacles: Obstacle[];
  flowers: Point[];
}

export interface MeadowWorld {
  seed: number;
  start: Point;
  biome: Biome;
  chunks: Map<string, MeadowChunk>;
  revision: number;
  bounds?: { left: number; right: number; top: number; bottom: number };
  stageOne?: WorldManager;
}

const layouts = {
  meadow: { water: .31, wall: .36, empty: .30, tree: .64, waterSize: 52 },
  shore: { water: .52, wall: .10, empty: .49, tree: .04, waterSize: 60 },
  woods: { water: .08, wall: .10, empty: .08, tree: .93, waterSize: 48 },
  fen: { water: .75, wall: .00, empty: .35, tree: .55, waterSize: 66 },
  ruins: { water: .04, wall: .78, empty: .18, tree: .21, waterSize: 50 },
} satisfies Record<Biome, { water: number; wall: number; empty: number; tree: number; waterSize: number }>;

export function createMeadow(seed: number, start: Point, biome: Biome = 'meadow', stageOneWorldSeed?: number): MeadowWorld {
  const stageOne = biome === 'meadow' ? new WorldManager(stageOneWorldSeed) : undefined;
  return { seed, start, biome, chunks: new Map(), revision: 0, stageOne };
}

function chunkKey(x: number, y: number) {
  return `${x}:${y}`;
}

function buildChunk(world: MeadowWorld, cx: number, cy: number): MeadowChunk {
  let state = (world.seed ^ Math.imul(cx, 1597334677) ^ Math.imul(cy, 3812015801)) | 0;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = (value + Math.imul(value ^ value >>> 7, 61 | value)) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
  const x = cx * chunkSize;
  const y = cy * chunkSize;
  const obstacles: Obstacle[] = [];
  const place = (obstacle: Obstacle) => {
    const extent = obstacle.kind === 'wall' ? Math.hypot(obstacle.width, obstacle.height) / 2 : obstacle.radius;
    if (Math.hypot(obstacle.x - world.start.x, obstacle.y - world.start.y) <= 290 + extent) return;
    obstacles.push(obstacle);
  };

  const layout = layouts[world.biome];
  const feature = random();
  const center = { x: x + 166 + random() * 100, y: y + 155 + random() * 122 };
  if (feature < layout.water) place({ ...center, kind: 'lake', radius: layout.waterSize + random() * 38 });
  else if (feature < layout.water + layout.wall) {
    const vertical = random() < .5;
    const length = 96 + random() * 70;
    place({ ...center, kind: 'wall', width: vertical ? 34 : length, height: vertical ? length : 34 });
  }
  const offsets = [[91, 92], [337, 93], [96, 337], [337, 335]];
  for (const [dx, dy] of offsets) {
    if (random() < layout.empty) continue;
    const kind = random() < layout.tree ? 'tree' : 'rock';
    place({ x: x + dx + random() * 30 - 15, y: y + dy + random() * 30 - 15, kind, radius: kind === 'tree' ? 21 : 16 });
  }
  const flowers = Array.from({ length: 15 }, () => ({ x: x + random() * chunkSize, y: y + random() * chunkSize }));
  return { x, y, obstacles, flowers };
}

export function syncMeadow(world: MeadowWorld, view: BattleView) {
  const left = Math.floor(view.x / chunkSize) - 1;
  const right = Math.floor((view.x + view.width) / chunkSize) + 1;
  const top = Math.floor(view.y / chunkSize) - 1;
  const bottom = Math.floor((view.y + view.height) / chunkSize) + 1;
  const old = world.bounds;
  if (old?.left === left && old.right === right && old.top === top && old.bottom === bottom) return false;

  const keep = new Set<string>();
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const key = chunkKey(x, y);
      keep.add(key);
      if (!world.chunks.has(key)) world.chunks.set(key, buildChunk(world, x, y));
    }
  }
  for (const key of world.chunks.keys()) {
    if (!keep.has(key)) world.chunks.delete(key);
  }
  world.bounds = { left, right, top, bottom };
  world.revision++;
  return true;
}

export function inMeadow(world: MeadowWorld, point: Point) {
  if (world.stageOne) return world.stageOne.active(point);
  const bounds = world.bounds;
  if (!bounds) return true;
  const x = Math.floor(point.x / chunkSize);
  const y = Math.floor(point.y / chunkSize);
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

export function blocked(world: MeadowWorld | undefined, x: number, y: number, radius: number) {
  if (!world) return false;
  if (world.stageOne) return world.stageOne.collision.blocked(x, y, radius);
  const minX = Math.floor((x - radius) / chunkSize);
  const maxX = Math.floor((x + radius) / chunkSize);
  const minY = Math.floor((y - radius) / chunkSize);
  const maxY = Math.floor((y + radius) / chunkSize);
  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      const chunk = world.chunks.get(chunkKey(cx, cy));
      if (!chunk) continue;
      for (const obstacle of chunk.obstacles) {
        const dx = Math.abs(x - obstacle.x);
        const dy = Math.abs(y - obstacle.y);
        if (obstacle.kind === 'wall') {
          const ex = Math.max(0, dx - obstacle.width / 2);
          const ey = Math.max(0, dy - obstacle.height / 2);
          if (ex * ex + ey * ey <= radius * radius) return true;
        } else if (dx * dx + dy * dy <= (obstacle.radius + radius) ** 2) return true;
      }
    }
  }
  return false;
}

export function moveOnMeadow(world: MeadowWorld | undefined, point: Point, dx: number, dy: number, radius: number) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 12));
  for (let step = 0; step < steps; step++) {
    const x = point.x + dx / steps;
    const y = point.y + dy / steps;
    if (!blocked(world, x, point.y, radius)) point.x = x;
    if (!blocked(world, point.x, y, radius)) point.y = y;
  }
}

export function openGround(world: MeadowWorld | undefined, point: Point, radius: number) {
  if (!blocked(world, point.x, point.y, radius)) return point;
  for (const distance of [48, 96, 154]) {
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4;
      const x = point.x + Math.cos(angle) * distance;
      const y = point.y + Math.sin(angle) * distance;
      if (!blocked(world, x, y, radius)) return { x, y };
    }
  }
  return undefined;
}
