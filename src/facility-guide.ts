import signUrl from './assets/arrival/facility-sign.webp';

export type GuideEdge = 'top' | 'right' | 'bottom' | 'left';

export function createFacilityGuide(name: string, action: string, select: () => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'facility-guide';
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
    place(x: number, y: number, direction: number, edge?: GuideEdge) {
      const degrees = direction * 180 / Math.PI;
      const left = Math.abs(degrees) > 90;
      const tilt = left ? degrees - Math.sign(degrees) * 180 : degrees;
      button.style.setProperty('--x', `${Math.round(x)}px`);
      button.style.setProperty('--y', `${Math.round(y)}px`);
      button.style.setProperty('--guide-tilt', `${Math.round(tilt)}deg`);
      button.dataset.facing = left ? 'left' : 'right';
      button.dataset.slanted = String(Math.abs(tilt) > 24);
      if (edge) button.dataset.edge = edge;
      else delete button.dataset.edge;
    },
  };
}
