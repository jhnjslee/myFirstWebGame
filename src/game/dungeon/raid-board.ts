import { crewIds, type CrewId } from './chapter';
import type { Element } from './cards';

export const jobs = {
  captain: { job: '검사', role: '정밀 공격', theme: '총 · 칼' },
  wanderer: { job: '소환수', role: '원소 공격', theme: '원소 · 소환' },
  diva: { job: '약사', role: '아군 지원', theme: '방어 · 버프' },
  giant: { job: '전사', role: '광역 화력', theme: '광역 · 대포' },
} satisfies Record<CrewId, { job: string; role: string; theme: string }>;

type Effect = 'slash' | 'shot' | 'summon' | 'shield' | 'buff' | 'blast';
interface SkillDefinition {
  name: string;
  crew: CrewId;
  element: Element;
  effect: Effect;
  glyph: string;
  sp: number;
  reach: number;
  cooldown: number;
  power: number;
  description: string;
  radius?: number;
}

export const raidSkills = {
  cut: { name: '빠른 검격', crew: 'captain', element: 'wind', effect: 'slash', glyph: '⚔', sp: 2, reach: .28, cooldown: 1.35, power: 18, description: '가까운 적 하나를 벱니다.' },
  pistol: { name: '권총 사격', crew: 'captain', element: 'fire', effect: 'shot', glyph: '⌖', sp: 2, reach: .58, cooldown: 1.55, power: 19, description: '사거리 안의 적에게 탄환을 발사합니다.' },
  water: { name: '물 화살', crew: 'wanderer', element: 'water', effect: 'shot', glyph: '◆', sp: 2, reach: .57, cooldown: 1.6, power: 17, description: '적을 추적하는 물 화살을 날립니다.' },
  spirit: { name: '물 정령', crew: 'wanderer', element: 'water', effect: 'summon', glyph: '♢', sp: 3, reach: .49, cooldown: 3.4, power: 9, radius: .09, description: '적 근처에 정령을 불러 주변을 반복 공격합니다.' },
  shield: { name: '보호막', crew: 'diva', element: 'earth', effect: 'shield', glyph: '⬟', sp: 2, reach: .44, cooldown: 3.2, power: 16, description: '체력 비율이 낮은 사거리 내 같은 행 아군을 보호합니다.' },
  rally: { name: '기운 북돋기', crew: 'diva', element: 'wind', effect: 'buff', glyph: '✚', sp: 2, reach: .44, cooldown: 4.2, power: 3, description: '사거리 내 같은 행 아군의 공격력을 잠시 높입니다.' },
  sweep: { name: '광역 강타', crew: 'giant', element: 'earth', effect: 'blast', glyph: '✦', sp: 2, reach: .3, cooldown: 1.9, power: 17, radius: .115, description: '가까운 적과 주변을 함께 공격합니다.' },
  cannon: { name: '대포 포격', crew: 'giant', element: 'fire', effect: 'blast', glyph: '●', sp: 3, reach: .57, cooldown: 2.9, power: 23, radius: .124, description: '먼 적 주변에 포탄 폭발을 일으킵니다.' },
  precision: { name: '연계 사격', crew: 'captain', element: 'fire', effect: 'shot', glyph: '✛', sp: 3, reach: .61, cooldown: 1.35, power: 32, description: '긴 사거리에서 강한 탄환을 발사합니다.' },
  deluge: { name: '파도 정령', crew: 'wanderer', element: 'water', effect: 'summon', glyph: '❖', sp: 4, reach: .55, cooldown: 3.1, power: 14, radius: .14, description: '더 넓은 범위를 공격하는 물 정령을 부릅니다.' },
} as const satisfies Record<string, SkillDefinition>;

export type RaidSkill = keyof typeof raidSkills;
export const skillIds = Object.keys(raidSkills) as RaidSkill[];
export const skillFor = (id: RaidSkill): SkillDefinition => raidSkills[id];
export const starterSkills = ['cut', 'pistol', 'water', 'spirit', 'shield', 'rally', 'sweep', 'cannon'] as const;

const fusions = {
  precision: ['cut', 'pistol'],
  deluge: ['water', 'spirit'],
} as const satisfies Partial<Record<RaidSkill, readonly [RaidSkill, RaidSkill]>>;
export type Fusion = keyof typeof fusions;
export const fusionIds = Object.keys(fusions) as Fusion[];
export const ingredientsFor = (id: Fusion): readonly [RaidSkill, RaidSkill] => fusions[id];

