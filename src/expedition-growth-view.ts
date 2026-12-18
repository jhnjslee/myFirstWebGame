import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { raidButton } from './dungeon-raid-view';
import type { TreeId } from './game/dungeon/expedition-growth';
import type { Weapon } from './game/dungeon/expedition-cards';
import { freePoints, growthStats, growthTrees, type CrewGrowth } from './game/dungeon/expedition-growth';
import './expedition-growth.css';

const weaponIcons: Record<Weapon, DungeonIcon> = {
  blade: 'sword', gun: 'pistol', anchor: 'hammer', cannon: 'cannon', element: 'spark', summon: 'totem', medicine: 'cross',
};
const statIcons: Partial<Record<string, DungeonIcon>> = {
  health:'heart', heal:'cross', links:'link', traits:'spark', haste:'rest', offense:'rest', support:'rest', hp: 'heart', armor: 'shield', move: 'arrow', cooldown: 'rest', critical: 'aim', criticalPower: 'spark',
  radius: 'wheel', pierce: 'arrow', reach: 'aim', extra: 'pistol', repeat: 'link',
};
type GrowthNode = (typeof growthTrees)[TreeId][number]['nodes'][number];

const format = (stat: string, value: number) => {
  const sign = ['cooldown','haste','offense','support'].includes(stat) && value ? '−' : '+';
  return sign + (['hp', 'armor', 'attack', 'pierce', 'extra'].includes(stat) ? String(value) : `${Math.round(value * 1000)/10}%`);
};

export function growthMap(crew: TreeId, record: CrewGrowth, selected: string, prefix = '') {
  const branches = growthTrees[crew];
  const active = new Set(record.nodes);
  const points = freePoints(record);
  function nodeButton(node: GrowthNode) {
    const icon = statIcons[node.effect.stat] ?? (node.effect.scope ? weaponIcons[node.effect.scope] : 'sword');
    const state = active.has(node.id) ? 'unlocked' : points > 0 && (!node.requires || active.has(node.requires)) ? 'ready' : 'locked';
    return raidButton(`node-${prefix}${node.id}`, `<span class="growth-medal">${pixelIcon(icon)}</span>`,
      `class="growth-node" data-node="${state}" aria-pressed="${node.id === selected}" aria-label="${node.label}" title="${node.label}"`);
  }
  const elements: string[] = [];
  const positions = new Map<string, {x:number;y:number}>();
  if (crew === 'fleet') elements.push(`<strong class="root-hub">선단</strong>`);
  branches.forEach((branch,index) => {
    const sector = 2*Math.PI/branches.length;
    const axis = index*sector - Math.PI/2;
    const offsets = [0,-.21,.21,-.35,-.105,.105,.35,-.35,.35];
    const radii = [68,132,132,198,198,198,198,255,255];
    branch.nodes.forEach((node,i) => {
      const angle = axis + sector*offsets[i];
      const r = node.id === 'vitality' ? 0 : radii[i];
      const x = Math.cos(angle)*r;
      const y = Math.sin(angle)*r;
      positions.set(node.id,{x,y});
      const parent = positions.get(node.requires ?? '') ?? {x:0,y:0};
      const dx = x-parent.x, dy = y-parent.y;
      elements.push(`<i class="root-wire" data-lit="${active.has(node.id)}" style="left:${280+parent.x}px;top:${280+parent.y}px;width:${Math.hypot(dx,dy)}px;transform:rotate(${Math.atan2(dy,dx)}rad)"></i>
        <div class="root-point" style="left:${280+x}px;top:${280+y}px">${nodeButton(node)}</div>`);
    });
    elements.push(`<small class="root-label" style="left:${280+Math.cos(axis)*243}px;top:${280+Math.sin(axis)*243}px">${branch.label}</small>`);
  });
  return `<div class="growth-map" data-job="${crew}">${elements.join('')}</div>`;
}

export function growthDetails(crew: TreeId, record: CrewGrowth, selected: string, unlockAction: string, prefix = '') {
  const branches = growthTrees[crew];
  const branch = branches.find(({ nodes }) => nodes.some(({ id }) => id === selected)) ?? branches[0];
  const node = branch.nodes.find(({ id }) => id === selected) ?? branch.nodes[0];
  const unlocked = record.nodes.includes(node.id);
  const prerequisite = node.requires && branches.flatMap(({ nodes }) => nodes).find(({ id }) => id === node.requires);
  const available = freePoints(record) > 0 && (!prerequisite || record.nodes.includes(prerequisite.id));
  const value = growthStats(crew, record, node.effect.scope)[node.effect.stat];
  return `<h3>${node.label}</h3><small>${branch.label} · ${unlocked ? '활성화됨' : crew === 'fleet' ? '영혼석 1개' : '각성 1P'}</small>
    <p class="growth-delta">${format(node.effect.stat, value)}${unlocked ? '' : ` → ${format(node.effect.stat, value + node.effect.value)}`}</p>
    ${prerequisite ? `<p class="growth-prerequisite">연결 · ${prerequisite.label}</p>` : ''}
    ${unlocked ? '' : raidButton(`${unlockAction}-${prefix}${node.id}`, '활성화', `class="raid-primary" ${available ? '' : 'disabled'}`)}`;
}
