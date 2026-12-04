import deckUrl from './assets/arrival/deck.webp';
import { captainFrameSize, captainWalkPose, captainWalkSheets } from './game/captain-art';
import { moveOnShip, nearbyStation, rooms, routeToRoom, shipSize, shipStart, shipWalkingSpeed, type Destination } from './game/ship';
import type { Point } from './game/stages';

export function mountShip(canvas: HTMLCanvasElement, stations: HTMLElement, interactButton: HTMLButtonElement,
  keyboardInput: () => Point, choose: (destination: Destination) => void) {
  const ctx = canvas.getContext('2d')!;
  const backdrop = new Image();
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
    if (!room || entering) return;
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
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'deck-station';
    button.dataset.destination = room.destination;
    button.setAttribute('aria-label', `${room.label} · ${room.action}`);
    button.textContent = room.label;
    button.style.setProperty('--x', `${room.station.x / shipSize.width * 100}%`);
    button.style.setProperty('--y', `${room.station.y / shipSize.height * 100}%`);
    button.addEventListener('click', () => select(room));
    stations.append(button);
    return { room, button };
  });

  function select(room: (typeof rooms)[number]) {
    if (entering) return;
    if (nearbyStation(player) === room) {
      interact();
      return;
    }
    target = room;
    route = routeToRoom(player, room);
    syncControls();
  }

  function syncControls() {
    const room = nearbyStation(player);
    const label = entering ? `${entering.label} 입장 중` : room ? `${room.action} 열기` : target && route.length ? `${target.label}로 이동 중` : '방의 표식으로 이동';
    if (interactButton.textContent !== label) interactButton.textContent = label;
    interactButton.disabled = !room || Boolean(entering);
    stations.dataset.entering = String(Boolean(entering));
    for (const marker of markers) {
      marker.button.dataset.nearby = String(marker.room === room);
      marker.button.dataset.target = String(marker.room === target && route.length > 0);
    }
  }

  function draw(time: number) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a121b';
    ctx.fillRect(0, 0, shipSize.width, shipSize.height);
    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.scale, camera.scale);
    if (backdrop.naturalWidth) ctx.drawImage(backdrop, 0, 0, shipSize.width, shipSize.height);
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
    ctx.beginPath();
    ctx.ellipse(player.x, player.y, 20, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#100a08b5';
    ctx.fill();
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

  function resetInput() {
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = undefined;
    route = [];
    target = undefined;
  }

  function tick(time: number) {
    const dt = last ? Math.min(.045, (time - last) / 1000) : 0;
    const before = { ...player };
    const steering = keyboardInput();
    let input = entering ? { x: 0, y: 0 } : pointer?.dragged ? { x: pointer.dx, y: pointer.dy } : steering;
    if (input.x || input.y) {
      route = [];
      target = undefined;
    } else if (route.length) {
      const dx = route[0].x - player.x;
      const dy = route[0].y - player.y;
      const remaining = Math.hypot(dx, dy);
      if (remaining < 2) route.shift();
      else {
        const distance = Math.max(remaining, shipWalkingSpeed * dt);
        input = { x: dx / distance, y: dy / distance };
      }
    }
    if (input.x || input.y) {
      moveAngle = Math.atan2(input.y, input.x);
      moveOnShip(player, input, dt);
    }
    const moving = player.x !== before.x || player.y !== before.y;
    if (entering) {
      const scale = 1.32;
      const ease = 1 - Math.exp(-dt / .14);
      const focus = entering.station;
      const x = Math.max(shipSize.width * (1 - scale), Math.min(0, shipSize.width / 2 - focus.x * scale));
      const y = Math.max(shipSize.height * (1 - scale), Math.min(0, shipSize.height / 2 - focus.y * scale));
      camera.x += (x - camera.x) * ease;
      camera.y += (y - camera.y) * ease;
      camera.scale += (scale - camera.scale) * ease;
    }
    const redraw = moving || moving !== walking || entering || route.length;
    walking = moving;
    if (redraw) {
      draw(time);
      syncControls();
    }
    last = time;
    frame = requestAnimationFrame(tick);
  }

  backdrop.addEventListener('load', () => { if (frame) draw(performance.now()); });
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
        for (const [key, url] of Object.entries(captainWalkSheets)) {
          const image = new Image();
          image.addEventListener('load', () => { if (frame) draw(performance.now()); });
          image.src = url;
          sheets.set(key, image);
        }
      }
      last = 0;
      walking = false;
      resetInput();
      Object.assign(camera, { x: 0, y: 0, scale: 1 });
      syncControls();
      draw(0);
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
