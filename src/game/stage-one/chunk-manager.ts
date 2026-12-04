import type { BattleView, Point } from '../stages';
import { chunkKey, generateChunk, type StageOneChunk } from './chunk-generator';
import { stageOneChunk, stageOneChunks } from './layout';

export function chunkAt({ x, y }: Point) {
  return { x: Math.floor(x / stageOneChunk), y: Math.floor(y / stageOneChunk) };
}

export function chunksIn(view: BattleView, margin = 0) {
  const list: Point[] = [];
  for (let y = Math.max(0, Math.floor((view.y - margin) / stageOneChunk)); y <= Math.min(stageOneChunks - 1, Math.floor((view.y + view.height + margin) / stageOneChunk)); y++) {
    for (let x = Math.max(0, Math.floor((view.x - margin) / stageOneChunk)); x <= Math.min(stageOneChunks - 1, Math.floor((view.x + view.width + margin) / stageOneChunk)); x++) list.push({ x, y });
  }
  return list;
}

export class ChunkManager {
  readonly loaded = new Map<string, StageOneChunk>();
  active = new Set<string>();
  wanted = new Set<string>();
  revision = 0;
  lastBuildMs = 0;
  private center = '';
  private queue: Point[] = [];
  private pending?: ReturnType<typeof setTimeout>;

  constructor(private readonly seed: number) {}

  update(player: Point) {
    const center = chunkAt(player);
    const key = chunkKey(center.x, center.y);
    if (this.center === key) return false;
    this.center = key;
    this.active = new Set();
    this.wanted = new Set();
    const cells: Point[] = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (x < 0 || y < 0 || x >= stageOneChunks || y >= stageOneChunks) continue;
      const id = chunkKey(x, y);
      this.wanted.add(id);
      if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) this.active.add(id);
      if (!this.loaded.has(id)) cells.push({ x, y });
    }
    cells.sort((a, b) => (a.x - center.x) ** 2 + (a.y - center.y) ** 2 - (b.x - center.x) ** 2 - (b.y - center.y) ** 2);
    this.queue = cells;
    for (const id of this.loaded.keys()) if (!this.wanted.has(id)) this.loaded.delete(id);
    this.revision++;
    return true;
  }

  ensure({ x, y }: Point) {
    const key = chunkKey(x, y);
    if (!this.wanted.has(key)) return undefined;
    const current = this.loaded.get(key);
    if (current) return current;
    const started = performance.now();
    const chunk = generateChunk(x, y, this.seed);
    this.lastBuildMs = performance.now() - started;
    this.loaded.set(key, chunk);
    this.revision++;
    return chunk;
  }

  queueFrame() {
    if (this.pending !== undefined || this.queue.length === 0) return;
    this.pending = setTimeout(() => {
      this.pending = undefined;
      let next = this.queue.shift();
      while (next && this.loaded.has(chunkKey(next.x, next.y))) next = this.queue.shift();
      if (next) this.ensure(next);
    }, 0);
  }

  dispose() {
    if (this.pending !== undefined) clearTimeout(this.pending);
    this.pending = undefined;
    this.queue.length = 0;
    this.loaded.clear();
    this.wanted.clear();
    this.active.clear();
    this.center = '';
  }
}
