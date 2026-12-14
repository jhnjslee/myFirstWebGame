import { enemyArtUrl, sailorFor } from './dungeon-arena';
import { heroPortrait } from './dungeon-hero-art';
import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { crewCard, jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { crewIds, crewStats, enemyFor, rooms, type CrewId } from './game/dungeon/chapter';
import { boardIssue, crewInRow, depthOf, depthRows, jobs, raidConfig, rowSP, skillFor, type FusionMatch, type RaidBoard, type RaidSkill } from './game/dungeon/raid-board';
import type { DungeonRun } from './game/dungeon/run';
import { encounters } from './game/dungeon/waves';

const kindLabel = { combat: '전투', treasure: '보급', event: '조사', rest: '휴식' } as const;
const kindIcon = { combat: 'sword', treasure: 'chest', event: 'event', rest: 'rest' } as const;
const behaviorLabel = { melee: '근거리', ranged: '원거리', charger: '돌진', support: '아군 지원', elite: '정예', boss: '우두머리' } as const;

export function prepButton(action: string, label: string, icon: DungeonIcon, attrs = '') {
  return raidButton(action, `${pixelIcon(icon)}<span>${label}</span>`, attrs);
}

function roomIcon(index: number) {
  const room = rooms[index];
  return room.encounters === 'final' ? 'boss' : kindIcon[room.kind];
}

export function routeMarkup(room: number) {
  return `<ol class="raid-route" aria-label="던전 진행 경로">${rooms.map(({ name }, index) =>
    `<li ${index === room ? 'aria-current="step"' : ''} data-visited="${index < room}" title="${index + 1}. ${name}">${pixelIcon(roomIcon(index))}<span class="visually-hidden">${index + 1}. ${name}</span></li>`).join('')}</ol>`;
}

export function nextRaidEncounter(run?: DungeonRun) {
  const nextRoom = (run?.room ?? 0) + (run?.phase === 'won-room' ? 1 : 0);
  const roomIndex = Math.min(nextRoom, rooms.length - 1);
  const room = rooms[roomIndex];
  const estimatedWave = run?.phase === 'between-waves' ? run.wave + 1 : 0;
  const waves = room.kind === 'combat' && room.encounters ? encounters[room.encounters] : [];
  return { room, roomIndex, wave: waves[estimatedWave], waveNumber: estimatedWave + 1, waveCount: waves.length };
}

export function readinessMarkup(board: RaidBoard, down: readonly CrewId[]) {
  const partySize = board.formation.filter(Boolean).length;
  const equipped = board.skills.filter(Boolean).length;
  const badSP = depthRows.filter((row) => rowSP(board, row) > board.rowLimits[row]).length;
  const inactive = board.skills.filter((id, slot) => id &&
    (!crewInRow(board, skillFor(id).crew, depthOf(slot, 3)) || down.includes(skillFor(id).crew))).length;
  return `<div class="raid-readiness" aria-label="준비 상태">
    <span>${pixelIcon('crew')} 선원 <b>${partySize}/4</b></span><span>${pixelIcon('sword')} 스킬 <b>${equipped}/9</b></span>
    <span data-alert="${badSP > 0}">${pixelIcon(badSP ? 'event' : 'check')} SP 초과 <b>${badSP}</b></span>
    <span data-alert="${inactive > 0}">${pixelIcon(inactive ? 'event' : 'check')} 발동 불가 <b>${inactive}</b></span>
  </div>${boardIssue(board) ? `<p class="raid-slot-warning">${boardIssue(board)}</p>` : ''}`;
}

export function overviewMarkup(board: RaidBoard, run: DungeonRun | undefined, down: readonly CrewId[], map = false) {
  const { room, roomIndex, wave, waveNumber, waveCount } = nextRaidEncounter(run);
  const traits = wave?.groups.map(({ kind }) => enemyFor(kind).behavior) ?? [];
  const danger = traits.includes('boss') ? '우두머리' : traits.includes('elite') ? '정예' : traits.includes('ranged') ? '원거리 주의' : traits.length ? '근접전' : '';
  return `<section class="raid-encounter">
    <div class="raid-panel-feature">${pixelIcon(roomIcon(roomIndex))}<div>
      <h3>${room.name}</h3><small>${waveCount ? `다음 ${waveNumber} / ${waveCount} 웨이브` : kindLabel[room.kind]}</small></div>
      ${danger ? `<span class="raid-threat">${danger}</span>` : ''}</div>
    ${wave ? `<ul class="raid-enemy-roster">${wave.groups.map(({ kind, count }) => {
      const enemy = enemyFor(kind);
      const trait = enemy.armor >= 5 ? `${behaviorLabel[enemy.behavior]} · 중갑` : behaviorLabel[enemy.behavior];
      return `<li><img src="${enemyArtUrl(kind)}" alt=""><div><strong>${enemy.name}</strong><small>${trait}</small></div><b>×${count}</b></li>`;
    }).join('')}</ul>` : `<p class="raid-panel-note">${room.kind === 'rest' ? '파티 체력을 회복할 수 있습니다.' : room.kind === 'event' ? '감방 조사 또는 통과를 선택합니다.' : '군수품 상자를 열 수 있습니다.'}</p>`}
    ${map ? `<ol class="raid-map">${rooms.map(({ name, kind }, index) =>
      `<li ${index === (run?.room ?? 0) ? 'aria-current="step"' : ''}>${pixelIcon(roomIcon(index))}${name}<small>${kindLabel[kind]}</small></li>`).join('')}</ol>` : readinessMarkup(board, down)}
  </section>`;
}

export function crewPanel(board: RaidBoard, run: DungeonRun | undefined, selected: CrewId | undefined, focus: number | undefined) {
  const roster = `<div class="raid-crew-roster" aria-label="선원 명단">${crewIds.map((id) =>
    crewCard(id, id === selected, board.formation.includes(id), Boolean(run && !board.formation.includes(id)))).join('')}</div>`;
  if (!selected) return `<div class="raid-panel-feature">${pixelIcon('crew')}<div><h3>${focus === undefined ? '선원 편성' : `${depthOf(focus, 2) + 1}행 · ${focus % 2 ? '전열' : '후열'}`}</h3>
    <small>${board.formation.filter(Boolean).length}/4 출전</small></div></div>${roster}`;
  const slot = board.formation.indexOf(selected);
  const stats = crewStats[selected];
  const fighter = run?.party.find(({ crew }) => crew === selected);
  const skills = slot < 0 ? [] : board.skills.slice(depthOf(slot, 2) * 3, depthOf(slot, 2) * 3 + 3);
  return `<article class="raid-crew-profile" data-job="${selected}">
    <div class="raid-panel-feature">${heroPortrait(selected, false)}<div><h3>${sailorFor(selected).name}</h3><small>${jobMark(selected)} ${jobs[selected].job} · ${jobs[selected].role}</small></div></div>
    <div class="raid-readiness"><span>${pixelIcon('heart')} 체력 <b>${fighter?.hp ?? stats.hp}/${fighter?.maxHp ?? stats.hp}</b></span>
      <span>${pixelIcon('sword')} 공격 <b>${fighter?.damage ?? stats.damage}</b></span><span>${pixelIcon('shield')} 방어 <b>${fighter?.armor ?? stats.armor}</b></span>
      <span>${pixelIcon('map')} <b>${slot < 0 ? '미배치' : `${depthOf(slot, 2) + 1}행 ${slot % 2 ? '전열' : '후열'}`}</b></span></div>
    ${skills.some(Boolean) ? `<ul class="raid-equipped-line" aria-label="이 행의 스킬">${skills.flatMap((id, column) => id ?
      [`<li data-inactive="${skillFor(id).crew !== selected}">${raidButton(`inspect-slot-${depthOf(slot, 2) * 3 + column}`, `${skillIcon(id)} ${skillFor(id).name}`)}</li>`] : []).join('')}</ul>` : ''}
  </article>${roster}`;
}

export function fusionPanel(board: RaidBoard, matches: readonly FusionMatch[], selected: number, discovered: readonly RaidSkill[]) {
  const match = matches[selected];
  if (!match) return '<p class="raid-panel-note">현재 스킬판에 융합 가능한 조합이 없습니다.</p>';
  const row = depthOf(match.cells[0], 3);
  const [left, right] = match.cells.map((slot) => board.skills[slot]!);
  const revealed = discovered.includes(match.id);
  const before = rowSP(board, row);
  const after = before - skillFor(left).sp - skillFor(right).sp + skillFor(match.id).sp;
  return `<div class="raid-panel-feature">${pixelIcon('link')}<div><h3>${row + 1}행 융합</h3><small>${match.cells[0] % 3 + 1} · ${match.cells[1] % 3 + 1}번 칸</small></div></div>
    <div class="raid-recipe-line"><span>${skillIcon(left)} ${skillFor(left).name}</span>${pixelIcon('plus')}<span>${skillIcon(right)} ${skillFor(right).name}</span></div>
    <div class="raid-recipe-line">${pixelIcon('arrow')} ${revealed ? `${skillIcon(match.id)} ${skillFor(match.id).name}` : '미확인 융합'}</div>
    ${revealed ? `<p class="raid-panel-note">행 SP ${before} → ${after}/${board.rowLimits[row]} · 빈 칸 +1</p>` : ''}
    ${matches.length > 1 ? `<div class="raid-context-actions">${matches.map(({ cells }, index) => raidButton(`fusion-match-${index}`, `${depthOf(cells[0], 3) + 1}행 · ${cells[0] % 3 + 1}번 칸`, `aria-pressed="${index === selected}"`)).join('')}</div>` : ''}`;
}

export function growthPanel(board: RaidBoard) {
  const required = (board.growth + 1) * raidConfig.xpPerGrowth;
  return `<div class="raid-panel-feature">${pixelIcon('spark')}<div><h3>행 SP 성장</h3><small>획득 경험치 ${board.xp} / ${required}</small></div></div>
    <div class="raid-context-actions">${depthRows.map((row) => raidButton(`grow-row-${row}`, `${row + 1}행 · ${board.rowLimits[row]} → ${board.rowLimits[row] + 1} SP`, board.xp >= required ? '' : 'disabled')).join('')}</div>`;
}
