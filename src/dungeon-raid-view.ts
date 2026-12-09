import { sailorFor } from './dungeon-arena';
import { elementIcon, heroPortrait } from './dungeon-hero-art';
import { crewStats, type CrewId } from './game/dungeon/chapter';
import { availableSkill, crewInRow, depthOf, depthRows, floorPoint, jobs, rowSP, skillFor, slotIssue,
  type RaidBoard, type RaidSkill } from './game/dungeon/raid-board';

export type Pick = { crew: CrewId } | { skill: RaidSkill; slot?: number };

export function raidButton(action: string, label: string, attrs = '') {
  return `<button type="button" data-raid="${action}" ${attrs}>${label}</button>`;
}

function point(column: number, row: number) {
  const { x, y } = floorPoint(column, row);
  return `${x * 1600},${y * 900}`;
}

function position(column: number, row: number) {
  const { x, y } = floorPoint(column, row);
  return `--x:${x * 100}%;--y:${y * 100}%`;
}

export function skillIcon(id: RaidSkill) {
  const skill = skillFor(id);
  return skill.crew === 'wanderer'
    ? `<img class="raid-skill-icon" src="${elementIcon(skill.element)}" alt="" draggable="false">`
    : `<span class="raid-skill-icon" data-element="${skill.element}" aria-hidden="true">${skill.glyph}</span>`;
}

export function floorMarkup(board: RaidBoard, pick: Pick | undefined, targetRow: number, down: readonly CrewId[]) {
  const polygons: string[] = [];
  const cells: string[] = [];
  const rowNotes: string[] = [];
  for (const row of depthRows) {
    for (const [offset, columns] of [[0, 2], [2.55, 3]]) {
      for (let col = 0; col < columns; col++) {
        const formation = columns === 2;
        const index = row * columns + col;
        const crew = formation ? board.formation[index] : null;
        const skill = formation ? null : board.skills[index];
        const mismatch = skill && !crewInRow(board, skillFor(skill).crew, row);
        const prospective = !formation && pick && 'skill' in pick;
        const blocked = prospective && Boolean(slotIssue(board, pick.skill, index, pick.slot));
        const matched = prospective && crewInRow(board, skillFor(pick.skill).crew, row);
        const x = offset + col;
        const quad = [point(x, row), point(x + 1, row), point(x + 1, row + 1), point(x, row + 1)];
        polygons.push(`<polygon points="${quad.join(' ')}" data-row="${row}" data-selected="${targetRow === row}" data-blocked="${blocked}" data-fit="${matched && !blocked}"/>`);
        const cellLabel = formation ? `${row + 1}행 ${col ? '전열' : '후열'}` : `${row + 1}행 스킬 ${col + 1}`;
        const itemLabel = crew ? sailorFor(crew).name : skill ? skillFor(skill).name : '빈 칸';
        const aria = `${cellLabel} · ${itemLabel}${mismatch ? ' · 같은 행에 사용자 없음' : ''}${blocked ? ' · SP 부족' : ''}`;
        const draggable = crew ? `data-drag-crew="${crew}"` : skill ? `data-drag-skill="${skill}" data-from="${index}"` : '';
        cells.push(raidButton(`${formation ? 'crew-slot' : 'skill-slot'}-${index}`,
          crew ? heroPortrait(crew, true) : skill ? `${skillIcon(skill)}<small>${skillFor(skill).sp}</small>` : '<span class="raid-empty" aria-hidden="true">·</span>',
          `class="raid-slot" style="${position(x + .5, row + .5)}" aria-label="${aria}" title="${aria}" data-empty="${!crew && !skill}" data-inactive="${Boolean(mismatch || crew && down.includes(crew))}" ${draggable}`));
      }
    }
    polygons.push(`<line x1="${floorPoint(2.03, row + .5).x * 1600}" x2="${floorPoint(2.52, row + .5).x * 1600}" y1="${floorPoint(2, row + .5).y * 900}" y2="${floorPoint(2, row + .5).y * 900}" data-selected="${row === targetRow}"/>`);
    rowNotes.push(`<span class="raid-sp" style="${position(5.88, row + .5)}" aria-label="${row + 1}행 SP ${rowSP(board, row)} / ${board.rowLimits[row]}"><strong>${rowSP(board, row)}/${board.rowLimits[row]}</strong><small>SP</small></span>`);
  }
  return `<svg class="raid-floor-lines" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">${polygons.join('')}</svg>
    <span class="raid-rank" style="${position(.5, -.22)}">후열</span><span class="raid-rank" style="${position(1.5, -.22)}">전열</span>
    <span class="raid-rank" style="${position(4.05, -.22)}">공용 스킬</span>${cells.join('')}${rowNotes.join('')}`;
}

export function crewDetail(crew: CrewId) {
  const stats = crewStats[crew];
  const { job, role, theme } = jobs[crew];
  return `<strong>${sailorFor(crew).name} <span>${job}</span></strong><small>${role} · ${theme}</small>
    <small>체력 ${stats.hp} · 공격 ${stats.damage} · 방어 ${stats.armor}</small>`;
}

export function skillDetail(id: RaidSkill) {
  const skill = skillFor(id);
  return `<strong>${skill.name} <span>${jobs[skill.crew].job}</span></strong><small>${skill.sp} SP · 사거리 ${Math.round(skill.reach * 100)}% · ${skill.cooldown}초</small>
    <small>${skill.description}</small>`;
}

export function crewCard(id: CrewId, selected: boolean, placed: boolean, disabled = false) {
  return raidButton(`crew-${id}`, `${heroPortrait(id, true)}<span><strong>${sailorFor(id).name}</strong><small>${jobs[id].job}</small></span>`,
    `class="raid-card raid-crew" data-drag-crew="${id}" aria-pressed="${selected}" data-placed="${placed}" ${disabled ? 'disabled' : ''}`);
}

export function skillCard(board: RaidBoard, id: RaidSkill, selected = false) {
  const skill = skillFor(id);
  const available = availableSkill(board, id);
  return raidButton(`skill-${id}`, `${skillIcon(id)}<span><strong>${skill.name}</strong><small>${skill.sp} SP · ${available}장</small></span>`,
    `class="raid-card" data-drag-skill="${id}" aria-pressed="${selected}" ${available <= 0 ? 'disabled' : ''}`);
}

export const activeDepth = (pick: Pick | undefined, board: RaidBoard) => {
  if (!pick) return -1;
  const crew = 'crew' in pick ? pick.crew : skillFor(pick.skill).crew;
  const slot = board.formation.indexOf(crew);
  return slot < 0 ? -1 : depthOf(slot, 2);
};
