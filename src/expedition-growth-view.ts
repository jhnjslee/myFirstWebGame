import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { raidButton } from './dungeon-raid-view';
import type { CrewId } from './game/dungeon/chapter';
import type { Weapon } from './game/dungeon/expedition-cards';
import { freePoints, growthStats, growthTrees, type CrewGrowth } from './game/dungeon/expedition-growth';
import './expedition-growth.css';

const weaponIcons: Record<Weapon, DungeonIcon> = {
  blade: 'sword', gun: 'pistol', anchor: 'hammer', cannon: 'cannon', element: 'spark', summon: 'totem', medicine: 'cross',
};
const statIcons: Partial<Record<string, DungeonIcon>> = {
  hp: 'heart', armor: 'shield', move: 'arrow', cooldown: 'rest', critical: 'aim', criticalPower: 'spark',
  radius: 'wheel', pierce: 'arrow', reach: 'aim', extra: 'pistol', repeat: 'link',
};
type GrowthNode = (typeof growthTrees)[CrewId][number]['nodes'][number];

const format = (stat: string, value: number) => {
  const sign = stat === 'cooldown' && value ? '−' : '+';
  return sign + (['hp', 'armor', 'attack', 'pierce', 'extra'].includes(stat) ? String(value) : `${Math.round(value * 100)}%`);
};

export function growthMap(crew: CrewId, record: CrewGrowth, selected: string) {
  const [common, ...specializations] = growthTrees[crew];
  const [start, ...commonPath] = common.nodes;
  const active = new Set(record.nodes);
  const points = freePoints(record);
  function nodeButton(node: GrowthNode) {
    const icon = statIcons[node.effect.stat] ?? (node.effect.scope ? weaponIcons[node.effect.scope] : 'sword');
    const state = active.has(node.id) ? 'unlocked' : points > 0 && (!node.requires || active.has(node.requires)) ? 'ready' : 'locked';
    return raidButton(`node-${node.id}`, `<span class="growth-medal">${pixelIcon(icon)}</span>`,
      `class="growth-node" data-node="${state}" aria-pressed="${node.id === selected}" aria-label="${node.label}" title="${node.label}"`);
  }
  const paths = [specializations[0], { ...common, nodes: commonPath }, specializations[1]];
  return `<div class="growth-map" data-job="${crew}" data-root-lit="${active.has(start.id)}">
    <div class="growth-start">${nodeButton(start)}<small>시작</small></div>
    <div class="growth-paths">${paths.map(({ label, nodes }) => `<div class="growth-path">
      <h3>${label}</h3><ol>${nodes.map((node) =>
        `<li data-wire="${Boolean(node.requires && active.has(node.requires))}">${nodeButton(node)}</li>`).join('')}</ol>
    </div>`).join('')}</div>
  </div>`;
}

export function growthDetails(crew: CrewId, record: CrewGrowth, selected: string, unlockAction: string) {
  const branches = growthTrees[crew];
  const branch = branches.find(({ nodes }) => nodes.some(({ id }) => id === selected)) ?? branches[0];
  const node = branch.nodes.find(({ id }) => id === selected) ?? branch.nodes[0];
  const unlocked = record.nodes.includes(node.id);
  const prerequisite = node.requires && branches.flatMap(({ nodes }) => nodes).find(({ id }) => id === node.requires);
  const available = freePoints(record) > 0 && (!prerequisite || record.nodes.includes(prerequisite.id));
  const value = growthStats(crew, record, node.effect.scope)[node.effect.stat];
  return `<h3>${node.label}</h3><small>${branch.label} · ${unlocked ? '활성화됨' : '1 포인트'}</small>
    <p class="growth-delta">${format(node.effect.stat, value)}${unlocked ? '' : ` → ${format(node.effect.stat, value + node.effect.value)}`}</p>
    ${prerequisite ? `<p class="growth-prerequisite">연결 · ${prerequisite.label}</p>` : ''}
    ${unlocked ? '' : raidButton(`${unlockAction}-${node.id}`, '활성화', `class="raid-primary" ${available ? '' : 'disabled'}`)}`;
}
