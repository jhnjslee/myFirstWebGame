import type { LobbyConfig, LobbyPoint } from './config';

export function insidePolygon(point: LobbyPoint, polygon: LobbyPoint[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j];
    const b = polygon[i];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    if (Math.abs(cross) < 1e-8 && point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x)
      && point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < a.x + (point.y - a.y) / (b.y - a.y) * (b.x - a.x)) inside = !inside;
  }
  return inside;
}

export function tracePolygon(context: CanvasRenderingContext2D, points: LobbyPoint[]) {
  context.beginPath();
  for (const [i, point] of points.entries()) {
    if (i) context.lineTo(point.x, point.y);
    else context.moveTo(point.x, point.y);
  }
  context.closePath();
}

export function pointAlong(points: LobbyPoint[], distance: number): LobbyPoint | undefined {
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length && distance <= length) {
      const ratio = distance / length;
      return { x: from.x + (to.x - from.x) * ratio, y: from.y + (to.y - from.y) * ratio };
    }
    distance -= length;
  }
}

export function sampleEnvironment(object: LobbyConfig['environment']['objects'][number], seconds: number, motion: boolean) {
  const distance = object.points.slice(1).reduce((sum, point, i) =>
    sum + Math.hypot(point.x - object.points[i].x, point.y - object.points[i].y), 0);
  const duration = distance / object.speed;
  if (duration <= 0 || !Number.isFinite(duration)) return;
  const first = object.firstFrame ?? 0;
  const count = object.frames - first;
  if (count < 1) return;
  const progress = motion ? seconds % (duration + object.interval) : duration * .5;
  if (progress >= duration) return;
  const position = pointAlong(object.points, progress * object.speed);
  if (!position) return;
  return { position, frame: first + (motion ? Math.floor(progress * object.fps) % count : 0) };
}
