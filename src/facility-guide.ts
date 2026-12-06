import signUrl from './assets/arrival/facility-sign.webp';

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
