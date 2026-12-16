import './pirate-ui.css';
import { onTypographyChange, typographyLabel } from './typography';

export function syncPirateSlider(input: HTMLInputElement) {
  const slider = input.closest<HTMLElement>('.pirate-slider');
  if (!slider) return;
  const min = input.min === '' ? 0 : Number(input.min);
  const max = input.max === '' ? 100 : Number(input.max);
  const fraction = max > min ? Math.max(0, Math.min(1, (input.valueAsNumber - min) / (max - min))) : 0;
  slider.style.setProperty('--pirate-slider-fill', `${fraction * 100}%`);
}

export function preparePirateSliders(root: ParentNode) {
  for (const input of root.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
    if (!input.closest('.pirate-slider')) {
      const slider = document.createElement('span');
      slider.className = 'pirate-slider';
      input.before(slider);
      slider.append(input);
    }
    syncPirateSlider(input);
  }
}

export function mountPirateUi(root: HTMLElement) {
  preparePirateSliders(root);
  const facilities = root.querySelector('#expedition-hub');
  if (facilities) {
    new MutationObserver(() => preparePirateSliders(facilities)).observe(facilities, { childList: true });
  }
  function updateSlider(event: Event) {
    if (event.target instanceof HTMLInputElement && event.target.type === 'range') syncPirateSlider(event.target);
  }
  root.addEventListener('input', updateSlider);
  root.addEventListener('change', updateSlider);

  const tooltip = document.createElement('div');
  tooltip.id = 'pirate-tooltip';
  tooltip.className = 'pirate-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  document.body.append(tooltip);
  const candidates = '.raid-game-card[title], [data-skill-slot][title], .voy-slot[title], [data-pirate-tooltip][title]';
  let active: { target: HTMLElement; title: string; describedBy: string | null } | undefined;

  const removal = new MutationObserver(() => {
    const target = active?.target;
    if (target && (!target.isConnected || target.closest('[hidden], dialog:not([open])'))) close();
  });

  function close() {
    if (!active) return;
    const { target, title, describedBy } = active;
    if (!target.hasAttribute('title')) target.title = title;
    if (describedBy === null) target.removeAttribute('aria-describedby');
    else target.setAttribute('aria-describedby', describedBy);
    active = undefined;
    removal.disconnect();
    tooltip.hidden = true;
    document.body.append(tooltip);
  }

  function place() {
    if (!active) return;
    tooltip.textContent = typographyLabel(active.title);
    const rect = active.target.getBoundingClientRect();
    const top = rect.bottom + tooltip.offsetHeight + 8 <= window.innerHeight ? rect.bottom + 5 : rect.top - tooltip.offsetHeight - 5;
    tooltip.style.top = `${Math.max(4, Math.round(top))}px`;
    tooltip.style.left = `${Math.max(4, Math.round(Math.min(rect.left, window.innerWidth - tooltip.offsetWidth - 4)))}px`;
  }

  function open(event: Event) {
    const source = event.target;
    if (!(source instanceof Element) || active?.target.contains(source)) return;
    if (event instanceof PointerEvent && event.pointerType === 'touch') return;
    if (event.type === 'focusin' && !source.matches(':focus-visible')) return;
    const target = source.closest<HTMLElement>(candidates);
    if (!target?.title.trim()) return;
    close();
    active = { target, title: target.title, describedBy: target.getAttribute('aria-describedby') };
    target.removeAttribute('title');
    target.setAttribute('aria-describedby', [active.describedBy, tooltip.id].filter(Boolean).join(' '));
    (target.closest('dialog:modal') ?? document.body).append(tooltip);
    tooltip.hidden = false;
    place();
    removal.observe(target.closest('[data-screen]') ?? root, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'],
    });
  }

  function leave(event: MouseEvent | FocusEvent) {
    if (active && event.target instanceof Node && active.target.contains(event.target)
      && (!(event.relatedTarget instanceof Node) || !active.target.contains(event.relatedTarget))) close();
  }

  root.addEventListener('pointerover', open);
  root.addEventListener('pointerout', leave);
  root.addEventListener('focusin', open);
  root.addEventListener('focusout', leave);
  root.addEventListener('pointerdown', close);
  root.addEventListener('click', close, { capture: true });
  window.addEventListener('resize', close);
  window.addEventListener('scroll', close, true);
  onTypographyChange(place);
}
