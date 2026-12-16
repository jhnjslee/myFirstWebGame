import { surfaceAt } from './game/stage-one/auto-tile';
import { biomes, regionAt } from './game/stage-one/biomes';
import { bridges, fortArena, stageOneChunk, stageOneRegions, stageOneStart } from './game/stage-one/layout';
import { propFootprints } from './game/stage-one/props';
import { routes } from './game/stage-one/roads';
import { structures } from './game/stage-one/structures';
import { stageOneWorldConfig } from './game/stage-one/world-config';
import type { WorldManager } from './game/stage-one/world-manager';
import type { Point } from './game/stages';
import { drawCanvasLabel } from './typography';

export const worldDebugLayers = {
  regions: '지역', routes: '길·수역', sites: '구조·예약', clusters: '군락',
  chunks: '청크', collision: '충돌', spawns: '스폰',
} as const;

export function drawWorldDebug(context: CanvasRenderingContext2D, world: WorldManager, layers: ReadonlySet<string>,
  project: (x: number, y: number) => Point, center: Point, width: number, height: number, scale: number) {
  const plot = (x: number, y: number, w: number, h: number, color: string) => {
    const p = project(x, y);
    context.fillStyle = color;
    context.fillRect(p.x, p.y, w * scale, h * scale);
  };
  const circle = (x: number, y: number, radius: number, color: string) => {
    const p = project(x, y);
    context.beginPath();
    context.arc(p.x, p.y, Math.max(1, radius * scale), 0, Math.PI * 2);
    context.strokeStyle = color;
    context.stroke();
  };
  const rim = 24;
  const step = Math.max(24, Math.ceil(Math.max(width, height) / scale / 130 / 16) * 16);
  const left = Math.max(0, center.x - (width / 2 + rim) / scale);
  const top = Math.max(0, center.y - (height / 2 + rim) / scale);
  const right = center.x + (width / 2 + rim) / scale;
  const bottom = center.y + (height / 2 + rim) / scale;
  if (layers.has('regions') || layers.has('routes')) {
    for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
      for (let x = Math.floor(left / step) * step; x < right; x += step) {
        const sx = x + step / 2;
        const sy = y + step / 2;
        if (layers.has('regions')) plot(x, y, step, step, biomes[regionAt(sx, sy, world.state.seed)].tint);
        if (layers.has('routes') && surfaceAt(sx, sy, world.state.seed) === 'water') plot(x, y, step, step, '#3e788d');
      }
    }
  }
  if (layers.has('routes')) {
    context.lineCap = 'round';
    for (const route of routes) {
      if (route.kind === 'water') continue;
      context.beginPath();
      const first = project(route.segments[0].ax, route.segments[0].ay);
      context.moveTo(first.x, first.y);
      for (const segment of route.segments) {
        const end = project(segment.bx, segment.by);
        context.lineTo(end.x, end.y);
      }
      context.lineWidth = Math.max(1, route.radius * scale);
      context.strokeStyle = route.kind === 'stone' ? '#d3d2bd' : '#bd985a';
      context.stroke();
    }
    for (const bridge of bridges) plot(bridge.x - bridge.width / 2, bridge.y - bridge.height / 2, bridge.width, bridge.height, '#ffd18a');
  }
  context.lineWidth = 1;
  if (layers.has('chunks')) {
    for (const key of world.chunks.wanted) {
      const chunk = world.chunks.loaded.get(key);
      const [x, y] = key.split(',').map(Number);
      const pos = project(x * stageOneChunk, y * stageOneChunk);
      context.fillStyle = world.chunks.active.has(key) ? '#6294ba27' : chunk ? '#687d9428' : '#a2bde219';
      context.strokeStyle = chunk ? '#8db8dc99' : '#92aab955';
      context.fillRect(pos.x, pos.y, stageOneChunk * scale, stageOneChunk * scale);
      context.strokeRect(pos.x, pos.y, stageOneChunk * scale, stageOneChunk * scale);
    }
  }
  if (layers.has('sites')) {
    for (const { footprint, entrance } of structures) {
      const pos = project(footprint.left, footprint.top);
      const w = (footprint.right - footprint.left) * scale;
      const h = (footprint.bottom - footprint.top) * scale;
      context.fillStyle = '#e0af7130';
      context.fillRect(pos.x, pos.y, w, h);
      context.strokeStyle = '#e2bc7e';
      context.strokeRect(pos.x, pos.y, w, h);
      circle(entrance.x, entrance.y, 12, '#fff4d7');
    }
    circle(fortArena.x, fortArena.y, fortArena.radius, '#ffc688');
  }
  if (layers.has('spawns')) circle(stageOneStart.x, stageOneStart.y, stageOneWorldConfig.initialClearing, '#ff8b7a');
  const marks = layers.has('spawns') || layers.has('clusters') || layers.has('collision');
  if (marks) for (const chunk of world.chunks.loaded.values()) {
    if (chunk.x + stageOneChunk < left || chunk.x > right || chunk.y + stageOneChunk < top || chunk.y > bottom) continue;
    if (layers.has('clusters')) {
      for (const cluster of chunk.clusters) circle(cluster.x, cluster.y, cluster.radius, '#92dda6');
    }
    if (layers.has('spawns')) for (const spawn of chunk.spawns) circle(spawn.x, spawn.y, 4, '#ffc993');
    if (layers.has('collision')) for (const prop of chunk.props) {
      if (world.state.destroyed.has(prop.id)) continue;
      for (const foot of propFootprints(prop)) plot(foot.left, foot.top, foot.right - foot.left, foot.bottom - foot.top, '#ff786daa');
    }
  }
  context.textAlign = 'center';
  for (const region of Object.values(stageOneRegions)) {
    const pos = project(region.center.x, region.center.y);
    if (scale < .075) continue;
    drawCanvasLabel(context, 'stage', region.name, pos.x, pos.y - 10, { size: 11, color: '#fff2d3', stroke: '#201a13', width: 3 });
  }
}
