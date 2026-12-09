import { sailorFor } from './dungeon-arena';
import { elementIcon, heroPortrait } from './dungeon-hero-art';
import { dungeonPointStyle } from './dungeon-projection';
import { crewStats, type CrewId } from './game/dungeon/chapter';
import { dungeonDepthWeight } from './game/dungeon/combat-state';
import type { FieldPoint } from './game/dungeon/formation';
import { availableSkill, crewInRow, depthOf, depthRows, floorPoint, jobs, rowSP, skillFor, slotIssue,
  type RaidBoard, type RaidSkill } from './game/dungeon/raid-board';

export type Pick = { crew: CrewId } | { skill: RaidSkill; slot?: number };

const jobGlyph = { captain: '⚔', wanderer: '◈', diva: '✚', giant: '✷' } as const;

export function raidButton(action: string, label: string, attrs = '') {
  return `<button type="button" data-raid="${action}" ${attrs}>${label}</button>`;
}

export function jobMark(crew: CrewId) {
  return `<span class="raid-job-mark" data-job="${crew}" aria-hidden="true">${jobGlyph[crew]}</span>`;
}

function svgPoint({ x, y }: FieldPoint) {
  return `${(x * 1600).toFixed(2)},${(y * 900).toFixed(2)}`;
}

function tilePoint(column: number, row: number) {
  return svgPoint(floorPoint(column, row));
}

function position(column: number, row: number) {
  return dungeonPointStyle(floorPoint(column, row));
}

const skillColumn = (column: number) => 2.43 + column * .78;

export function skillIcon(id: RaidSkill) {
  const skill = skillFor(id);
  const glyph = skill.crew === 'wanderer' ? `<img src="${elementIcon(skill.element)}" alt="" draggable="false">` : skill.glyph;
  return `<span class="raid-skill-icon" data-job="${skill.crew}" aria-hidden="true">${glyph}</span>`;
}

// Mirrors the existing move/swap for a read-only preview, including both rows in a swap.
export function previewSkillSP(board: RaidBoard, id: RaidSkill, slot: number, from?: number) {
  const skills = [...board.skills];
  if (from !== undefined) skills[from] = skills[slot];
  skills[slot] = id;
  const result = { ...board, skills };
  return depthRows.map((row) => rowSP(result, row));
}

function rangeMarkup(board: RaidBoard, pick?: Pick) {
  if (!pick || 'crew' in pick) return '';
  const skill = skillFor(pick.skill);
  const cell = board.formation.indexOf(skill.crew);
  if (cell < 0) return '';
  const caster = floorPoint(cell % 2 + .5, depthOf(cell, 2) + .5);
  const support = skill.effect === 'shield' || skill.effect === 'buff';
  const example = { x: Math.min(.83, caster.x + skill.reach * .8), y: caster.y };
  const ellipse = (point: FieldPoint, radius: number, style: string) => `<ellipse class="${style}" cx="${point.x * 1600}" cy="${point.y * 900}"
    rx="${radius * 1600}" ry="${radius * 900 / dungeonDepthWeight}"/>`;
  return `<defs><clipPath id="dungeon-range-ground"><rect width="1600" y="423" height="414"/></clipPath></defs>
    <g class="raid-range" data-job="${skill.crew}">
    <g clip-path="url(#dungeon-range-ground)">${ellipse(caster, skill.reach, 'raid-range-reach')}</g>
    <circle cx="${caster.x * 1600}" cy="${caster.y * 900}" r="15" class="raid-range-origin"/>
    ${support ? '' : `<polyline class="raid-range-aim" points="${svgPoint(caster)} ${svgPoint(example)}"/>
     ${skill.radius ? ellipse(example, skill.radius, 'raid-range-area') : ellipse(example, .018, 'raid-range-target')}`}
  </g>`;
}

