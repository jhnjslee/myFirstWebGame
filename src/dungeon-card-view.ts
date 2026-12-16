import { dungeonFeel } from './dungeon-feel';
import { jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { pixelIcon } from './dungeon-icons';
import { cardFor, type CardId } from './game/dungeon/expedition-cards';

interface CardOptions { selected?: boolean; count?: number; note?: string; index?: number; rank?: number; disabled?: boolean }
export const cardKind = { base: '기본', link: '연계', trait: '특성' };

export function cardFace(id: CardId, options: CardOptions = {}) {
  const card = cardFor(id);
  const { count, note, rank } = options;
  const mark = card.kind === 'base' ? jobMark(card.crew) : pixelIcon(card.kind === 'link' ? 'link' : 'spark');
  return `<span class="raid-card-seal">${mark}<b>${rank ? `+${rank}` : cardKind[card.kind]}</b></span>${skillIcon(id)}
    <strong>${card.name}</strong>${note || count !== undefined ? `<small>${note ?? `×${count}`}</small>` : ''}`;
}

export const cardTheme = (id: CardId) => {
  const card = cardFor(id);
  return card.kind === 'base' ? card.crew : card.kind;
};

export function gameCard(action: string, id: CardId, options: CardOptions = {}) {
  const index = options.index ?? 0;
  const attributes = `class="raid-game-card" data-job="${cardTheme(id)}" aria-pressed="${Boolean(options.selected)}"
    title="${cardFor(id).detail}" aria-label="${cardFor(id).name}${options.note ? ` · ${options.note}` : ''}" style="--card-index:${Math.min(index, 6)};--card-tilt:${[0, -3, 2, -2, 3][index % 5]}deg"
    ${action.startsWith('card-') ? 'draggable="true"' : ''} ${options.disabled ? 'disabled' : ''}`;
  return raidButton(action, cardFace(id, options), attributes);
}

export const boxCenter = (node: Element | null | undefined) => {
  if (!node) return;
  const { x, y, width, height } = node.getBoundingClientRect();
  return width && height ? { x: x + width / 2, y: y + height / 2 } : undefined;
};
type Center = NonNullable<ReturnType<typeof boxCenter>>;

export function createCardEffects(root: HTMLElement) {
  const running = new Set<Animation>();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function flight(id: CardId, from: Center | undefined, to: Center | undefined, kind: 'equip' | 'return' | 'reward' | 'result', duration = dungeonFeel.cardMs, delay = 0) {
    if (!from || !to || reduced.matches || running.size >= 10) return;
    const card = document.createElement('span');
    card.className = 'raid-game-card raid-flight';
    card.dataset.job = cardTheme(id);
    card.innerHTML = cardFace(id);
    card.style.left = `${from.x}px`;
    card.style.top = `${from.y}px`;
    root.append(card);
    const dx = to.x - from.x, dy = to.y - from.y;
    const animation = card.animate([
      { transform: 'translate(-50%, -55%) scale(1) rotate(-5deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * .7}px), calc(-50% + ${dy * .63 - 12}px)) scale(.84) rotate(4deg)`, opacity: .95, offset: .7 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${kind === 'return' ? '.5' : '.2'})`, opacity: 0 },
    ], { duration, delay, easing: 'cubic-bezier(.22,.78,.32,1)', fill: 'both' });
    running.add(animation);
    const release = () => { card.remove(); running.delete(animation); };
    void animation.finished.then(release, release);
  }

  function flash(target: Element | null | undefined, kind: 'equip' | 'reject' | 'result', duration = dungeonFeel.cardMs) {
    if (!target || reduced.matches) return;
    const color = kind === 'reject' ? '#f35b63' : kind === 'result' ? '#78e8df' : '#ffe2aa';
    target.animate([
      { filter: `brightness(1.6) drop-shadow(0 0 7px ${color})`, translate: kind === 'reject' ? '-3px' : '0 1px' },
      { filter: `drop-shadow(0 0 4px ${color})`, translate: kind === 'reject' ? '3px' : '0 -1px', offset: .4 },
      { filter: 'none', translate: 'none' },
    ], { duration, easing: 'ease-out' });
  }

  function skip() {
    const active = running.size > 0;
    for (const animation of running) animation.cancel();
    return active;
  }

  return { flight, flash, skip };
}
