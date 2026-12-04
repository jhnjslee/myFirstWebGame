import atlas from '../../assets/stages/meadow/world/atlas.json';
import type { WorldProp } from './layout';
import type { Bounds } from './spatial-hash';

type Foot = readonly [x: number, y: number, width: number, height: number];
const feet: Record<string, readonly Foot[]> = {
  oak_large: [[-10, -11, 20, 11]], oak_small: [[-8, -9, 16, 9]],
  pine_a: [[-7, -9, 14, 9]], pine_b: [[-7, -9, 14, 9]], dead_tree: [[-7, -8, 14, 8]],
  arch: [[-19, -11, 8, 10], [11, -11, 8, 10]],
  wall: [[-26, -11, 52, 10]], fence: [[-31, -8, 62, 7]],
  house: [[-42, -28, 84, 24]], pirate_tent: [[-42, -21, 84, 20]],
  dock: [[-45, -21, 90, 19]],
};

export const propAtlas = atlas.objects;
export const patchProps = new Set(['wild_white', 'wild_yellow', 'wild_purple', 'reeds', 'ivy']);

export function propFootprints(prop: WorldProp): Bounds[] {
  const entry = propAtlas[prop.art as keyof typeof propAtlas];
  const box = entry?.collision;
  const local: readonly Foot[] = feet[prop.art] ?? (box ? [[box.x, box.y, box.w, box.h]] : []);
  return local.map(([x, y, width, height]) => ({
    left: prop.x + x * prop.scale,
    top: prop.y + y * prop.scale,
    right: prop.x + (x + width) * prop.scale,
    bottom: prop.y + (y + height) * prop.scale,
  }));
}
