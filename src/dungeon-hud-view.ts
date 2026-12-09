import { sailorFor } from './dungeon-arena';
import { heroPortrait } from './dungeon-hero-art';
import { jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { statusNames, dungeonStepSeconds, type DungeonRun, type Fighter } from './game/dungeon/combat-state';
import { depthOf, jobs, skillFor, type RaidSkill } from './game/dungeon/raid-board';

export function hudButton(action: string, label: string, glyph: string, attrs = '') {
  return raidButton(action, `<span class="raid-hud-glyph" aria-hidden="true">${glyph}</span><span class="raid-hud-label">${label}</span>`,
    `class="raid-hud-command" aria-label="${label}" title="${label}" ${attrs}`);
}

function skillSlots(run: DungeonRun, fighter: Fighter) {
  const board = run.raid;
  const formationSlot = board?.formation.indexOf(fighter.crew) ?? -1;
  if (!board || formationSlot < 0) return '';
  const row = depthOf(formationSlot, 2);
  return board.skills.slice(row * 3, row * 3 + 3).flatMap((id, col) => {
    if (!id || skillFor(id).crew !== fighter.crew) return [];
    return [`<span class="raid-hud-skill" data-skill="${id}" data-column="${col}">
      ${skillIcon(id)}<span class="raid-hud-cooldown"></span></span>`];
  }).join('');
}

export function partyHudMarkup(run: DungeonRun) {
  return `<div class="raid-vitals" aria-label="아군 전투 상태">${run.party.map((fighter) =>
    `<section class="raid-vital" id="raid-vital-${fighter.crew}" data-job="${fighter.crew}">
      <span class="raid-vital-portrait">${heroPortrait(fighter.crew, true)}${jobMark(fighter.crew)}</span>
      <div class="raid-vital-main">
        <div class="raid-vital-name"><strong>${sailorFor(fighter.crew).name}</strong><span class="raid-health-value"></span></div>
        <progress class="raid-health-meter" aria-label="체력" max="${fighter.maxHp}" value="${fighter.hp}"></progress>
        <div class="raid-vital-status"><span class="raid-protection"></span><span class="raid-conditions"></span></div>
      </div>
      <div class="raid-hud-skills" aria-label="장착 스킬과 쿨타임">${skillSlots(run, fighter)}</div>
    </section>`).join('')}</div>`;
}

function setText(element: Element, value: string) {
  if (element.textContent !== value) element.textContent = value;
}

export function updatePartyHud(host: HTMLElement, run: DungeonRun) {
  for (const fighter of run.party) {
    const card = host.querySelector<HTMLElement>(`#raid-vital-${fighter.crew}`);
    if (!card) continue;
    const meter = card.querySelector('progress')!;
    if (meter.value !== fighter.hp) meter.value = fighter.hp;
    const health = `${fighter.hp}/${fighter.maxHp}`;
    setText(card.querySelector('.raid-health-value')!, health);
    const shield = card.querySelector<HTMLElement>('.raid-protection')!;
    shield.hidden = fighter.shield <= 0;
    shield.setAttribute('aria-label', `보호막 ${fighter.shield}`);
    setText(shield, `⬟ ${fighter.shield}`);
    const labels = Object.keys(fighter.statuses).map((status) => statusNames[status as keyof typeof statusNames]).filter(Boolean);
    setText(card.querySelector('.raid-conditions')!, fighter.hp <= 0 ? '쓰러짐' : labels.join(' · '));
    card.dataset.down = String(fighter.hp <= 0);
    for (const slot of card.querySelectorAll<HTMLElement>('.raid-hud-skill')) {
      const id = slot.dataset.skill as RaidSkill;
      const seconds = Math.max(0, ((run.raid?.cooldowns[id] ?? 0) - run.tick) * dungeonStepSeconds);
      const shown = seconds ? (seconds >= 1 ? String(Math.ceil(seconds)) : seconds.toFixed(1)) : '준비';
      slot.dataset.cooling = String(seconds > 0);
      const title = `${skillFor(id).name} · ${seconds ? shown + '초' : shown}`;
      if (slot.title !== title) slot.title = title;
      slot.setAttribute('aria-label', title);
      setText(slot.querySelector('.raid-hud-cooldown')!, shown);
    }
  }
}

export function rewardCards(ids: readonly RaidSkill[]) {
  return `<div class="raid-reward-content">
    <header><span class="raid-reward-emblem" aria-hidden="true">✦</span><h2 id="dungeon-reward-title">전리품 선택</h2></header>
    <div class="raid-reward-cards" style="--reward-count:${ids.length}">
      ${ids.map((id) => {
        const skill = skillFor(id);
        return raidButton(`reward-${id}`, `<span class="raid-reward-role">${jobMark(skill.crew)} ${jobs[skill.crew].job}</span>
          ${skillIcon(id)}<strong>${skill.name}</strong><small>${skill.sp} SP · ${skill.cooldown}초</small><span class="raid-reward-description">${skill.description}</span>`,
        `class="raid-reward-card" data-job="${skill.crew}"`);
      }).join('')}
    </div>
    ${raidButton('reward-later', '나중에', 'class="raid-quiet"')}
  </div>`;
}