export function floorMarkup(board: RaidBoard, pick: Pick | undefined, targetRow: number, down: readonly CrewId[]) {
  const polygons: string[] = [];
  const cells: string[] = [];
  const rowNotes: string[] = [];
  const skillPick = pick && 'skill' in pick ? pick : undefined;
  const tint = pick && ('crew' in pick ? pick.crew : skillFor(pick.skill).crew);
  for (const row of depthRows) {
    const selected = targetRow === row;
    const used = rowSP(board, row);
    polygons.push(`<polyline class="raid-row-link" points="${tilePoint(.05, row + .5)} ${tilePoint(skillColumn(3), row + .5)}" data-row="${row}" data-selected="${selected}" />`);
    polygons.push(`<polygon class="raid-row-bridge" points="${[tilePoint(2, row + .36), tilePoint(skillColumn(0), row + .36),
      tilePoint(skillColumn(0), row + .64), tilePoint(2, row + .64)].join(' ')}" data-selected="${selected}"/>`);
    for (const columns of [2, 3]) {
      const formation = columns === 2;
      for (let col = 0; col < columns; col++) {
        const index = row * columns + col;
        const crew = formation ? board.formation[index] : null;
        const skill = formation ? null : board.skills[index];
        const job = crew ?? (skill ? skillFor(skill).crew : undefined);
        const mismatch = skill && !crewInRow(board, skillFor(skill).crew, row);
        const prospective = formation ? undefined : skillPick;
        const blocked = prospective ? slotIssue(board, prospective.skill, index, prospective.slot) : '';
        const matched = Boolean(prospective && crewInRow(board, skillFor(prospective.skill).crew, row));
        const left = formation ? col : skillColumn(col);
        const right = formation ? col + 1 : skillColumn(col + 1);
        const quad = [tilePoint(left, row), tilePoint(right, row), tilePoint(right, row + 1), tilePoint(left, row + 1)];
        polygons.push(`<polygon class="raid-tile" points="${quad.join(' ')}" data-row="${row}" data-selected="${selected}" data-blocked="${Boolean(blocked)}" data-fit="${matched && !blocked}"/>`);
        const cellLabel = formation ? `${row + 1}행 ${col ? '전열' : '후열'}` : `${row + 1}행 스킬 ${col + 1}`;
        const itemLabel = crew ? sailorFor(crew).name : skill ? skillFor(skill).name : '빈 칸';
        const projection = prospective ? previewSkillSP(board, prospective.skill, index, prospective.slot) : undefined;
        const differentRow = prospective?.slot !== undefined ? depthOf(prospective.slot, 3) : row;
        const source = projection && differentRow !== row ? ` · ${differentRow + 1}행 ${rowSP(board, differentRow)}→${projection[differentRow]} SP` : '';
        const outcome = blocked || (prospective && !matched ? '같은 행에 해당 직업 없음 · 배치해도 발동 불가' : '');
        const hint = projection ? `${row + 1}행 ${used}→${projection[row]}/${board.rowLimits[row]} SP${source}${outcome ? ' · ' + outcome : ''}` : '';
        const aria = `${cellLabel} · ${itemLabel}${mismatch ? ' · 같은 행에 사용자 없음' : ''}${hint ? ' · ' + hint : ''}`;
        const drag = crew ? `data-drag-crew="${crew}"` : skill ? `data-drag-skill="${skill}" data-from="${index}"` : '';
        const token = crew ? `<span class="raid-foot-pin">${jobMark(crew)}</span>` : skill ? skillIcon(skill) : '<span class="raid-empty" aria-hidden="true">◇</span>';
        const forecast = projection ? `<small class="raid-forecast">${blocked ? '!' : ''}${projection[row]}/${board.rowLimits[row]}</small>` : '';
        cells.push(raidButton(`${formation ? 'crew-slot' : 'skill-slot'}-${index}`, token + forecast,
          `class="raid-slot" style="${position((left + right) / 2, row + .5)}" aria-label="${aria}" title="${aria}" ${hint ? `data-preview="${hint}"` : ''} ${job ? `data-job="${job}"` : ''}
            ${!formation && !prospective ? 'aria-haspopup="dialog"' : ''}
            data-kind="${formation ? 'crew' : 'skill'}" data-empty="${!crew && !skill}" data-fit="${matched && !blocked}" data-inactive="${Boolean(blocked || mismatch || crew && down.includes(crew))}" ${drag}`));
      }
    }
    rowNotes.push(`<span class="raid-sp" style="${position(skillColumn(3.2), row + .5)}" data-selected="${selected}" aria-label="${row + 1}행 SP ${used} / ${board.rowLimits[row]}"><small>${row + 1}행 SP</small><strong>${used}/${board.rowLimits[row]}</strong></span>`);
  }
  return `<svg class="raid-floor-lines" data-job="${tint ?? ''}" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">${rangeMarkup(board, pick)}${polygons.join('')}</svg>
    <span class="raid-rank" style="${position(1, -.18)}">선원 진형</span><span class="raid-rank" style="${position(skillColumn(1.5), -.18)}">공용 스킬판</span>
    ${cells.join('')}${rowNotes.join('')}`;
}

