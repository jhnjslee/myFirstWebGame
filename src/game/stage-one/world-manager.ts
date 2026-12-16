import type { BattleView, Point } from '../stages';
import { regionAt } from './biomes';
import { chunkKey } from './chunk-generator';
import { chunkAt, ChunkManager, chunksIn } from './chunk-manager';
import { CollisionSystem } from './collision';
import { fortArena, stageOneRenderMargin, stageOneSeed, type RegionId } from './layout';
import { WorldState } from './world-state';

function keyAt(point: Point) {
  const chunk = chunkAt(point);
  return chunkKey(chunk.x, chunk.y);
}

export class WorldManager {
  readonly state: WorldState;
  readonly chunks: ChunkManager;
  readonly collision: CollisionSystem;
  region: RegionId = 'meadow';
  discoveredAt = 0;

  constructor(seed: number = stageOneSeed) {
    this.state = new WorldState(seed);
    this.chunks = new ChunkManager(seed);
    this.collision = new CollisionSystem(this.chunks, this.state);
  }

  update(player: Point, seconds: number) {
    const changed = this.chunks.update(player);
    if (changed) this.chunks.ensure(chunkAt(player));
    const region = regionAt(player.x, player.y, this.state.seed);
    if (this.region !== region || this.state.discovered.size === 0) {
      this.region = region;
      this.discoveredAt = seconds;
      this.state.discovered.add(region);
    }
    this.chunks.queueFrame();
    return changed;
  }

  prime(view: BattleView) {
    for (const point of chunksIn(view, stageOneRenderMargin)) this.chunks.ensure(point);
  }

  active(point: Point) { return this.chunks.active.has(keyAt(point)); }
  retained(point: Point) { return this.chunks.wanted.has(keyAt(point)); }
  inFort(point: Point) { return Math.hypot(point.x - fortArena.x, point.y - fortArena.y) <= fortArena.radius - 24; }

  spawnNear(target: Point, radius: number, view?: BattleView) {
    let nearest: Point | undefined;
    let distance = 236 ** 2;
    const bounds = { x: target.x - 236, y: target.y - 236, width: 472, height: 472 };
    for (const cell of chunksIn(bounds)) {
      const key = chunkKey(cell.x, cell.y);
      if (!this.chunks.active.has(key)) continue;
      for (const point of this.chunks.loaded.get(key)?.spawns ?? []) {
        const squared = (point.x - target.x) ** 2 + (point.y - target.y) ** 2;
        if (squared >= distance || (view && point.x >= view.x - 36 && point.x <= view.x + view.width + 36
          && point.y >= view.y - 36 && point.y <= view.y + view.height + 36)) continue;
        if (this.collision.blocked(point.x, point.y, radius)) continue;
        nearest = point;
        distance = squared;
      }
    }
    return nearest;
  }
}
