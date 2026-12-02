import { clamp, type Point } from './stages';

export const shipSize = { width: 680, height: 570 };
export const deck = { x: 144, y: 106, width: 392, height: 417 };
export const shipStart = { x: 340, y: 507 };
export const sailorRadius = 10;
const passageX = shipStart.x;
const doorwaySize = 46;
const walkingSpeed = 186;

export type Destination = 'stages' | 'practice' | 'equipment' | 'shop' | 'settings' | 'credits';

export interface Room {
  destination: Destination;
  label: string;
  action: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  door: Point;
  station: Point;
}

const roomSpecs: readonly [Destination, string, string, string][] = [
  ['stages', '항해실', '항로 선택', '#50544a'], ['practice', '훈련실', '연습 모드', '#624247'],
  ['equipment', '무기고', '장비 보관함', '#4d4558'], ['shop', '보급실', '상점', '#6b5037'],
  ['settings', '선장실', '설정', '#584644'], ['credits', '항해 일지', '제작자', '#4e5545'],
];

export const rooms: readonly Room[] = roomSpecs.map(([destination, label, action, color], index) => {
  const left = index % 2 === 0;
  const x = left ? 153 : 379;
  const y = 122 + Math.floor(index / 2) * 128;
  const width = 148;
  const height = 106;
  return { destination, label, action, color, x, y, width, height,
    door: { x: left ? x + width : x, y: y + 64 }, station: { x: x + width / 2, y: y + 64 } };
});

interface Wall {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const shipWalls: readonly Wall[] = rooms.flatMap((room) => {
  const { x, y, width, height, door } = room;
  const outer = door.x === x ? x + width : x;
  const gapStart = door.y - doorwaySize / 2;
  const gapEnd = door.y + doorwaySize / 2;
  return [
    { x, y: y - 3, width, height: 6 },
    { x, y: y + height - 3, width, height: 6 },
    { x: outer - 3, y: y - 3, width: 6, height: height + 6 },
    { x: door.x - 3, y, width: 6, height: gapStart - y },
    { x: door.x - 3, y: gapEnd, width: 6, height: y + height - gapEnd },
  ];
});

export function roomAt(point: Point) {
  return rooms.find(({ x, y, width, height }) => point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height);
}

export function nearbyStation(player: Point) {
  const room = roomAt(player);
  return room && Math.hypot(player.x - room.station.x, player.y - room.station.y) <= 36 ? room : undefined;
}

export function routeToRoom(player: Point, room: Room): Point[] {
  const current = roomAt(player);
  if (current === room) return [room.station];
  const route: Point[] = [];
  if (current) {
    route.push({ x: player.x, y: current.door.y }, { x: passageX, y: current.door.y });
  } else {
    route.push({ x: passageX, y: player.y });
  }
  route.push({ x: passageX, y: room.door.y }, room.station);
  return route;
}

function walkable(x: number, y: number) {
  return shipWalls.every((wall) => x + sailorRadius <= wall.x || x - sailorRadius >= wall.x + wall.width ||
    y + sailorRadius <= wall.y || y - sailorRadius >= wall.y + wall.height);
}

export function moveOnShip(player: Point, input: Point, seconds: number) {
  const distance = walkingSpeed * Math.min(seconds, .045) / Math.max(1, Math.hypot(input.x, input.y));
  const x = clamp(player.x + input.x * distance, deck.x + sailorRadius, deck.x + deck.width - sailorRadius);
  const y = clamp(player.y + input.y * distance, deck.y + sailorRadius, deck.y + deck.height - sailorRadius);
  if (walkable(x, player.y)) player.x = x;
  if (walkable(player.x, y)) player.y = y;
}
