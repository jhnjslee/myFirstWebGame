import { fromStart, fortArena, bridges, stageOneChunk, type RegionId, type WorldProp } from './layout';
import { propFootprints } from './props';
import { SpatialHash, type Bounds } from './spatial-hash';

type Part = readonly [art: string, x: number, y: number, scale?: number];
type Ground = 'dirt' | 'stone';
interface Prefab {
  region: RegionId;
  footprint: readonly [width: number, height: number];
  entrance: readonly [x: number, y: number];
  ground?: Ground;
  parts: readonly Part[];
}

const wallLine = (from: number, to: number, spacing: number, y: number, scale: number): Part[] => {
  const parts: Part[] = [];
  for (let x = from; x <= to; x += spacing) parts.push(['wall', x, y, scale]);
  return parts;
};

export const stageOnePrefabs = {
  landing: { region: 'meadow', footprint: [330, 210], entrance: [126, -63], ground: 'dirt', parts: [
    ['pirate_tent', -58, -23, .92], ['pirate_flag', 4, -6, 1.04], ['campfire', 24, 26],
    ['crate', -9, 47], ['barrel', -47, 65], ['stacked_crates', -80, 26], ['sign', 78, 44],
    ['oak_large', -132, -20, 1.08], ['stump', -115, 21],
  ] },
  forestGlade: { region: 'forest', footprint: [165, 135], entrance: [0, 38], parts: [
    ['campfire', -72, 41], ['stump', -93, 42], ['sign', 26, 48], ['oak_small', 73, 31],
  ] },
  brokenSanctuary: { region: 'ruins', footprint: [320, 226], entrance: [0, 38], ground: 'stone', parts: [
    ...wallLine(-118, 110, 45, -117, .92),
    ['wall_broken', -122, -77, .93], ['wall_corner', -125, -19, .88],
    ['wall_broken', 100, -80, .94], ['wall_corner', 110, -31, .85],
    ['arch', 0, -25, 1.34], ['pillar', -45, -53], ['pillar', 43, -51],
    ['moss_rubble', -90, -12, .78], ['ivy', 75, -13], ['rock_b', 111, 8, .84],
  ] },
  desertedVillage: { region: 'village', footprint: [370, 370], entrance: [116, -4], ground: 'dirt', parts: [
    ['house', -65, -56, .95], ['house_alt', 76, -66, .95], ['house', -109, 95, .86],
    ['market_stall', 58, 111, .85], ['cart', 105, 87, .78], ['barrel', 87, -19],
    ['stacked_crates', -80, -19], ['sign', -38, 72], ['hay', -153, 112, .78],
    ['wall_broken', -143, -55, .92], ['wall_corner', -142, 0, .93], ['wall_broken', -146, 47, .85],
    ...wallLine(-126, 18, 46, -128, .94),
    ['fence', 111, 164, .86], ['fence', 51, 164, .86],
  ] },
  navyOutpost: { region: 'outpost', footprint: [405, 320], entrance: [0, 93], ground: 'dirt', parts: [
    ['watchtower', -83, -48, 1.15], ['navy_tent', 99, -84, 1.36], ['navy_tent', 113, 42, 1.15],
    ['navy_flag', 53, -21, 1.16], ['navy_flag_small', -52, 69], ['torch', 63, 62], ['torch', -54, -67],
    ['crate', 131, -24], ['barrel', -105, 25], ['palisade', 137, -118],
    ['palisade', 24, -126], ['palisade', -34, -122], ['palisade', -90, -116], ['palisade', -143, -108],
    ['fence', -135, 86, .91], ['fence', -81, 87, .91], ['fence', 118, 109, .89], ['campfire', -61, 30],
  ] },
  lakesideDocks: { region: 'lake', footprint: [185, 127], entrance: [-19, -53], parts: [
    ['boat', -78, 23, .91], ['dock', 23, 32, .82], ['reeds', -67, 62], ['reeds', -32, 2],
    ['barrel', -63, -41, .83], ['sign', 37, -33],
  ] },
  smugglersCamp: { region: 'hideout', footprint: [230, 178], entrance: [51, 29], ground: 'dirt', parts: [
    ['pirate_tent', -76, -52, .95], ['pirate_tent', 35, -45, .68], ['pirate_flag', -38, -32], ['campfire', 7, 29],
    ['stacked_crates', -75, 43], ['barrel', -99, 40], ['dead_tree', -102, 7, .83], ['sign', 64, 52],
  ] },
  fortGate: { region: 'fort', footprint: [486, 100], entrance: [0, 38], ground: 'stone', parts: [
    ...wallLine(-201, -64, 45, 0, .94), ...wallLine(65, 204, 45, 0, .94),
    ['arch', 0, 0, 2.15], ['navy_flag', -54, 8, 1.13], ['navy_flag', 54, 8, 1.13],
    ['torch', -77, 15], ['torch', 77, 15],
  ] },
  fortCourtyard: { region: 'fort', footprint: [534, 512], entrance: [0, 205], ground: 'stone', parts: [
    ...wallLine(-226, 231, 45, -236, .95),
    ['watchtower', -235, -224, 1.29], ['watchtower', 234, -224, 1.29],
    ['navy_tent', -224, -133, 1.12], ['navy_tent', 228, -139, 1.12],
    ['torch', -185, -147], ['torch', 185, -147], ['torch', -180, 150], ['torch', 180, 150],
    ...[-213, -169, -125, -81, -37, 7, 51, 95, 139, 183, 222].flatMap((y): Part[] => [
      ['wall_corner', -241, y, .9], ['wall_corner', 241, y, .9],
    ]),
  ] },
} satisfies Record<string, Prefab>;

