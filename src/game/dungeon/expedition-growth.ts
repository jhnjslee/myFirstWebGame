import { crewIds, type CrewId } from './chapter';
import { expeditionBalance } from './expedition-balance';
import type { Weapon } from './expedition-cards';

type Stat = 'physical' | 'basic' | 'physicalSkill' | 'health' | 'heal' | 'haste' | 'offense' | 'support' | 'links' | 'traits' | 'hp' | 'armor' | 'move' | 'attack' | 'criticalPower' | 'power' | 'cooldown' | 'critical' | 'radius' | 'reach' | 'pierce' | 'extra' | 'repeat';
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

const jobs: Record<CrewId, readonly Branch[]> = {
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

export type TreeId = CrewId | 'fleet';
const fleet = [
  branch('화력', [['physical','물리 공격력','physical',.01],['basic','평타 피해','basic',.01],['physicalSkill','물리 스킬 피해','physicalSkill',.01]]),
  branch('생존', [['health','최대 체력','health',.01],['moreHealth','최대 체력','health',.01],['recover','웨이브 종료 회복','heal',.005]]),
  branch('속도', [['haste','전체 대기시간','haste',.005],['offense','공격 대기시간','offense',.005],['support','지원 대기시간','support',.005]]),
  branch('보급', [['links','연계 카드 추가 추첨','links',.01],['moreLinks','연계 카드 추가 추첨','links',.01],['traits','특성 카드 추가 추첨','traits',.01]]),
];
export const growthTrees: Record<TreeId, readonly Branch[]> = { ...jobs, fleet };
for (const [tree, branches] of Object.entries(growthTrees)) {
  for (const { nodes } of branches) {
    const start = nodes[0];
    const scope = start.effect.scope;
    const additions: Entry[] = scope ? [
      ['focus','숙련 효과','power',.04], ['tempo','대기시간','cooldown',.025],
      ['distance','유효 거리','reach',.015], ['master','숙련 효과','power',.05],
      ['flow','대기시간','cooldown',.025], ['expert','숙련 효과','power',.06],
    ] : [['guard','방어력','armor',1],['endurance','최대 체력','hp',6],
      ['force','기본 공격력','attack',2],['agility','이동 속도','move',.04]];
    const count = tree === 'fleet' ? 7 : 9;
    for (let i=nodes.length; i<count; i++) {
      if (tree === 'fleet') {
        const source = nodes[i < 5 ? 1 : 2];
        nodes.push({ ...source, id: source.id + i });
      } else {
        const [suffix,label,stat,value] = additions.shift()!;
        nodes.push({id:start.id+'-'+suffix,label,effect:{stat,value,scope}});
      }
    }
    const parents = [-1,0,0,1,1,2,2,3,6];
    for (let i=1;i<nodes.length;i++) nodes[i].requires = nodes[parents[i]].id;
  }
}
export interface CrewGrowth { xp: number; soulstones?: number; nodes: string[]; fleetNodes?: string[] }
export type ExpeditionGrowth = Record<TreeId, CrewGrowth>;
export function freshGrowth(): ExpeditionGrowth {
  const fleet: CrewGrowth = {xp:0, soulstones:0, nodes:[]};
  const records = Object.fromEntries(crewIds.map(id => [id, {xp:0, nodes:[], fleetNodes:fleet.nodes}]));
  return { ...records, fleet } as ExpeditionGrowth;
}
export const earnedPoints = ({ xp }: CrewGrowth) => Math.floor(xp / expeditionBalance.growth.xpPerPoint);

export const freePoints = (record: CrewGrowth) => record.soulstones ?? (earnedPoints(record) - record.nodes.length);

export function unlockNode(crew: TreeId, record: CrewGrowth, id: string) {
  const node = growthTrees[crew].flatMap(({ nodes }) => nodes).find((entry) => entry.id === id);
  if (!node || record.nodes.includes(id) || freePoints(record) < 1 || node.requires && !record.nodes.includes(node.requires)) return false;
  if (crew === 'fleet') {
    if (!record.soulstones) return false;
    record.soulstones--;
  }
  record.nodes.push(id);
  return true;
}

export function growthStats(crew: TreeId, record: CrewGrowth, weapon?: Weapon) {
  const totals: Record<Stat, number> = { physical:0, basic:0, physicalSkill:0, health:0, heal:0, haste:0, offense:0, support:0, links:0, traits:0, hp: 0, armor: 0, move: 0, attack: 0, criticalPower: 0, power: 0,
    cooldown: 0, critical: 0, radius: 0, reach: 0, pierce: 0, extra: 0, repeat: 0 };
  for (const { nodes } of growthTrees[crew]) for (const { id, effect } of nodes) {
    if (record.nodes.includes(id) && (!effect.scope || effect.scope === weapon)) totals[effect.stat] += effect.value;
  }
  if (crew !== 'fleet' && record.fleetNodes?.length) {
    for (const branch of fleet) for (const node of branch.nodes) {
      if (record.fleetNodes.includes(node.id)) totals[node.effect.stat] += node.effect.value;
    }
  }
  return totals;
}

export function normalizeGrowth(value: unknown) {
  const result = freshGrowth();
  if (!value || typeof value !== 'object') return result;
  for (const crew of [...crewIds, 'fleet'] as const) {
    const record = (value as Partial<ExpeditionGrowth>)[crew];
    if (!record || typeof record.xp !== 'number' || !Number.isFinite(record.xp)) continue;
    result[crew].xp = Math.max(0, Math.floor(record.xp));
    const balance = Number.isSafeInteger(record.soulstones) ? Math.max(0,record.soulstones!) : 0;
    if (crew === 'fleet') {
      result.fleet.soulstones = balance;
      if (Array.isArray(record.nodes)) {
        for (const branch of fleet) for (const node of branch.nodes) {
          if (record.nodes.includes(node.id) && (!node.requires || result.fleet.nodes.includes(node.requires))) {
            result.fleet.nodes.push(node.id);
          }
        }
      }
      continue;
    }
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
  try { localStorage.setItem(expeditionGrowthKey, JSON.stringify(memory, (key, value) => key === 'fleetNodes' ? undefined : value)); } catch { /* The current session retains its growth. */ }
}
