import type { Point } from './stages';

export const shipSize = { width: 1672, height: 941 };
export const shipStart = { x: 836, y: 565 };
const sailorRadius = 11;
export const shipWalkingSpeed = 345;
const routeStep = 16;

export type Destination = 'stages' | 'practice' | 'equipment' | 'shop' | 'settings' | 'credits';

interface Area { left: number; top: number; right: number; bottom: number }
interface Room {
  destination: Destination;
  label: string;
  action: string;
  station: Point;
}

export const rooms: readonly Room[] = [
  { destination: 'stages', label: '항해실', action: '항로 선택', station: { x: 836, y: 383 } },
  { destination: 'practice', label: '훈련실', action: '연습 모드', station: { x: 1264, y: 394 } },
  { destination: 'equipment', label: '무기고', action: '장비 보관함', station: { x: 416, y: 404 } },
  { destination: 'shop', label: '보급실', action: '상점', station: { x: 473, y: 681 } },
  { destination: 'settings', label: '선장실', action: '설정', station: { x: 974, y: 516 } },
  { destination: 'credits', label: '항해 일지', action: '제작자', station: { x: 1234, y: 649 } },
];

const floors: readonly Area[] = [
  { left: 650, top: 346, right: 1032, bottom: 739 },
  { left: 168, top: 322, right: 718, bottom: 429 },
  { left: 964, top: 338, right: 1478, bottom: 425 },
  { left: 307, top: 639, right: 749, bottom: 721 },
  { left: 970, top: 621, right: 1380, bottom: 719 },
];
const furniture: readonly Area[] = [
  { left: 811, top: 477, right: 863, bottom: 517 },
  { left: 663, top: 549, right: 708, bottom: 594 },
  { left: 949, top: 548, right: 998, bottom: 596 },
];

function walkable(x: number, y: number) {
  return floors.some(({ left, top, right, bottom }) =>
    x >= left + sailorRadius && x <= right - sailorRadius && y >= top + sailorRadius && y <= bottom - sailorRadius)
    && furniture.every(({ left, top, right, bottom }) =>
      x + sailorRadius < left || x - sailorRadius > right || y + sailorRadius < top || y - sailorRadius > bottom);
}

export function nearbyStation(player: Point) {
  return rooms.find(({ station }) => Math.hypot(player.x - station.x, player.y - station.y) <= 38);
}

function clearPath(a: Point, b: Point) {
  const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (routeStep / 2)));
  for (let step = 1; step <= count; step++) {
    const x = a.x + (b.x - a.x) * step / count;
    const y = a.y + (b.y - a.y) * step / count;
    if (!walkable(x, y)) return false;
  }
  return true;
}

export function routeToRoom(player: Point, { station }: Room) {
  if (clearPath(player, station)) return [station];
  const cols = Math.ceil(shipSize.width / routeStep);
  const rows = Math.ceil(shipSize.height / routeStep);
  const toPoint = (cell: number) => ({ x: cell % cols * routeStep, y: Math.floor(cell / cols) * routeStep });
  const frontier: number[] = [];
  const previous = new Map<number, number>();
  for (let y = Math.floor(player.y / routeStep) - 1; y <= Math.ceil(player.y / routeStep) + 1; y++) {
    for (let x = Math.floor(player.x / routeStep) - 1; x <= Math.ceil(player.x / routeStep) + 1; x++) {
      const id = y * cols + x;
      if (clearPath(player, toPoint(id))) {
        previous.set(id, -1);
        frontier.push(id);
      }
    }
  }
  let finish = -1;
  for (let index = 0; index < frontier.length; index++) {
    const cell = frontier[index];
    const point = toPoint(cell);
    if (Math.hypot(point.x - station.x, point.y - station.y) <= routeStep * 2 && clearPath(point, station)) {
      finish = cell;
      break;
    }
    for (const next of [cell - 1, cell + 1, cell - cols, cell + cols]) {
      if (next < 0 || next >= cols * rows || previous.has(next) || !clearPath(point, toPoint(next))) continue;
      previous.set(next, cell);
      frontier.push(next);
    }
  }
  if (finish < 0) return [];
  const route = [station];
  for (let cell = finish; cell >= 0; cell = previous.get(cell)!) route.push(toPoint(cell));
  route.reverse();
  const waypoints: Point[] = [];
  let start = player;
  for (let index = 0; index < route.length; index++) {
    let end = index;
    while (end + 1 < route.length && clearPath(start, route[end + 1])) end++;
    start = route[end];
    waypoints.push(start);
    index = end;
  }
  return waypoints;
}

export function moveOnShip(player: Point, input: Point, seconds: number) {
  const distance = shipWalkingSpeed * Math.min(seconds, .045) / Math.max(1, Math.hypot(input.x, input.y));
  const x = player.x + input.x * distance;
  const y = player.y + input.y * distance;
  if (walkable(x, player.y)) player.x = x;
  if (walkable(player.x, y)) player.y = y;
}
