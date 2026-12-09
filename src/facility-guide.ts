import signUrl from './assets/arrival/facility-sign.webp';
import type { Point } from './game/stages';

export type GuideEdge = 'top' | 'right' | 'bottom' | 'left';
export const edgeGuideSize = { width: 118, height: 48 };

export function createFacilityGuide(name: string, action: string, select: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'facility-guide';
  button.style.setProperty('--edge-guide-width', `${edgeGuideSize.width}px`);
  button.style.setProperty('--edge-guide-height', `${edgeGuideSize.height}px`);
  button.setAttribute('aria-label', `${name} · ${action}`);
  button.addEventListener('click', select);

  const sign = document.createElement('img');
  sign.className = 'facility-guide-sign';
  sign.alt = '';
  sign.draggable = false;
  sign.src = signUrl;

  const label = document.createElement('span');
  label.className = 'facility-guide-name';
  label.textContent = name;
  button.append(sign, label);

  return {
    button,
    place(x: number, y: number, edge?: GuideEdge) {
      button.style.setProperty('--x', `${Math.round(x)}px`);
      button.style.setProperty('--y', `${Math.round(y)}px`);
      if (edge) button.dataset.edge = edge;
      else delete button.dataset.edge;
    },
  };
}

export function projectGuide({ x, y }: Point, { left, right, top, bottom }: {
  left: number; right: number; top: number; bottom: number;
}): Point & { edge?: GuideEdge } {
  if (x >= left && x <= right && y >= top && y <= bottom) return { x, y };
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const dx = x - cx;
  const dy = y - cy;
  const halfWidth = Math.max(1, (right - left) / 2);
  const halfHeight = Math.max(1, (bottom - top) / 2);
  if (Math.abs(dx / halfWidth) >= Math.abs(dy / halfHeight)) {
    return { x: dx > 0 ? right : left, y: cy + dy * halfWidth / Math.abs(dx), edge: dx > 0 ? 'right' : 'left' };
  }
  return { x: cx + dx * halfHeight / Math.abs(dy), y: dy > 0 ? bottom : top, edge: dy > 0 ? 'bottom' : 'top' };
}