export const raidConfig = { rowSP: 6, xpPerReward: 1, xpPerGrowth: 3, shopPrice: 8, buffDamage: 4 };
export const depthRows = [0, 1, 2] as const;
export const formationCells = 6;
export const skillCells = 9;
export const depthOf = (cell: number, columns: number) => Math.floor(cell / columns);

export interface RaidBoard {
  formation: (CrewId | null)[];
  skills: (RaidSkill | null)[];
  stock: Partial<Record<RaidSkill, number>>;
  rowLimits: number[];
  revealed: RaidSkill[];
  cooldowns: Partial<Record<RaidSkill, number>>;
  xp: number;
  growth: number;
  reward: RaidSkill[];
}

export function createRaidBoard(formation: RaidBoard['formation'] = ['wanderer', 'captain', 'diva', 'giant', null, null]): RaidBoard {
  const stock: RaidBoard['stock'] = {};
  for (const id of starterSkills) stock[id] = 1;
  const skills: RaidBoard['skills'] = Array(skillCells).fill(null);
  for (const row of depthRows) {
    for (const column of [0, 1]) {
      const member = formation[row * 2 + column];
      if (member) skills[row * 3 + column] = starterSkills.find((id) => skillFor(id).crew === member) ?? null;
    }
  }
  return {
    formation: [...formation], skills, stock, rowLimits: depthRows.map(() => raidConfig.rowSP),
    revealed: [], cooldowns: {}, xp: 0, growth: 0, reward: [],
  };
}

export function putCrew(board: RaidBoard, crew: CrewId, destination: number) {
  if (!Number.isInteger(destination) || destination < 0 || destination >= formationCells || !crewIds.includes(crew)) return false;
  const from = board.formation.indexOf(crew);
  if (from < 0 && board.formation.filter(Boolean).length >= crewIds.length) return false;
  if (from >= 0) board.formation[from] = board.formation[destination];
  board.formation[destination] = crew;
  return true;
}

export const availableSkill = (board: RaidBoard, id: RaidSkill) =>
  (board.stock[id] ?? 0) - board.skills.filter((entry) => entry === id).length;

export const rowSP = (board: RaidBoard, row: number) =>
  board.skills.slice(row * 3, row * 3 + 3).reduce((sum, id) => sum + (id ? skillFor(id).sp : 0), 0);

export const crewInRow = (board: RaidBoard, crew: CrewId, row: number) =>
  board.formation.slice(row * 2, row * 2 + 2).includes(crew);

export function boardIssue(board: RaidBoard) {
  const crew = board.formation.filter(Boolean);
  if (!crew.length || crew.length > 4 || new Set(crew).size !== crew.length) return '진형에 선원 1–4명을 배치하세요.';
  for (const row of depthRows) {
    if (rowSP(board, row) > board.rowLimits[row]) return `${row + 1}행의 SP 한도를 넘었습니다.`;
  }
  for (const id of skillIds) if (availableSkill(board, id) < 0) return '보유한 스킬 수를 확인하세요.';
  return '';
}

export function slotIssue(board: RaidBoard, id: RaidSkill, slot: number, from?: number) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= skillCells) return '스킬 칸을 선택하세요.';
  const row = depthOf(slot, 3);
  const displaced = board.skills[slot];
  const sameRow = from !== undefined && depthOf(from, 3) === row;
  const nextSP = rowSP(board, row) + (sameRow ? 0 : skillFor(id).sp - (displaced ? skillFor(displaced).sp : 0));
  if (from !== undefined && from !== slot && depthOf(from, 3) !== row && displaced) {
    const previousRow = depthOf(from, 3);
    if (rowSP(board, previousRow) - skillFor(id).sp + skillFor(displaced).sp > board.rowLimits[previousRow]) {
      return `${previousRow + 1}행의 SP가 부족합니다.`;
    }
  }
  if (nextSP > board.rowLimits[row]) return `${row + 1}행의 SP가 부족합니다.`;
  return '';
}

export function putSkill(board: RaidBoard, id: RaidSkill, slot: number, from?: number) {
  if (from !== undefined ? board.skills[from] !== id : availableSkill(board, id) <= 0) return '사용할 수 있는 스킬이 없습니다.';
  const issue = slotIssue(board, id, slot, from);
  if (issue) return issue;
  if (from !== undefined) board.skills[from] = board.skills[slot];
  board.skills[slot] = id;
  return '';
}

export function equippableSkills(board: RaidBoard, slot?: number, down: readonly CrewId[] = []): RaidSkill[] {
  const slots = slot === undefined ? board.skills.map((_, index) => index) : [slot];
  return skillIds.filter((id) => {
    const { crew } = skillFor(id);
    return availableSkill(board, id) > 0 && !down.includes(crew) && slots.some((target) =>
      board.skills[target] !== id && !slotIssue(board, id, target) && crewInRow(board, crew, depthOf(target, 3)));
  });
}

