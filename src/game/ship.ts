import { lobbyDefaults, lobbyHeight, lobbyWidth, type LobbyConfig, type LobbyFacility } from '../lobby/config';
import { insidePolygon } from '../lobby/geometry';
import type { Point } from './stages';

export const shipSize = { width: lobbyWidth, height: lobbyHeight };
export const shipStart = lobbyDefaults.navigation.start;
export const rooms = lobbyDefaults.facilities;
const sailorRadius = 11;
export const shipWalkingSpeed = 264;
const routeStep = 16;

export type Destination = 'stages' | 'practice' | 'equipment' | 'shop' | 'settings' | 'credits' | 'dungeon';

export function createShipNavigation(config: LobbyConfig) {
  const { navigation, facilities: rooms } = config;

  function onDeck(x: number, y: number) {
    const point = { x, y };
    if (navigation.blocked.some((area) => insidePolygon(point, area.points))) return false;
    if (navigation.floors.some((area) => insidePolygon(point, area.points))) return true;
    return navigation.stairs.some(({ points, halfWidth }) => points.slice(1).some((bottom, index) => {
      const top = points[index];
      if (y < top.y || y > bottom.y || top.y === bottom.y) return false;
      const center = top.x + (bottom.x - top.x) * (y - top.y) / (bottom.y - top.y);
      return Math.abs(x - center) <= halfWidth;
    }));
  }

  const footing: readonly Point[] = [
    { x: 0, y: 0 }, { x: -11, y: 0 }, { x: 11, y: 0 }, { x: 0, y: -11 }, { x: 0, y: 11 },
    { x: -8, y: -8 }, { x: -8, y: 8 }, { x: 8, y: -8 }, { x: 8, y: 8 },
  ];

  function walkableOnShip(x: number, y: number, clearance = 0) {
    const radius = sailorRadius + clearance;
    return footing.every((offset) => onDeck(x + offset.x * radius / sailorRadius, y + offset.y * radius / sailorRadius));
  }

  function nearbyStation(player: Point) {
    return rooms.filter(({ station, radius }) => Math.hypot(player.x - station.x, player.y - station.y) <= radius).sort((a, b) => Math.hypot(player.x - a.station.x, player.y - a.station.y) - Math.hypot(player.x - b.station.x, player.y - b.station.y))[0];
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

  function routeToRoom(player: Point, { station }: LobbyFacility) {
    return routeOnShip(player, station);
  }

  function routeOnShip(player: Point, station: Point) {
    if (!walkableOnShip(station.x, station.y, 2)) return [];
    if (clearPath(player, station, 2)) return [station];
    const cols = Math.ceil(shipSize.width / routeStep);
    const rows = Math.ceil(shipSize.height / routeStep);
    const toPoint = (cell: number) => ({ x: cell % cols * routeStep, y: Math.floor(cell / cols) * routeStep });
    const frontier: number[] = [];
    const previous = new Map<number, number>();
    for (let y = Math.floor(player.y / routeStep) - 1; y <= Math.ceil(player.y / routeStep) + 1; y++) {
      for (let x = Math.floor(player.x / routeStep) - 1; x <= Math.ceil(player.x / routeStep) + 1; x++) {
        if (x < 0 || x >= cols || y < 0 || y >= rows) continue;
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
        if (next < 0 || next >= cols * rows || Math.abs(next - cell) === 1 && Math.floor(next / cols) !== Math.floor(cell / cols) || previous.has(next) || !clearPath(point, toPoint(next), 2)) continue;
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

  function moveOnShip(player: Point, input: Point, seconds: number) {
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

  function stepOnShipRoute(player: Point, waypoint: Point, seconds: number) {
    const dx = waypoint.x - player.x;
    const dy = waypoint.y - player.y;
    const remaining = Math.hypot(dx, dy);
    const step = shipWalkingSpeed * Math.min(seconds, .045);
    const next = remaining <= step ? waypoint : { x: player.x + dx / remaining * step, y: player.y + dy / remaining * step };
    if (!clearPath(player, next)) return false;
    Object.assign(player, next);
    return next === waypoint;
  }
  return { walkableOnShip, nearbyStation, routeToRoom, routeOnShip, moveOnShip, stepOnShipRoute };
}

export const { walkableOnShip, nearbyStation, routeToRoom, routeOnShip, moveOnShip, stepOnShipRoute } =
  createShipNavigation(lobbyDefaults);

export function validateLobbyRoutes(config: LobbyConfig) {
  const { routeToRoom, walkableOnShip } = createShipNavigation(config);
  const { start } = config.navigation;
  if (!walkableOnShip(start.x, start.y, 2)) return ['시작 위치가 이동 영역 밖입니다.'];
  return config.facilities.filter(room => !routeToRoom(start, room).length)
    .map(room => room.label + '에 도달할 수 없습니다.');
}
