import type { Point } from '../stages';

export const stageOneTile = 32;
export const stageOneChunkTiles = 32;
export const stageOneChunk = stageOneTile * stageOneChunkTiles;
export const stageOneChunks = 32;
export const stageOneSize = stageOneChunk * stageOneChunks;
export const stageOneSeed = 417;
export const stageOneRenderMargin = 176;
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

type Segment = { ax: number; ay: number; bx: number; by: number };
type Route = { kind: 'dirt' | 'stone' | 'water'; radius: number; segments: Segment[]; left: number; right: number; top: number; bottom: number };

function route(kind: Route['kind'], radius: number, points: readonly (readonly [number, number])[]) {
  const line = points.map(([x, y]) => fromStart(x, y));
  const segments: Segment[] = [];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const previous = line[Math.max(0, i - 2)];
    const next = line[Math.min(line.length - 1, i + 1)];
    let last = a;
    for (let index = 1; index <= 4; index++) {
      const t = index / 4;
      const interpolate = (p: number, q: number, r: number, s: number) =>
        .5 * (2 * q + (-p + r) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (-p + 3 * q - 3 * r + s) * t * t * t);
      const point = { x: interpolate(previous.x, a.x, b.x, next.x), y: interpolate(previous.y, a.y, b.y, next.y) };
      segments.push({ ax: last.x, ay: last.y, bx: point.x, by: point.y });
      last = point;
    }
  }
  const xs = segments.flatMap(({ ax, bx }) => [ax, bx]);
  const ys = segments.flatMap(({ ay, by }) => [ay, by]);
  const margin = radius + 30;
  return { kind, radius, segments, left: Math.min(...xs) - margin, right: Math.max(...xs) + margin,
    top: Math.min(...ys) - margin, bottom: Math.max(...ys) + margin };
}

export const routes: readonly Route[] = [
  route('dirt', 36, [[-1110, -110], [-730, -150], [-505, 183], [-268, 142], [-83, -46], [100, -48], [330, -89], [578, -248], [785, -770]]),
  route('dirt', 28, [[-83, -46], [-265, -302], [-545, -479], [-805, -770]]),
  route('dirt', 33, [[-665, 735], [-460, 534], [-280, 372], [-102, 152], [100, -48]]),
  route('dirt', 29, [[100, -48], [160, 100], [202, 245], [402, 245], [628, 335], [827, 280]]),
  route('stone', 31, [[-83, -46], [-79, -268], [-112, -542], [-140, -1070], [270, -1125], [785, -770]]),
  route('stone', 43, [[785, -770], [942, -1040], [1220, -1070], [1400, -1120], [1400, -1500]]),
  route('water', 36, [[341, 96], [312, 156], [310, 245], [322, 355], [382, 451], [511, 548], [660, 485], [720, 414]]),
];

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

