import { elementIcon } from './dungeon-hero-art';
import { pixelIcon } from './dungeon-icons';
import type { CrewId } from './game/dungeon/chapter';
import { cardFor, expeditionJobs, type CardId } from './game/dungeon/expedition-cards';

export function raidButton(action: string, label: string, attributes = '') {
  return `<button type="button" data-raid="${action}" ${attributes}>${label}</button>`;
}

export const jobMark = (crew: CrewId) => `<span class="raid-job-mark" data-job="${crew}">${pixelIcon(expeditionJobs[crew].icon)}</span>`;

export function skillIcon(id: CardId) {
  const card = cardFor(id);
  const element = card.kind !== 'link' && card.element;
  return `<span class="raid-skill-icon">${element ? `<img src="${elementIcon(element)}" alt="" draggable="false">` : pixelIcon(card.art)}</span>`;
}
