import { explorationCellSize } from './game/exploration';
import { stageOneRegions } from './game/stage-one/layout';
import { clamp, type Point } from './game/stages';
import type { Run } from './game/survival';

const currentColors = ['#628157', '#bc975b', '#92968b', '#4b8da3'];
const visitedColors = ['#304731', '#66563a', '#4d524e', '#223f51'];
const unexplored = '#08090b';

export function showBattleMap(overlay: HTMLElement, run: Run, close: () => void) {
  overlay.innerHTML = `<section class="battle-map-panel">
    <header class="battle-map-heading"><h2 id="overlay-title">전장 지도</h2><button type="button" data-close-map aria-label="닫기" aria-keyshortcuts="M Escape"></button></header>
    <canvas class="battle-chart" tabindex="0" data-menu-scroll aria-label="전장 지도. 방향키나 끌기로 둘러볼 수 있습니다."></canvas>
    <footer class="battle-map-controls">
      <div class="battle-map-legend"><span>현재 시야</span><span>탐색 완료</span><span>미탐색</span></div>
      <div class="battle-map-tools" role="group" aria-label="지도 보기">
        <button type="button" data-chart="zoom-out" aria-label="축소">−</button>
        <button type="button" data-chart="zoom-in" aria-label="확대">+</button>
        <button type="button" data-chart="full">전체</button>
        <button type="button" data-chart="player">내 위치</button>
      </div>
    </footer>
  </section>`;

  const canvas = overlay.querySelector<HTMLCanvasElement>('.battle-chart')!;
  const context = canvas.getContext('2d')!;
  const center = { x: run.player.x, y: run.player.y };
  const finite = Boolean(run.world?.stageOne || run.stage.kind === 'boss');
  const cellSize = explorationCellSize;
  const detailSize = cellSize / 2;
  let width = 1;
  let height = 1;
  let density = 1;
  let scale = 0;
  let pointer: { id: number; x: number; y: number } | undefined;

  function worldBounds() {
    if (finite) return { left: 0, top: 0, right: run.stage.width, bottom: run.stage.height };
    let left = run.player.x - 640, top = run.player.y - 640, right = run.player.x + 640, bottom = run.player.y + 640;
    for (const { x, y } of run.exploration.cells.values()) {
      left = Math.min(left, x - 192);
      top = Math.min(top, y - 192);
      right = Math.max(right, x + cellSize + 192);
      bottom = Math.max(bottom, y + cellSize + 192);
    }
    return { left, top, right, bottom };
  }

  const bounds = worldBounds();
  const fit = () => Math.min((width - 20) / (bounds.right - bounds.left), (height - 20) / (bounds.bottom - bounds.top));
  const focusScale = () => Math.max(fit(), Math.min(.55, Math.max(width, height) / 2000));
  const project = (x: number, y: number): Point => ({ x: (x - center.x) * scale + width / 2, y: (y - center.y) * scale + height / 2 });

  function draw() {
    center.x = clamp(center.x, bounds.left, bounds.right);
    center.y = clamp(center.y, bounds.top, bounds.bottom);
    context.setTransform(density, 0, 0, density, 0, 0);
    context.fillStyle = unexplored;
    context.fillRect(0, 0, width, height);

    for (const { x, y, ground } of run.exploration.cells.values()) {
      const pos = project(x, y);
      if (pos.x >= width || pos.y >= height || pos.x + cellSize * scale <= 0 || pos.y + cellSize * scale <= 0) continue;
      const colors = run.exploration.visible({ x: x + cellSize / 2, y: y + cellSize / 2 }) ? currentColors : visitedColors;
      ground.forEach((kind, index) => {
        context.fillStyle = colors[kind];
        const left = Math.round(pos.x + (index % 2) * detailSize * scale);
        const right = Math.round(pos.x + (index % 2 + 1) * detailSize * scale);
        const top = Math.round(pos.y + Math.floor(index / 2) * detailSize * scale);
        const bottom = Math.round(pos.y + (Math.floor(index / 2) + 1) * detailSize * scale);
        context.fillRect(left, top, right - left, bottom - top);
      });
    }

    if (finite) {
      const { x, y } = project(bounds.left, bounds.top);
      context.strokeStyle = '#ad956255';
      context.strokeRect(x, y, run.stage.width * scale, run.stage.height * scale);
    }

    if (run.world?.stageOne && scale > .095) {
      context.font = '700 12px Galmuri11, sans-serif';
      context.textAlign = 'center';
      context.fillStyle = '#fff0c0';
      context.strokeStyle = '#0e110e';
      context.lineWidth = 3;
      for (const region of Object.values(stageOneRegions)) {
        if (!run.exploration.seen(region.center)) continue;
        const pos = project(region.center.x, region.center.y);
        context.strokeText(region.name, pos.x, pos.y - 9);
        context.fillText(region.name, pos.x, pos.y - 9);
      }
    }

    const player = project(run.player.x, run.player.y);
    context.beginPath();
    context.arc(player.x, player.y, scale < .025 ? 3 : 4.5, 0, Math.PI * 2);
    context.fillStyle = '#fff3cd';
    context.lineWidth = 2;
    context.strokeStyle = '#17130c';
    context.fill();
    context.stroke();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) return;
    width = rect.width;
    height = rect.height;
    density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    scale = scale ? clamp(scale, fit(), .8) : focusScale();
    draw();
  }

  function zoom(factor: number, x = width / 2, y = height / 2) {
    const next = clamp(scale * factor, fit(), .8);
    const change = 1 / scale - 1 / next;
    center.x += (x - width / 2) * change;
    center.y += (y - height / 2) * change;
    scale = next;
    draw();
  }

  overlay.querySelector('[data-close-map]')?.addEventListener('click', close);
  for (const button of overlay.querySelectorAll<HTMLButtonElement>('[data-chart]')) {
    button.addEventListener('click', () => {
      const action = button.dataset.chart;
      if (action === 'zoom-in' || action === 'zoom-out') {
        zoom(action === 'zoom-in' ? 1.4 : 1 / 1.4);
        return;
      }
      if (action === 'full') {
        center.x = (bounds.left + bounds.right) / 2;
        center.y = (bounds.top + bounds.bottom) / 2;
        scale = fit();
      } else {
        Object.assign(center, { x: run.player.x, y: run.player.y });
        scale = focusScale();
      }
      draw();
    });
  }

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoom(event.deltaY > 0 ? 1 / 1.15 : 1.15, event.offsetX, event.offsetY);
  }, { passive: false });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    center.x += (pointer.x - event.clientX) / scale;
    center.y += (pointer.y - event.clientY) / scale;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    draw();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(event, (release) => { if (pointer?.id === release.pointerId) pointer = undefined; });
  }
  canvas.addEventListener('keydown', (event) => {
    const moves: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = moves[event.code];
    if (!direction) return;
    event.preventDefault();
    center.x += direction[0] * 42 / scale;
    center.y += direction[1] * 42 / scale;
    draw();
  });

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  canvas.focus({ preventScroll: true });
  return () => observer.disconnect();
}