type Placement = readonly [art: string, x: number, y: number, scale?: number];
const authored: Placement[] = [
  ['navy_tent', -183, -98, 1.55], ['house', -234, -50, .72], ['navy_flag', -120, -101], ['torch', -125, -72],
  ['crate', -159, -59], ['oak_large', -278, -166], ['oak_small', -244, -219], ['oak_large', 126, -368],
  ['arch', -83, -285, 1.36], ['pillar', -137, -249], ['wall', -37, -288, 1.20], ['wall', 20, -286, 1.12],
  ['rock_b', -8, -240], ['watchtower', 86, -213, 1.22], ['torch', 115, -194],
  ['dock', 308, -108, .88], ['boat', 225, -145, 1.1], ['barrel', 202, -90], ['torch', 265, -115],
  ['house', 418, -100, .79], ['stacked_crates', 372, -86], ['navy_flag_small', 449, -101],
  ['sign', 84, -11], ['wild_white', -56, 64], ['wild_purple', 130, 43], ['rock_c', -131, 76],
  ['pirate_tent', -219, 224, .82], ['campfire', -148, 235], ['crate', -268, 228], ['barrel', -174, 204],
  ['pirate_flag', -162, 182], ['pine_a', 231, 282], ['reeds', 267, 366], ['fence', 224, 374],
  ['fence', 399, 173], ['torch', 389, 264], ['pine_b', 430, 324],
  ['oak_large', -372, -381, 1.25], ['oak_small', -326, -353, 1.12], ['pine_b', -298, -416, 1.13],
  ['oak_small', -242, -362, .99], ['oak_large', -171, -404, 1.14], ['wild_white', -318, -344, 1.1],
  ['oak_small', 417, -386, 1.11], ['oak_large', 464, -363, 1.24], ['pine_a', 492, -305, 1.12],
  ['reeds', 431, -193], ['reeds', 229, -293], ['reeds', 179, -265], ['wild_purple', 201, -301, 1.22],
  ['reeds', 380, -117], ['rock_c', 393, -135], ['wild_yellow', 409, -142, 1.13], ['wild_white', 391, -110],
  ['pine_b', -355, 300, 1.15], ['oak_small', -307, 340, 1.18], ['pine_a', -401, 369, 1.21],
  ['rock_b', -329, 283], ['wild_purple', -300, 262, 1.33], ['wild_white', -380, 305],
  ['rock_a', 158, 190], ['wild_purple', 183, 164], ['oak_large', 169, 357, 1.2],
  ['pine_b', 189, 409, 1.26], ['oak_small', 107, 427, 1.06], ['rock_b', 231, 438],
  ['arch', -144, -1096, 1.65], ['pillar', -213, -1069], ['pillar', -183, -1118], ['rock_b', -246, -1016],
  ['wall', -245, -1124, 1.35], ['wall', -60, -1113, 1.25], ['moss_rubble', -59, -1035], ['wall', -102, -1170],
  ['house', -1163, -186, 1.08], ['house', -1018, -155, .93], ['house', -1194, -30, .96], ['sign', -1090, -36],
  ['barrel', -1120, -19], ['fence', -1030, -234], ['stacked_crates', -1048, -132], ['stump', -1245, -105],
  ['watchtower', 725, -850, 1.25], ['navy_tent', 830, -891, 1.4], ['navy_flag', 805, -787], ['torch', 865, -840],
  ['fence', 675, -846], ['fence', 694, -776], ['wall', 871, -806], ['crate', 870, -758],
  ['pirate_tent', -782, 671, .98], ['pirate_tent', -642, 665, .68], ['pirate_flag', -715, 682], ['campfire', -658, 720],
  ['stacked_crates', -751, 732], ['barrel', -771, 730], ['dead_tree', -816, 693], ['sign', -607, 704],
  ['boat', 683, 331], ['dock', 784, 340, .84], ['reeds', 653, 370], ['reeds', 729, 309],
  ['sign', -792, -717], ['campfire', -862, -724], ['stump', -844, -702], ['dead_tree', -868, -813],
  ['arch', 1400, -1234, 1.7], ['navy_flag', 1344, -1240, 1.2], ['navy_flag', 1459, -1240, 1.2],
  ['watchtower', 1233, -1487, 1.53], ['watchtower', 1571, -1491, 1.53], ['torch', 1295, -1354], ['torch', 1514, -1354],
  ['torch', 1312, -1599], ['torch', 1490, -1599], ['navy_tent', 1255, -1540, 1.5], ['navy_tent', 1555, -1535, 1.5],
];

for (const x of [1160, 1226, 1292, 1358, 1424, 1490, 1556, 1622]) {
  authored.push(['wall', x, -1733, 1.42]);
}
for (const x of [1199, 1265, 1534, 1600]) {
  authored.push(['wall', x, -1237, 1.42]);
}

export const authoredProps: readonly WorldProp[] = [
  ...authored.map(([art, x, y, scale = 1], index) => ({ id: `landmark-${index}`, art, scale, ...fromStart(x, y) })),
  ...bridges.map(({ id, x, y }) => ({ id, x, y: y + 16, art: 'bridge', scale: 2.65 })),
];
