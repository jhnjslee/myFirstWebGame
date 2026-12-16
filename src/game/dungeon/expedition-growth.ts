import { crewIds, type CrewId } from './chapter';
import { expeditionBalance } from './expedition-balance';
import type { Weapon } from './expedition-cards';

type Stat = 'hp' | 'armor' | 'move' | 'attack' | 'criticalPower' | 'power' | 'cooldown' | 'critical' | 'radius' | 'reach' | 'pierce' | 'extra' | 'repeat';
type Scope = Weapon;
interface GrowthEffect { stat: Stat; value: number; scope?: Scope }
interface GrowthNode { id: string; label: string; effect: GrowthEffect; requires?: string }
type Entry = readonly [id: string, label: string, stat: Stat, value: number];
interface Branch { label: string; nodes: GrowthNode[] }

function branch(label: string, entries: readonly Entry[], scope?: Scope): Branch {
  return { label, nodes: entries.map(([id, label, stat, value], index) => ({ id, label, effect: { stat, value, scope },
    requires: index ? entries[index - 1][0] : scope ? 'vitality' : undefined })) };
}

const common = branch('공통', [['vitality', '최대 체력', 'hp', 12], ['strength', '기본 공격력', 'attack', 3],
  ['armor', '방어력', 'armor', 2], ['stride', '이동 속도', 'move', .1], ['fatal', '치명타 피해', 'criticalPower', .18]]);

export const growthTrees: Record<CrewId, readonly Branch[]> = {
  captain: [common, branch('검술', [['blade-power', '검술 피해', 'power', .12], ['blade-speed', '검술 공격 속도', 'cooldown', .1],
    ['blade-critical', '검술 치명타', 'critical', .09], ['blade-range', '검술 범위', 'radius', .052],
    ['blade-pierce', '검술 관통', 'pierce', 1], ['blade-repeat', '연속 공격 효율', 'repeat', .14]], 'blade'),
  branch('총술', [['gun-power', '사격 피해', 'power', .12], ['gun-speed', '사격 쿨타임', 'cooldown', .1],
    ['gun-reach', '사격 사거리', 'reach', .06], ['gun-critical', '사격 치명타', 'critical', .09],
    ['gun-pierce', '탄환 관통', 'pierce', 1], ['gun-extra', '다중 발사 효율', 'extra', 1]], 'gun')],
  giant: [common, branch('닻 전투', [['anchor-power', '닻 피해', 'power', .16], ['anchor-radius', '닻 범위', 'radius', .06],
    ['anchor-speed', '닻 공격 주기', 'cooldown', .13]], 'anchor'),
  branch('포병', [['cannon-power', '포탄 피해', 'power', .16], ['cannon-radius', '폭발 범위', 'radius', .064],
    ['cannon-extra', '추가 포격', 'extra', 1]], 'cannon')],
  wanderer: [common, branch('원소 마법', [['element-power', '원소 피해', 'power', .16], ['element-reach', '원소 사거리', 'reach', .055],
    ['element-critical', '원소 치명타', 'critical', .1]], 'element'),
  branch('정령', [['spirit-power', '정령 피해', 'power', .16], ['spirit-radius', '정령 영역', 'radius', .065],
    ['spirit-speed', '소환 쿨타임', 'cooldown', .13]], 'summon')],
  diva: [common, branch('약술', [['medicine-power', '약술 효과', 'power', .16], ['medicine-reach', '지원 거리', 'reach', .065],
    ['medicine-speed', '약술 쿨타임', 'cooldown', .14]], 'medicine'),
  branch('독병', [['toxin-power', '독병 피해', 'power', .18], ['toxin-radius', '독병 범위', 'radius', .053],
    ['toxin-speed', '투척 쿨타임', 'cooldown', .13]], 'element')],
};

export interface CrewGrowth { xp: number; nodes: string[] }
export type ExpeditionGrowth = Record<CrewId, CrewGrowth>;
export const freshGrowth = () => Object.fromEntries(crewIds.map((id): [CrewId, CrewGrowth] => [id, { xp: 0, nodes: [] }])) as ExpeditionGrowth;
export const earnedPoints = ({ xp }: CrewGrowth) => Math.floor(xp / expeditionBalance.growth.xpPerPoint);
export const crewLevel = (record: CrewGrowth) => 1 + earnedPoints(record);
export const freePoints = (record: CrewGrowth) => earnedPoints(record) - record.nodes.length;

export function unlockNode(crew: CrewId, record: CrewGrowth, id: string) {
  const node = growthTrees[crew].flatMap(({ nodes }) => nodes).find((entry) => entry.id === id);
  if (!node || record.nodes.includes(id) || freePoints(record) < 1 || node.requires && !record.nodes.includes(node.requires)) return false;
  record.nodes.push(id);
  return true;
}

export function growthStats(crew: CrewId, record: CrewGrowth, weapon?: Weapon) {
  const totals: Record<Stat, number> = { hp: 0, armor: 0, move: 0, attack: 0, criticalPower: 0, power: 0,
    cooldown: 0, critical: 0, radius: 0, reach: 0, pierce: 0, extra: 0, repeat: 0 };
  for (const { nodes } of growthTrees[crew]) for (const { id, effect } of nodes) {
    if (record.nodes.includes(id) && (!effect.scope || effect.scope === weapon)) totals[effect.stat] += effect.value;
  }
  return totals;
}

export function normalizeGrowth(value: unknown) {
  const result = freshGrowth();
  if (!value || typeof value !== 'object') return result;
  for (const crew of crewIds) {
    const record = (value as Partial<ExpeditionGrowth>)[crew];
    if (!record || typeof record.xp !== 'number' || !Number.isFinite(record.xp)) continue;
    result[crew].xp = Math.max(0, Math.floor(record.xp));
    if (Array.isArray(record.nodes)) for (const { nodes } of growthTrees[crew]) for (const { id } of nodes) {
      if (record.nodes.includes(id)) unlockNode(crew, result[crew], id);
    }
  }
  return result;
}

export const expeditionGrowthKey = 'crimson-rose-crew.expedition-growth.v1';
let memory = freshGrowth();
export function readExpeditionGrowth() {
  try { return normalizeGrowth(JSON.parse(localStorage.getItem(expeditionGrowthKey) ?? 'null') ?? memory); }
  catch { return normalizeGrowth(memory); }
}
export function writeExpeditionGrowth(record: ExpeditionGrowth) {
  memory = normalizeGrowth(record);
  try { localStorage.setItem(expeditionGrowthKey, JSON.stringify(memory)); } catch { /* The current session retains its growth. */ }
}
