import { groundKinds, groundAt } from './auto-tile';
import { bankPitch, bankSide, bankStride, chunkGround, chunkKey } from './chunk-generator';
import { chunksIn, type ChunkManager } from './chunk-manager';
import { bridges, stageOneChunk, stageOneSize, stageOneTile, type WorldProp } from './layout';
import type { WorldState } from './world-state';
import type { Bounds } from './spatial-hash';

function circleTouchesBox(x: number, y: number, radius: number, box: Bounds) {
  const dx = Math.max(0, box.left - x, x - box.right);
  const dy = Math.max(0, box.top - y, y - box.bottom);
  return dx * dx + dy * dy <= radius * radius;
}

export class CollisionSystem {
  constructor(private readonly chunks: ChunkManager, private readonly state: WorldState) {}

  private touchesWater(tileX: number, tileY: number, x: number, y: number, radius: number) {
    const left = tileX * stageOneTile;
    const top = tileY * stageOneTile;
    const chunk = this.chunks.loaded.get(chunkKey(Math.floor(left / stageOneChunk), Math.floor(top / stageOneChunk)));
    const index = (top % stageOneChunk) / stageOneTile * (stageOneChunk / stageOneTile) + (left % stageOneChunk) / stageOneTile;
    const bank = chunk?.banks.get(index);
    if (bank) {
      for (let row = 0; row < bankSide; row++) for (let col = 0; col < bankSide; col++) {
        if (bank[(row + 1) * bankStride + col + 1] !== 3) continue;
        const bankX = left + col * bankPitch;
        const bankY = top + row * bankPitch;
        if (circleTouchesBox(x, y, radius, { left: bankX, top: bankY, right: bankX + bankPitch, bottom: bankY + bankPitch })) return true;
      }
      return false;
    }
    const kind = chunk ? chunkGround(chunk, tileX, tileY) : groundKinds[groundAt(tileX, tileY, this.state.seed)];
    return kind === 'water' && circleTouchesBox(x, y, radius, { left, top, right: left + stageOneTile, bottom: top + stageOneTile });
  }

  propsNear(x: number, y: number, radius: number) {
    const area = { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
    const props = new Set<WorldProp>();
    for (const cell of chunksIn({ x: area.left, y: area.top, width: radius * 2, height: radius * 2 }, 105)) {
      const chunk = this.chunks.loaded.get(chunkKey(cell.x, cell.y));
      for (const collider of chunk?.colliders.query(area) ?? []) {
        if (!this.state.destroyed.has(collider.prop.id) && circleTouchesBox(x, y, radius, collider)) props.add(collider.prop);
      }
    }
    return props;
  }

  blocked(x: number, y: number, radius: number) {
    if (x - radius < 0 || y - radius < 0 || x + radius >= stageOneSize || y + radius >= stageOneSize) return true;
    const passesBridge = bridges.some((bridge) => Math.abs(x - bridge.x) <= bridge.width / 2 && Math.abs(y - bridge.y) <= bridge.height / 2 - 5);
    if (!passesBridge) {
      for (let ty = Math.floor((y - radius) / stageOneTile); ty <= Math.floor((y + radius) / stageOneTile); ty++) {
        for (let tx = Math.floor((x - radius) / stageOneTile); tx <= Math.floor((x + radius) / stageOneTile); tx++) {
          if (this.touchesWater(tx, ty, x, y, radius)) return true;
        }
      }
    }
    const area = { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
    for (const cell of chunksIn({ x: area.left, y: area.top, width: radius * 2, height: radius * 2 }, 105)) {
      const chunk = this.chunks.loaded.get(chunkKey(cell.x, cell.y));
      if (chunk?.colliders.some(area, (hit) => !this.state.destroyed.has(hit.prop.id) && circleTouchesBox(x, y, radius, hit))) return true;
    }
    return false;
  }
}
