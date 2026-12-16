import atlas from '../../assets/stages/meadow/world/atlas.json';
import type { WorldProp } from './layout';
import type { Bounds } from './spatial-hash';

type Foot = readonly [x: number, y: number, width: number, height: number];
export const legacyProps = {
  house: ['12_buildings.png', 5, 12, 126, 92],
  house_alt: ['12_buildings.png', 141, 3, 118, 100],
  market_stall: ['12_buildings.png', 92, 95, 86, 71],
  pirate_tent: ['11_pirate_camp.png', 1, 2, 126, 115],
  pirate_flag: ['11_pirate_camp.png', 214, 3, 52, 82],
  dock: ['15_docks.png', 125, 5, 125, 135],
  moss_rubble: ['18_environment_decor.png', 114, 78, 55, 64],
  cart: ['18_environment_decor.png', 0, 1, 106, 73],
  hay: ['18_environment_decor.png', 107, 0, 87, 75],
  wall_corner: ['18_environment_decor.png', 113, 156, 51, 46],
  wall_broken: ['13_fences_walls_gates.png', 96, 101, 98, 58],
  palisade: ['13_fences_walls_gates.png', 188, 11, 74, 60],
  wild_white: ['07_plants_flowers.png', 10, 102, 42, 37],
  wild_yellow: ['07_plants_flowers.png', 64, 103, 40, 37],
  wild_purple: ['07_plants_flowers.png', 112, 102, 34, 37],
  reeds: ['07_plants_flowers.png', 73, 61, 61, 38],
  ivy: ['07_plants_flowers.png', 236, 103, 39, 37],
} as const;

const feet: Record<string, readonly Foot[]> = {
  oak_large: [[-10, -11, 20, 11]], oak_small: [[-8, -9, 16, 9]],
  pine_a: [[-7, -9, 14, 9]], pine_b: [[-7, -9, 14, 9]], dead_tree: [[-7, -8, 14, 8]],
  arch: [[-19, -11, 8, 10], [11, -11, 8, 10]],
  wall: [[-26, -11, 52, 10]], fence: [[-31, -8, 62, 7]],
  house: [[-42, -28, 84, 24]], house_alt: [[-38, -27, 76, 24]], pirate_tent: [[-42, -21, 84, 20]],
  market_stall: [[-34, -13, 68, 12]], cart: [[-35, -17, 69, 15]], hay: [[-26, -13, 54, 12]],
  wall_broken: [[-40, -12, 76, 11]], wall_corner: [[-18, -25, 36, 25]], palisade: [[-32, -9, 64, 8]],
  dock: [[-45, -21, 90, 19]],
};

export const propAtlas = atlas.objects;
export const patchProps = new Set(['wild_white', 'wild_yellow', 'wild_purple', 'reeds', 'ivy']);
export const propTint: Readonly<Record<string, number>> = {
  wall: 0xc5bc9f, wall_broken: 0xc0b99e, wall_corner: 0xaaa68e,
  moss_rubble: 0xbeb897, arch: 0xd5cbb0, pillar: 0xc6bea3,
};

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
