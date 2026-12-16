import { fromStart, type RegionId } from './layout';

type Segment = { ax: number; ay: number; bx: number; by: number };
type Route = { from: RouteNode; to: RouteNode; kind: 'dirt' | 'stone' | 'water'; radius: number; segments: Segment[]; left: number; right: number; top: number; bottom: number };

type RouteNode = RegionId | 'landing' | 'crossroads' | 'brook' | 'field';

function route(from: RouteNode, to: RouteNode, kind: Route['kind'], radius: number, points: readonly (readonly [number, number])[]) {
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
  return { from, to, kind, radius, segments, left: Math.min(...xs) - margin, right: Math.max(...xs) + margin,
    top: Math.min(...ys) - margin, bottom: Math.max(...ys) + margin };
}

export const routes: readonly Route[] = [
  route('landing', 'crossroads', 'dirt', 31, [[0, 0], [51, -24], [100, -48]]),
  route('village', 'crossroads', 'dirt', 31, [[-1110, -110], [-875, -180], [-696, -146], [-545, 39], [-374, 146], [-258, 110], [-85, -28], [100, -48]]),
  route('crossroads', 'forest', 'dirt', 25, [[-85, -28], [-245, -244], [-426, -400], [-593, -436], [-722, -552], [-805, -770]]),
  route('hideout', 'crossroads', 'dirt', 29, [[-665, 735], [-516, 685], [-380, 530], [-231, 472], [-104, 295], [39, 202], [100, -48]]),
  route('crossroads', 'lake', 'dirt', 29, [[100, -48], [159, 110], [202, 245], [402, 245], [525, 281], [665, 291], [827, 280]]),
  route('crossroads', 'outpost', 'dirt', 40, [[100, -48], [330, -89], [512, -172], [631, -322], [688, -503], [785, -770]]),
  route('crossroads', 'ruins', 'stone', 25, [[-85, -28], [-98, -256], [-184, -478], [-200, -625], [-125, -795], [-140, -1070]]),
  route('ruins', 'outpost', 'dirt', 30, [[-140, -1070], [61, -1118], [283, -1055], [498, -954], [638, -893], [785, -770]]),
  route('outpost', 'fort', 'stone', 43, [[785, -770], [917, -959], [1100, -1022], [1277, -1073], [1400, -1120], [1400, -1500]]),
  route('brook', 'lake', 'water', 36, [[341, 96], [312, 156], [310, 245], [322, 355], [382, 451], [511, 548], [660, 485], [720, 414]]),
];
