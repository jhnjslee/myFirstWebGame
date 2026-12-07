import deckUrl from './assets/arrival/deck.webp';
import deckCaptainUrl from './assets/arrival/deck-captain.webp';
import deckCarpetUrl from './assets/arrival/deck-carpet.webp';
import { createFacilityGuide, edgeGuideSize, type GuideEdge } from './facility-guide';
import { captainFrameSize, captainWalkPose, captainWalkSheets } from './game/captain-art';
import { moveOnShip, nearbyStation, rooms, routeToRoom, shipFloors, shipSize, shipStart, stepOnShipRoute, type Destination } from './game/ship';
import { clamp, type Point } from './game/stages';

const roomMarks: Record<Destination, string> = { stages: '항', practice: '훈', equipment: '무', shop: '보', settings: '선', credits: '일', dungeon: '원' };
const deckCaptainFoot = { x: 836, y: 510 };
const deckCarpetOrigin = { x: 758, y: 399 };
const stationLabelLift = 12;
const stationLabelHalfSize = { x: 29, y: 10 };

function positionAwayFromLabels(preferred: number, min: number, max: number, labels: number[], clearance: number) {
  const candidates = [preferred, min, max, ...labels.flatMap((label) => [label - clearance, label + clearance])];
  let position = preferred;
  let distance = Infinity;
  for (const candidate of candidates) {
    if (candidate < min || candidate > max || labels.some((label) => Math.abs(candidate - label) < clearance)) continue;
    const displacement = Math.abs(candidate - preferred);
    if (displacement >= distance) continue;
    position = candidate;
    distance = displacement;
  }
  return position;
}

function prepareCarpetPatch(image: HTMLImageElement) {
  const patch = document.createElement('canvas');
  patch.width = image.naturalWidth;
  patch.height = image.naturalHeight;
  const ctx = patch.getContext('2d')!;
  const fadeEdges = (fade: CanvasGradient) => {
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(.18, '#000');
    fade.addColorStop(.82, '#000');
    fade.addColorStop(1, 'transparent');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, patch.width, patch.height);
  };
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  fadeEdges(ctx.createLinearGradient(27, 0, 129, 0));
  fadeEdges(ctx.createLinearGradient(0, 10, 0, 143));
  return patch;
}

