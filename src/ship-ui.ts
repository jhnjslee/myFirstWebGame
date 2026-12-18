import { createFacilityGuide } from './facility-guide';
import { createShipNavigation, shipSize, type Destination } from './game/ship';
import type { Point } from './game/stages';
import { lobbyDefaults, type LobbyConfig, type LobbyFacility } from './lobby/config';
import { tracePolygon } from './lobby/geometry';
import { createLobbyRenderer } from './lobby/render';
import { catCell, catClips, createLobbyCat } from './lobby/cat';

interface ShipOptions {
  config?: LobbyConfig;
  compare?: () => boolean;
  showAll?: () => boolean;
  controlled?: () => string;
  inputAllowed?: () => boolean;
}

export function mountShip(canvas: HTMLCanvasElement, stations: HTMLElement, minimap: HTMLCanvasElement,
  keyboardInput: () => Point, choose: (destination: Destination) => void, options: ShipOptions = {}) {
  const config = options.config ?? lobbyDefaults;
  let nav = createShipNavigation(config);
  const ctx = canvas.getContext('2d')!;
  const mini = minimap.getContext('2d')!;
  const stage = canvas.parentElement!;
  const backdrop = stage.querySelector<HTMLImageElement>('#ship-backdrop')!;
  const hint = stage.querySelector<HTMLElement>('#ship-interaction')!;
  const sheets = new Map<string, HTMLImageElement>();
  const player = { ...config.navigation.start };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let last = 0;
  let sceneStart = 0;
  let cat = createLobbyCat(0);
  let lastCatFrame = '';
  let route: Point[] = [];
  let target: LobbyFacility | undefined;
  let selectedAt = -Infinity;
  let entering = false;
  let entryTimer = 0;
  let pointer: { id: number; x: number; y: number; dx: number; dy: number; dragged: boolean } | undefined;
  const renderer = createLobbyRenderer(ctx, () => { if (frame) draw(performance.now()); });
  const controlled = () => options.controlled?.() ?? 'cat';
  const inputAllowed = () => options.inputAllowed?.() ?? true;

  function interact() {
    if (!inputAllowed()) return;
    cat.noteInput(performance.now());
    const room = nav.nearbyStation(player);
    if (!room || entering || (target && route.length && target !== room)) return;
    route = [];
    entering = true;
    syncMarkers();
    const destination = room.destination as Destination;
    if (reduceMotion.matches) choose(destination);
    else entryTimer = window.setTimeout(() => choose(destination), 160);
  }

  let markers: { room: LobbyFacility; button: HTMLButtonElement }[] = [];
  function refreshMarkers() {
    stations.replaceChildren();
    markers = config.facilities.map((room) => {
      const button = createFacilityGuide(room.label, room.action, room.icon, () => select(room));
      button.style.touchAction = 'manipulation';
      button.dataset.destination = room.destination;
      button.style.left = String(room.click.x / shipSize.width * 100) + '%';
      button.style.top = String(room.click.y / shipSize.height * 100) + '%';
      button.style.width = String(room.width / shipSize.width * 100) + '%';
      button.style.height = String(room.height / shipSize.height * 100) + '%';
      stations.append(button);
      return { room, button };
    });
  }
  refreshMarkers();

  function select(room: LobbyFacility) {
    if (!inputAllowed()) return;
    const now = performance.now();
    if (target === room && now - selectedAt <= 400) {
      window.clearTimeout(entryTimer);
      route = [];
      target = undefined;
      entering = true;
      choose(room.destination as Destination);
      return;
    }
    if (entering) return;
    selectedAt = now;
    cat.noteInput(now);
    target = room;
    if (nav.nearbyStation(player) === room) {
      interact();
      return;
    }
    route = nav.routeToRoom(player, room);
    canvas.focus({ preventScroll: true });
    syncMarkers();
  }

  function syncMarkers() {
    const room = nav.nearbyStation(player);
    stations.dataset.entering = String(entering);
    for (const marker of markers) {
      marker.button.dataset.nearby = String(marker.room === room);
      marker.button.dataset.target = String(marker.room === target && route.length > 0);
    }
    const actor = config.characters.actors.find(entry => entry.visible
      && (options.showAll?.() || !config.characters.hideControlled || entry.crew !== controlled())
      && Math.hypot(entry.position.x - player.x, entry.position.y - player.y) <= entry.radius);
    hint.hidden = (!room && !actor) || entering || !inputAllowed();
    hint.textContent = room ? 'E / 탭 · ' + room.label + ' 들어가기' : actor ? actor.label + ' · ' + actor.activity : '';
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
    mini.save();
    mini.scale(scale, height / shipSize.height);
    for (const { points } of config.navigation.floors) {
      tracePolygon(mini, points);
      mini.fill();
    }
    mini.strokeStyle = '#e8ba6855';
    for (const { points, halfWidth } of config.navigation.stairs) {
      if (!points.length) continue;
      mini.lineWidth = halfWidth * 2;
      mini.beginPath();
      mini.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) mini.lineTo(point.x, point.y);
      mini.stroke();
    }
    mini.restore();
    for (const { station } of config.facilities) {
      mini.fillStyle = '#ffda90';
      mini.fillRect(station.x * scale - 2, station.y * scale - 2, 4, 4);
    }
    mini.fillStyle = '#fff8ed';
    mini.beginPath();
    mini.arc(player.x * scale, player.y * scale, 3.7, 0, Math.PI * 2);
    mini.fill();
  }

  function drawPlayer(time: number) {
    if (route.length) {
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      for (const waypoint of route) ctx.lineTo(waypoint.x, waypoint.y);
      ctx.strokeStyle = '#ffe0a8b5';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(player.x, player.y, 14, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#100a08b5';
    ctx.fill();
    const pose = cat.sample(time, !reduceMotion.matches);
    const sheet = sheets.get(pose.url);
    if (sheet?.naturalWidth === catCell * (pose.first + pose.count) && sheet.naturalHeight === catCell) {
      const size = 58;
      ctx.translate(Math.round(player.x), Math.round(player.y));
      ctx.drawImage(sheet, pose.index * catCell, 0, catCell, catCell, -size / 2, -pose.ground * size / catCell, size, size);
    }
    ctx.restore();
    if (canvas.dataset.catPose !== pose.pose) canvas.dataset.catPose = pose.pose;
    if (canvas.dataset.catFrame !== String(pose.index)) canvas.dataset.catFrame = String(pose.index);
  }

  function draw(time: number) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    renderer.render(config, Math.max(0, time - sceneStart), controlled(), player,
      () => drawPlayer(time), options.compare?.() ? backdrop : undefined,
      options.showAll?.() ?? false, !reduceMotion.matches);
    drawMinimap();
  }

  function resetInput() {
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = undefined;
    route = [];
    target = undefined;
    if (frame) {
      syncMarkers();
      draw(performance.now());
    }
  }

  function tick(time: number) {
    const dt = last ? Math.min(.045, (time - last) / 1000) : 0;
    const before = { ...player };
    let inputActive = false;
    const hadRoute = route.length > 0;
    if (!entering && inputAllowed()) {
      const input = pointer?.dragged ? { x: pointer.dx, y: pointer.dy } : keyboardInput();
      inputActive = Boolean(input.x || input.y || pointer);
      if (input.x || input.y) {
        route = [];
        target = undefined;
        nav.moveOnShip(player, input, dt);
      } else if (route.length && nav.stepOnShipRoute(player, route[0], dt)) {
        route.shift();
        if (target && !route.length && target === nav.nearbyStation(player)) interact();
      }
    }
    const dx = player.x - before.x;
    const dy = player.y - before.y;
    cat.update(time, dx, dy, inputActive);
    const pose = cat.sample(time, !reduceMotion.matches);
    const signature = pose.pose + ':' + pose.index;
    const animated = !reduceMotion.matches && (config.characters.actors.some(actor => actor.visible && actor.frames > 1)
      || config.environment.objects.some(object => object.enabled));
    if (dx || dy || hadRoute || signature !== lastCatFrame || animated) draw(time);
    if (dx || dy || hadRoute) syncMarkers();
    lastCatFrame = signature;
    last = time;
    frame = requestAnimationFrame(tick);
  }

  const redrawOnLoad = () => { if (frame) draw(performance.now()); };
  backdrop.addEventListener('load', redrawOnLoad);
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer || entering || !inputAllowed()) return;
    cat.noteInput(performance.now());
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, dragged: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    pointer.dx = (event.clientX - pointer.x) / 25;
    pointer.dy = (event.clientY - pointer.y) / 25;
    pointer.dragged ||= Math.hypot(pointer.dx, pointer.dy) > .26;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (pointer?.id !== event.pointerId) return;
    if (!pointer.dragged) {
      const bounds = canvas.getBoundingClientRect();
      const point = {
        x: (event.clientX - bounds.left) * shipSize.width / bounds.width,
        y: (event.clientY - bounds.top) * shipSize.height / bounds.height,
      };
      route = nav.routeOnShip(player, point);
      target = undefined;
      syncMarkers();
    }
    pointer = undefined;
  });
  const stopPointer = (event: PointerEvent) => { if (pointer?.id === event.pointerId) pointer = undefined; };
  canvas.addEventListener('pointercancel', stopPointer);
  canvas.addEventListener('lostpointercapture', stopPointer);

  return {
    show() {
      if (frame) return;
      if (!sheets.size) {
        for (const { url } of Object.values(catClips)) {
          const image = new Image();
          image.addEventListener('load', redrawOnLoad);
          image.src = url;
          sheets.set(url, image);
        }
      }
      last = 0;
      sceneStart = performance.now();
      cat = createLobbyCat(sceneStart);
      lastCatFrame = '';
      resetInput();
      syncMarkers();
      draw(performance.now());
      frame = requestAnimationFrame(tick);
    },
    hide() {
      cancelAnimationFrame(frame);
      frame = 0;
      window.clearTimeout(entryTimer);
      entering = false;
      resetInput();
    },
    resetInput,
    interact,
    refresh(resetPosition = false) {
      nav = createShipNavigation(config);
      if (resetPosition || !nav.walkableOnShip(player.x, player.y)) Object.assign(player, config.navigation.start);
      if (resetPosition) cat = createLobbyCat(performance.now());
      resetInput();
      refreshMarkers();
      syncMarkers();
      draw(performance.now());
    },
  };
}
