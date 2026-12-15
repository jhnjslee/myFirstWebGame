import type { Point } from './stages';

export const shipSize = { width: 1672, height: 941 };
export const shipStart = { x: 836, y: 565 };
const sailorRadius = 11;
export const shipWalkingSpeed = 345;
const routeStep = 16;

export type Destination = 'stages' | 'practice' | 'equipment' | 'shop' | 'settings' | 'credits' | 'dungeon';

interface Area { left: number; top: number; right: number; bottom: number }
interface Room {
  destination: Destination;
  label: string;
  action: string;
  station: Point;
}

export const rooms: readonly Room[] = [
  { destination: 'stages', label: '항해실', action: '원정 선택과 생존 항해', station: { x: 836, y: 383 } },
  { destination: 'practice', label: '훈련실', action: '선원 성장과 생존 연습', station: { x: 1264, y: 394 } },
  { destination: 'equipment', label: '무기고', action: '선원실과 카드 보물창고', station: { x: 416, y: 404 } },
  { destination: 'shop', label: '보급실', action: '원정 교역소와 생존 상점', station: { x: 473, y: 681 } },
  { destination: 'settings', label: '선장실', action: '원정과 공통 설정', station: { x: 974, y: 516 } },
  { destination: 'credits', label: '항해 일지', action: '도감과 항해 기록', station: { x: 1234, y: 649 } },
  { destination: 'dungeon', label: '던전 입구', action: '원정 출항과 이어하기', station: { x: 836, y: 850 } },
];

export const shipFloors: readonly Area[] = [
  { left: 699, top: 329, right: 980, bottom: 493 },
  { left: 648, top: 383, right: 1036, bottom: 629 },
  { left: 591, top: 377, right: 743, bottom: 430 },
  { left: 181, top: 340, right: 651, bottom: 432 },
  { left: 930, top: 378, right: 1110, bottom: 433 },
  { left: 1030, top: 342, right: 1475, bottom: 432 },
  { left: 649, top: 594, right: 1027, bottom: 652 },
  { left: 604, top: 637, right: 747, bottom: 772 },
  { left: 245, top: 610, right: 622, bottom: 704 },
  { left: 331, top: 681, right: 643, bottom: 729 },
  { left: 907, top: 637, right: 1051, bottom: 776 },
  { left: 1021, top: 611, right: 1414, bottom: 696 },
  { left: 1012, top: 681, right: 1335, bottom: 733 },
  { left: 780, top: 608, right: 899, bottom: 829 },
  { left: 792, top: 799, right: 885, bottom: 881 },
];
const furniture: readonly Area[] = [
  { left: 813, top: 488, right: 856, bottom: 510 }, // Red carpet NPC
  { left: 663, top: 551, right: 706, bottom: 594 }, // Left grate
  { left: 946, top: 549, right: 995, bottom: 595 }, // Right grate
  { left: 272, top: 342, right: 371, bottom: 393 }, // Smith and anvil
  { left: 520, top: 340, right: 642, bottom: 396 }, // Crates and barrels
  { left: 1236, top: 341, right: 1321, bottom: 367 }, // Training NPC
  { left: 380, top: 610, right: 514, bottom: 643 }, // Supply counter
  { left: 543, top: 620, right: 591, bottom: 660 }, // Supply sacks
  { left: 1159, top: 632, right: 1200, bottom: 678 }, // Log chest
];

const footing: readonly Point[] = [
  { x: 0, y: 0 }, { x: -11, y: 0 }, { x: 11, y: 0 }, { x: 0, y: -11 }, { x: 0, y: 11 },
  { x: -8, y: -8 }, { x: -8, y: 8 }, { x: 8, y: -8 }, { x: 8, y: 8 },
];

export function walkableOnShip(x: number, y: number, clearance = 0) {
  const radius = sailorRadius + clearance;
  if (furniture.some(({ left, top, right, bottom }) =>
    x + radius >= left && x - radius <= right && y + radius >= top && y - radius <= bottom)) return false;
  return footing.every((offset) => shipFloors.some(({ left, top, right, bottom }) =>
    x + offset.x * radius / sailorRadius >= left && x + offset.x * radius / sailorRadius <= right
    && y + offset.y * radius / sailorRadius >= top && y + offset.y * radius / sailorRadius <= bottom));
}

export function nearbyStation(player: Point) {
  return rooms.find(({ station }) => Math.hypot(player.x - station.x, player.y - station.y) <= 38);
}

function clearPath(a: Point, b: Point, clearance = 0) {
  const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
  for (let step = 1; step <= count; step++) {
    const x = a.x + (b.x - a.x) * step / count;
    const y = a.y + (b.y - a.y) * step / count;
    if (!walkableOnShip(x, y, clearance)) return false;
  }
  return true;
}

export function routeToRoom(player: Point, { station }: Room) {
  if (clearPath(player, station, 2)) return [station];
  const cols = Math.ceil(shipSize.width / routeStep);
  const rows = Math.ceil(shipSize.height / routeStep);
  const toPoint = (cell: number) => ({ x: cell % cols * routeStep, y: Math.floor(cell / cols) * routeStep });
  const frontier: number[] = [];
  const previous = new Map<number, number>();
  for (let y = Math.floor(player.y / routeStep) - 1; y <= Math.ceil(player.y / routeStep) + 1; y++) {
    for (let x = Math.floor(player.x / routeStep) - 1; x <= Math.ceil(player.x / routeStep) + 1; x++) {
      const id = y * cols + x;
      const point = toPoint(id);
      if (walkableOnShip(point.x, point.y, 2) && clearPath(player, point)) {
        previous.set(id, -1);
        frontier.push(id);
      }
    }
  }
  let finish = -1;
  for (let index = 0; index < frontier.length; index++) {
    const cell = frontier[index];
    const point = toPoint(cell);
    if (Math.hypot(point.x - station.x, point.y - station.y) <= routeStep * 2 && clearPath(point, station, 2)) {
      finish = cell;
      break;
    }
    for (const next of [cell - 1, cell + 1, cell - cols, cell + cols]) {
      if (next < 0 || next >= cols * rows || previous.has(next) || !clearPath(point, toPoint(next), 2)) continue;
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
    while (end + 1 < route.length && clearPath(start, route[end + 1], 2)) end++;
    start = route[end];
    waypoints.push(start);
    index = end;
  }
  return waypoints;
}

export function moveOnShip(player: Point, input: Point, seconds: number) {
  const distance = shipWalkingSpeed * Math.min(seconds, .045) / Math.max(1, Math.hypot(input.x, input.y));
  const steps = Math.max(1, Math.ceil(Math.hypot(input.x, input.y) * distance / 5));
  const dx = input.x * distance / steps;
  const dy = input.y * distance / steps;
  for (let step = 0; step < steps; step++) {
    if (walkableOnShip(player.x + dx, player.y + dy)) {
      player.x += dx;
      player.y += dy;
      continue;
    }
    if (walkableOnShip(player.x + dx, player.y)) player.x += dx;
    if (walkableOnShip(player.x, player.y + dy)) player.y += dy;
  }
}

export function stepOnShipRoute(player: Point, waypoint: Point, seconds: number) {
  const dx = waypoint.x - player.x;
  const dy = waypoint.y - player.y;
  const remaining = Math.hypot(dx, dy);
  const step = shipWalkingSpeed * Math.min(seconds, .045);
  const next = remaining <= step ? waypoint : { x: player.x + dx / remaining * step, y: player.y + dy / remaining * step };
  if (!clearPath(player, next)) return false;
  Object.assign(player, next);
  return next === waypoint;
}