export function skillHint(board: RaidBoard, pick: Pick | undefined) {
  if (!pick || 'crew' in pick) return '';
  const skill = skillFor(pick.skill);
  const support = skill.effect === 'shield' || skill.effect === 'buff';
  const detail = support ? '같은 행 아군' : skill.radius ? `표적 주변 범위 ${Math.round(skill.radius * 100)}%` : '단일 표적';
  const present = board.formation.includes(skill.crew);
  return `<span>${jobMark(skill.crew)} ${jobs[skill.crew].job} · ${skill.name}</span><small>${present ? `점선은 사거리 ${Math.round(skill.reach * 100)}% · ${detail}` : '진형에 이 직업을 배치하면 사거리가 표시됩니다.'}</small>`;
}

export function crewDetail(crew: CrewId) {
  const stats = crewStats[crew];
  const { job, role, theme } = jobs[crew];
  return `<strong data-job="${crew}">${jobMark(crew)} ${sailorFor(crew).name} <span>${job}</span></strong><small>${role} · ${theme}</small>
    <small>체력 ${stats.hp} · 공격 ${stats.damage} · 방어 ${stats.armor}</small>`;
}

export function skillDetail(id: RaidSkill) {
  const skill = skillFor(id);
  return `<strong data-job="${skill.crew}">${jobMark(skill.crew)} ${skill.name} <span>${jobs[skill.crew].job}</span></strong><small>${skill.sp} SP · 사거리 ${Math.round(skill.reach * 100)}% · ${skill.cooldown}초</small>
    <small>${skill.description}</small>`;
}

export function crewCard(id: CrewId, selected: boolean, placed: boolean, disabled = false) {
  return raidButton(`crew-${id}`, `${heroPortrait(id, true)}<span><strong>${sailorFor(id).name}</strong><small>${jobMark(id)} ${jobs[id].job}</small></span>`,
    `class="raid-card raid-crew" data-job="${id}" data-drag-crew="${id}" aria-pressed="${selected}" data-placed="${placed}" ${disabled ? 'disabled' : ''}`);
}

export function skillCard(board: RaidBoard, id: RaidSkill, selected = false) {
  const skill = skillFor(id);
  const available = availableSkill(board, id);
  return raidButton(`skill-${id}`, `${skillIcon(id)}<span><strong>${skill.name}</strong><small>${jobMark(skill.crew)} ${skill.sp} SP · ${available}장</small></span>`,
    `class="raid-card" data-job="${skill.crew}" data-drag-skill="${id}" aria-pressed="${selected}" ${available <= 0 ? 'disabled' : ''}`);
}

export const activeDepth = (pick: Pick | undefined, board: RaidBoard) => {
  if (!pick) return -1;
  const crew = 'crew' in pick ? pick.crew : skillFor(pick.skill).crew;
  const slot = board.formation.indexOf(crew);
  return slot < 0 ? -1 : depthOf(slot, 2);
};