export function autoPlaceSkills(board: RaidBoard, down: readonly CrewId[] = []): RaidSkill[] {
  if (boardIssue(board)) return [];
  const placed: RaidSkill[] = [];
  for (const row of depthRows) {
    const start = row * 3;
    const equipped = board.skills.slice(start, start + 3);
    const emptySlots = equipped.flatMap((id, col) => id ? [] : [start + col]);
    if (!emptySlots.length) continue;
    const candidates = equippableSkills(board, emptySlots[0], down).filter((id) => !equipped.includes(id))
      .sort((a, b) => skillFor(a).sp - skillFor(b).sp);

    // Cheapest first fills the most distinct slots under the row's shared SP limit.
    for (const [index, id] of candidates.slice(0, emptySlots.length).entries()) {
      if (putSkill(board, id, emptySlots[index])) break;
      placed.push(id);
    }
  }
  return placed;
}

export interface FusionMatch { id: Fusion; cells: [number, number] }

export function fusionMatches(board: RaidBoard): FusionMatch[] {
  const matches: FusionMatch[] = [];
  for (const row of depthRows) {
    for (const column of [0, 1]) {
      const slot = row * 3 + column;
      for (const id of fusionIds) {
        const [a, b] = ingredientsFor(id);
        if ((board.skills[slot] === a && board.skills[slot + 1] === b || board.skills[slot] === b && board.skills[slot + 1] === a)
          && crewInRow(board, skillFor(id).crew, row)) matches.push({ id, cells: [slot, slot + 1] });
      }
    }
  }
  return matches;
}

export function fuse(board: RaidBoard, match: FusionMatch) {
  const [left, right] = match.cells;
  if (boardIssue(board) || !fusionMatches(board).some(({ id, cells }) => id === match.id && cells[0] === left && cells[1] === right)) return false;
  const [a, b] = ingredientsFor(match.id);
  const next: RaidBoard = { ...board, stock: { ...board.stock }, skills: [...board.skills] };
  next.stock[a] = (next.stock[a] ?? 0) - 1;
  next.stock[b] = (next.stock[b] ?? 0) - 1;
  next.stock[match.id] = (next.stock[match.id] ?? 0) + 1;
  next.skills[left] = match.id;
  next.skills[right] = null;
  if (boardIssue(next)) return false;
  board.skills = next.skills;
  board.stock = next.stock;
  if (!board.revealed.includes(match.id)) board.revealed.push(match.id);
  return true;
}

export function autoFuse(board: RaidBoard, id: Fusion) {
  const ready = fusionMatches(board).find((match) => match.id === id);
  if (ready) return fuse(board, ready);
  const [a, b] = ingredientsFor(id);
  if (!(board.stock[a] && board.stock[b])) return false;
  for (const row of depthRows) {
    if (!crewInRow(board, skillFor(id).crew, row)) continue;
    for (const column of [0, 1]) {
      const slot = row * 3 + column;
      for (const order of [[a, b], [b, a]]) {
        const candidate: RaidBoard = { ...board, skills: [...board.skills], revealed: [...board.revealed] };
        const valid = order.every((ingredient, offset) => {
          const cell = slot + offset;
          if (candidate.skills[cell] === ingredient) return true;
          if (candidate.skills[cell]) return false;
          const from = availableSkill(candidate, ingredient) > 0 ? undefined : candidate.skills.indexOf(ingredient);
          return putSkill(candidate, ingredient, cell, from) === '';
        });
        if (!valid || !fuse(candidate, { id, cells: [slot, slot + 1] })) continue;
        board.skills = candidate.skills;
        board.stock = candidate.stock;
        board.revealed = candidate.revealed;
        return true;
      }
    }
  }
  return false;
}

export function queueRaidReward(board: RaidBoard, random: () => number) {
  const pool: RaidSkill[] = starterSkills.filter((id) => board.formation.includes(skillFor(id).crew));
  const picks: RaidSkill[] = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  board.reward = picks;
  board.xp += raidConfig.xpPerReward;
}

export function claimRaidReward(board: RaidBoard, id: RaidSkill) {
  if (!board.reward.includes(id)) return false;
  board.stock[id] = (board.stock[id] ?? 0) + 1;
  board.reward = [];
  return true;
}

// A single projection supplies both the editable floor and the fighters' foot anchors.
export function floorPoint(column: number, row: number) {
  const perspective = .91 + row * .058;
  return { x: .385 + (column - 2.75) * .105 * perspective, y: .54 + row * .104 };
}