export function mountShip(canvas: HTMLCanvasElement, stations: HTMLElement, minimap: HTMLCanvasElement, interactButton: HTMLButtonElement,
  keyboardInput: () => Point, choose: (destination: Destination) => void) {
  const ctx = canvas.getContext('2d')!;
  const mini = minimap.getContext('2d')!;
  const portrait = window.matchMedia('(max-width: 740px) and (orientation: portrait)');
  const view = { width: 1, height: 1, density: 1, minimapTop: 1 };
  const backdrop = new Image();
  const deckCaptain = new Image();
  const deckCarpet = new Image();
  let carpetPatch: HTMLCanvasElement | undefined;
  const sheets = new Map<string, HTMLImageElement>();
  const player = { ...shipStart };
  const camera = { x: 0, y: 0, scale: 1 };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let last = 0;
  let moveAngle = Math.PI / 2;
  let walking = false;
  let route: Point[] = [];
  let target: (typeof rooms)[number] | undefined;
  let entering: (typeof rooms)[number] | undefined;
  let entryTimer = 0;
  let pointer: { id: number; x: number; y: number; dx: number; dy: number; dragged: boolean } | undefined;

  const interact = () => {
    const room = nearbyStation(player);
    if (!room || entering || (target && route.length && target !== room)) return;
    route = [];
    entering = room;
    syncControls();
    if (reduceMotion.matches) {
      choose(room.destination);
      return;
    }
    entryTimer = window.setTimeout(() => choose(room.destination), 320);
  };
  interactButton.addEventListener('click', interact);

  const markers = rooms.map((room) => {
    const guide = createFacilityGuide(room.label, room.action, () => select(room));
    guide.button.dataset.destination = room.destination;
    stations.append(guide.button);
    return { room, ...guide };
  });

  function select(room: (typeof rooms)[number]) {
    if (entering) return;
    target = room;
    if (nearbyStation(player) === room) {
      interact();
      return;
    }
    route = routeToRoom(player, room);
    syncControls();
  }

  function syncControls() {
    const room = nearbyStation(player);
    const travelling = route.length && target !== room ? target : undefined;
    const label = entering ? `${entering.label} 입장 중`
      : travelling ? `${travelling.label}로 이동 중` : room ? `${room.action} 열기` : '방의 표식으로 이동';
    if (interactButton.textContent !== label) interactButton.textContent = label;
    interactButton.disabled = !room || Boolean(entering || travelling);
    stations.dataset.entering = String(Boolean(entering));
    for (const marker of markers) {
      marker.button.dataset.nearby = String(marker.room === room);
      marker.button.dataset.target = String(marker.room === target && route.length > 0);
    }
  }

  function followCamera(ease: number) {
    const mobile = portrait.matches;
    const scale = mobile
      ? Math.max(view.width / 382, view.height / 705)
      : Math.min(view.width / shipSize.width, view.height / shipSize.height);
    const zoom = scale * (entering ? 1.18 : 1);
    const focus = entering?.station ?? player;
    const x = mobile || entering ? view.width / 2 - focus.x * zoom : (view.width - shipSize.width * zoom) / 2;
    const y = mobile || entering ? view.height * .53 - focus.y * zoom : (view.height - shipSize.height * zoom) / 2;
    const fit = (offset: number, screen: number, source: number) =>
      screen >= source * zoom ? (screen - source * zoom) / 2 : clamp(offset, screen - source * zoom, 0);
    const nextX = camera.x + (fit(x, view.width, shipSize.width) - camera.x) * ease;
    const nextY = camera.y + (fit(y, view.height, shipSize.height) - camera.y) * ease;
    const nextScale = camera.scale + (zoom - camera.scale) * ease;
    const moved = Math.abs(nextX - camera.x) > .12 || Math.abs(nextY - camera.y) > .12 || Math.abs(nextScale - camera.scale) > .0002;
    if (moved || ease === 1) Object.assign(camera, { x: nextX, y: nextY, scale: nextScale });
    return moved;
  }

  function positionMarkers() {
    const mobile = portrait.matches;
    const { width: guideWidth, height: guideHeight } = edgeGuideSize;
    const guideHalfSize = { x: guideWidth / 2, y: guideHeight / 2 };
    const padding = 7;
    const left = guideWidth / 2 + padding;
    const right = view.width - left;
    const top = 75;
    const bottom = Math.max(top, view.minimapTop - guideHeight / 2 - padding);
    const labelInset = 42;
    const labelTop = 59;
    const labelBottom = Math.max(labelTop, view.minimapTop - 14);
    const cx = view.width / 2;
    const cy = (labelTop + labelBottom) / 2;
    const width = Math.max(1, cx - labelInset);
    const height = Math.max(1, (labelBottom - labelTop) / 2);
    const groups: Record<GuideEdge, { marker: (typeof markers)[number]; x: number; y: number }[]> = { top: [], right: [], bottom: [], left: [] };
    const labels: Point[] = [];
    for (const marker of markers) {
      const x = camera.x + marker.room.station.x * camera.scale;
      const y = camera.y + marker.room.station.y * camera.scale;
      if (!mobile || (x >= labelInset && x <= view.width - labelInset && y >= labelTop && y <= labelBottom)) {
        const label = { x, y: y - stationLabelLift };
        marker.place(label.x, label.y);
        if (mobile) labels.push(label);
        continue;
      }
      const dx = x - cx;
      const dy = y - cy;
      const horizontal = Math.abs(dx / width) >= Math.abs(dy / height);
      if (horizontal) {
        const edge = dx > 0 ? 'right' : 'left';
        groups[edge].push({ marker, x: edge === 'left' ? left : right, y: cy + dy * width / Math.abs(dx) });
      } else {
        const edge = dy > 0 ? 'bottom' : 'top';
        groups[edge].push({ marker, x: cx + dx * height / Math.abs(dy), y: edge === 'top' ? top : bottom });
      }
    }
    for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
      const group = groups[edge];
      if (!group.length) continue;
      const horizontal = edge === 'top' || edge === 'bottom';
      const axis = horizontal ? 'x' : 'y';
      const across = horizontal ? 'y' : 'x';
      const clearance = guideHalfSize[axis] + stationLabelHalfSize[axis] + 2;
      const blocked = labels
        .filter((label) => Math.abs(label[across] - group[0][across]) < guideHalfSize[across] + stationLabelHalfSize[across] + 2)
        .map((label) => label[axis]);
      const spacingOnEdge = guideHeight + padding;
      const min = horizontal ? left : Math.min(bottom, top + (groups.top.length ? spacingOnEdge : 0));
      const max = horizontal ? right : Math.max(min, bottom - (groups.bottom.length ? spacingOnEdge : 0));
      const spacing = Math.min(horizontal ? guideWidth + padding : spacingOnEdge, (max - min) / Math.max(1, group.length - 1));
      group.sort((a, b) => a[axis] - b[axis]);
      for (let index = 0; index < group.length; index++) {
        const point = group[index];
        const previous = group[index - 1];
        const start = previous ? previous[axis] + spacing : min;
        const end = max - (group.length - 1 - index) * spacing;
        point[axis] = positionAwayFromLabels(clamp(point[axis], start, end), start, end, blocked, clearance);
        point.marker.place(point.x, point.y, edge);
      }
    }
  }

  function drawMinimap() {
    const { width, height } = minimap;
    const scale = width / shipSize.width;
    mini.fillStyle = '#10191f';
    mini.fillRect(0, 0, width, height);
    if (backdrop.naturalWidth) {
      mini.globalAlpha = .33;
      mini.drawImage(backdrop, 0, 0, width, height);
      mini.globalAlpha = 1;
    }
    mini.fillStyle = '#e8ba6855';
    for (const { left, top, right, bottom } of shipFloors) mini.fillRect(left * scale, top * scale, (right - left) * scale, (bottom - top) * scale);
    mini.strokeStyle = '#eed49cad';
    mini.lineWidth = 1;
    mini.strokeRect(-camera.x / camera.scale * scale, -camera.y / camera.scale * scale,
      view.width / camera.scale * scale, view.height / camera.scale * scale);
    mini.font = 'bold 12px system-ui';
    mini.textAlign = 'center';
    mini.textBaseline = 'middle';
    for (const room of rooms) {
      const x = room.station.x * scale;
      const y = room.station.y * scale;
      mini.fillStyle = '#211812';
      mini.fillRect(x - 8, y - 8, 16, 16);
      mini.fillStyle = '#ffda90';
      mini.fillText(roomMarks[room.destination], x, y);
    }
    mini.fillStyle = '#fff8ed';
    mini.beginPath();
    mini.arc(player.x * scale, player.y * scale, 3.7, 0, Math.PI * 2);
    mini.fill();
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    view.width = bounds.width;
    view.height = bounds.height;
    view.minimapTop = minimap.getBoundingClientRect().top - bounds.top;
    view.density = Math.min(window.devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(view.width * view.density);
    canvas.height = Math.round(view.height * view.density);
    followCamera(1);
    draw(performance.now());
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  function drawDeckCaptain() {
    const { x, y } = deckCaptainFoot;
    const height = 86;
    const width = height * deckCaptain.naturalWidth / deckCaptain.naturalHeight;
    ctx.beginPath();
    ctx.ellipse(x, y, 27, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#170c13a8';
    ctx.fill();
    ctx.drawImage(deckCaptain, x - width / 2, y - height, width, height);
  }

  function drawPlayer(time: number) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(player.x, player.y, 20, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#100a08b5';
    ctx.fill();
    ctx.strokeStyle = '#ffe2aeb3';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    const pose = captainWalkPose(moveAngle, walking, time / 1000);
    const sheet = sheets.get(pose.key);
    if (sheet?.naturalWidth) {
      const size = captainFrameSize * 1.52;
      ctx.translate(Math.round(player.x), Math.round(player.y));
      ctx.scale(pose.flip ? -1 : 1, 1);
      ctx.drawImage(sheet, pose.frame * captainFrameSize, 0, captainFrameSize, captainFrameSize, -size / 2, -pose.foot * 1.52, size, size);
    }
    ctx.restore();
  }

  function draw(time: number) {
    ctx.setTransform(view.density, 0, 0, view.density, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a121b';
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.scale, camera.scale);
    if (backdrop.naturalWidth) ctx.drawImage(backdrop, 0, 0, shipSize.width, shipSize.height);
    const captainReady = Boolean(backdrop.naturalWidth && deckCaptain.naturalWidth && carpetPatch);
    if (captainReady && carpetPatch) ctx.drawImage(carpetPatch, deckCarpetOrigin.x, deckCarpetOrigin.y);
    if (route.length) {
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      for (const waypoint of route) ctx.lineTo(waypoint.x, waypoint.y);
      ctx.strokeStyle = '#ffe0a8b5';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 11]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (captainReady && player.y >= deckCaptainFoot.y) drawDeckCaptain();
    drawPlayer(time);
    if (captainReady && player.y < deckCaptainFoot.y) drawDeckCaptain();
    ctx.restore();
    positionMarkers();
    drawMinimap();
  }

  function resetInput() {
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = undefined;
    route = [];
    target = undefined;
  }

  function tick(time: number) {
    const dt = last ? Math.min(.045, (time - last) / 1000) : 0;
    const before = { ...player };
    if (!entering) {
      const input = pointer?.dragged ? { x: pointer.dx, y: pointer.dy } : keyboardInput();
      if (input.x || input.y) {
        route = [];
        target = undefined;
        moveOnShip(player, input, dt);
      } else if (route.length && stepOnShipRoute(player, route[0], dt)) {
        route.shift();
      }
    }
    const moving = player.x !== before.x || player.y !== before.y;
    if (moving) moveAngle = Math.atan2(player.y - before.y, player.x - before.x);
    const cameraMoved = followCamera(reduceMotion.matches ? 1 : 1 - Math.exp(-dt / .095));
    const redraw = moving || moving !== walking || cameraMoved || route.length;
    walking = moving;
    if (redraw) {
      draw(time);
      syncControls();
    }
    last = time;
    frame = requestAnimationFrame(tick);
  }

  const redrawOnLoad = () => { if (frame) draw(performance.now()); };
  backdrop.addEventListener('load', redrawOnLoad);
  deckCaptain.addEventListener('load', redrawOnLoad);
  deckCarpet.addEventListener('load', () => {
    carpetPatch = prepareCarpetPatch(deckCarpet);
    redrawOnLoad();
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer || entering) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, dragged: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    pointer.dx = (event.clientX - pointer.x) / 25;
    pointer.dy = (event.clientY - pointer.y) / 25;
    pointer.dragged ||= Math.hypot(pointer.dx, pointer.dy) > .26;
  });
  const stopPointer = (event: PointerEvent) => { if (pointer?.id === event.pointerId) pointer = undefined; };
  canvas.addEventListener('pointerup', stopPointer);
  canvas.addEventListener('pointercancel', stopPointer);
  canvas.addEventListener('lostpointercapture', stopPointer);

  return {
    show() {
      if (frame) return;
      if (!backdrop.src) {
        backdrop.src = deckUrl;
        deckCaptain.src = deckCaptainUrl;
        deckCarpet.src = deckCarpetUrl;
        for (const [key, url] of Object.entries(captainWalkSheets)) {
          const image = new Image();
          image.addEventListener('load', redrawOnLoad);
          image.src = url;
          sheets.set(key, image);
        }
      }
      last = 0;
      walking = false;
      resetInput();
      syncControls();
      resize();
      frame = requestAnimationFrame(tick);
    },
    hide() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (entryTimer) window.clearTimeout(entryTimer);
      entryTimer = 0;
      entering = undefined;
      resetInput();
    },
    resetInput, interact,
  };
}