const sites = [
  ['landing', -126, 63], ['forestGlade', -805, -770], ['brokenSanctuary', -140, -1070],
  ['desertedVillage', -1110, -110], ['navyOutpost', 785, -770], ['lakesideDocks', 781, 309],
  ['smugglersCamp', -665, 735], ['fortGate', 1400, -1234], ['fortCourtyard', 1400, -1500],
] as const;

export const structures = sites.map(([id, x, y]) => {
  const prefab: Prefab = stageOnePrefabs[id];
  const center = fromStart(x, y);
  const [width, height] = prefab.footprint;
  const footprint = { left: center.x - width / 2, top: center.y - height / 2, right: center.x + width / 2, bottom: center.y + height / 2 };
  return { id, center, footprint, ground: prefab.ground, region: prefab.region,
    entrance: { x: center.x + prefab.entrance[0], y: center.y + prefab.entrance[1] },
    props: prefab.parts.map(([art, dx, dy, scale = 1], index) =>
      ({ id: `${id}/${index}`, art, scale, x: center.x + dx, y: center.y + dy })) };
});

export const authoredProps: readonly WorldProp[] = [
  ...structures.flatMap(({ props }) => props),
  ...bridges.map(({ id, x, y }) => ({ id, x, y: y + 16, art: 'bridge', scale: 2.65 })),
];
const reserved = new SpatialHash<Bounds>();
const propsByChunk = new Map<string, WorldProp[]>();
for (const { footprint } of structures) reserved.add(footprint, footprint);
for (const prop of authoredProps) {
  const key = `${Math.floor(prop.x / stageOneChunk)},${Math.floor(prop.y / stageOneChunk)}`;
  const items = propsByChunk.get(key) ?? [];
  items.push(prop);
  propsByChunk.set(key, items);
  for (const foot of propFootprints(prop)) reserved.add(foot, foot);
}

export const authoredInChunk = (key: string) => propsByChunk.get(key) ?? [];
export const overlapsBounds = (a: Bounds, b: Bounds) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function reservedSite(x: number, y: number, radius: number) {
  const area = { left: x - radius, top: y - radius, right: x + radius, bottom: y + radius };
  return (x - fortArena.x) ** 2 + (y - fortArena.y) ** 2 < (fortArena.radius + radius) ** 2
    || reserved.some(area, (other) => overlapsBounds(area, other));
}
