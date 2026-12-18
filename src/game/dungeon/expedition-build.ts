import { crewIds, crewStats, type CrewId } from './chapter';
import { expeditionBalance, traitTuning } from './expedition-balance';
import { baseCards, cardFor, cardIds, expeditionJobs, linkCards, startingCards, traitCards,
  type BaseId, type CardId, type LinkId, type TraitId, type BaseCard } from './expedition-cards';
import { growthStats, type CrewGrowth } from './expedition-growth';

export interface SkillPair { base: BaseId | null; link: LinkId | null }
export interface CharacterBuild { crew: CrewId; pairs: [SkillPair, SkillPair, SkillPair]; traits: [TraitId | null, TraitId | null, TraitId | null] }
export type Builds = Record<CrewId, CharacterBuild>;
export interface Inventory { copies: Partial<Record<CardId, number>>; upgrades: Partial<Record<CardId, number>> }
export type LoadoutSlot = { kind: 'base' | 'link' | 'trait'; index: number };
export type Trait = { id: TraitId; chance: number; strength: number; seconds: number };
export type ResolvedSkill = Pick<BaseCard, 'weapon' | 'cast' | 'art' | 'element'> & {
  name: string; detail: string; base: BaseId; link: LinkId | null; power: number; reach: number; cooldown: number;
  radius: number; repeats: number; shots: number; pierce: number; piercePower: number; bounce: number; tracking: boolean; push: number;
  fleetHaste: number; duration: number; critical: number; criticalPower: number; traits: Trait[];
};

export function isBasicSlash(crew: CrewId, skill?: ResolvedSkill) {
  return crew === 'captain' && skill?.base === 'slash' && skill.link === null;
}

export function isDoubleSlash(crew: CrewId, skill?: ResolvedSkill) {
  return crew === 'captain' && skill?.base === 'slash' && skill.link === 'repeat';
}

export const newInventory = (): Inventory => ({ copies: { ...startingCards }, upgrades: {} });
export const newBuilds = () => Object.fromEntries(crewIds.map((crew): [CrewId, CharacterBuild] => [crew, {
  crew, pairs: [{ base: expeditionJobs[crew].starter, link: null }, { base: null, link: null }, { base: null, link: null }],
  traits: [null, null, null],
}])) as Builds;

export function compatibleLink(base: BaseId | null, link: LinkId) {
  return base !== null && linkCards[link].weapons.includes(baseCards[base].weapon);
}

export function equippedCard(build: CharacterBuild, slot: LoadoutSlot) {
  return slot.kind === 'trait' ? build.traits[slot.index] : build.pairs[slot.index]?.[slot.kind];
}

export function spareCards(inventory: Inventory, builds: Builds, id: CardId) {
  let equipped = 0;
  for (const build of Object.values(builds)) {
    equipped += build.pairs.reduce((count, pair) => count + Number(pair.base === id) + Number(pair.link === id), 0);
    equipped += build.traits.filter((trait) => trait === id).length;
  }
  return (inventory.copies[id] ?? 0) - equipped;
}

export function equipIssue(builds: Builds, inventory: Inventory, crew: CrewId, slot: LoadoutSlot, id: CardId) {
  if (!Number.isInteger(slot.index) || slot.index < 0 || slot.index >= 3) return '장착할 슬롯을 선택하세요.';
  const card = cardFor(id);
  const build = builds[crew];
  if (card.kind !== slot.kind || card.kind === 'base' && card.crew !== crew) return '이 슬롯에서 사용할 수 없는 카드입니다.';
  if (card.kind === 'link' && !compatibleLink(build.pairs[slot.index].base, id as LinkId)) return '기본 스킬과 호환되지 않습니다.';
  if (card.kind === 'trait' && !expeditionBalance.allowRepeatedTraits && build.traits.some((entry, index) => entry === id && index !== slot.index)) return '같은 특성이 장착되어 있습니다.';
  if (equippedCard(build, slot) !== id && spareCards(inventory, builds, id) <= 0) return '남은 카드가 없습니다.';
  return '';
}

export function cardOptions(builds: Builds, inventory: Inventory, crew: CrewId, slot: LoadoutSlot) {
  return cardIds.filter((id) => equippedCard(builds[crew], slot) !== id && !equipIssue(builds, inventory, crew, slot, id));
}

export function buildWithCard(build: CharacterBuild, slot: LoadoutSlot, id: CardId | null) {
  const next = { ...build, pairs: [...build.pairs] as CharacterBuild['pairs'], traits: [...build.traits] as CharacterBuild['traits'] };
  if (slot.kind === 'trait') next.traits[slot.index] = id as TraitId | null;
  else {
    const pair: SkillPair = { ...build.pairs[slot.index], [slot.kind]: id };
    if (pair.link && !compatibleLink(pair.base, pair.link)) pair.link = null;
    next.pairs[slot.index] = pair;
  }
  return next;
}

export function upgradeCost(inventory: Inventory, id: CardId): number | undefined {
  return (expeditionBalance.upgrades.copies as readonly number[])[inventory.upgrades[id] ?? 0];
}

export function upgradeCard(inventory: Inventory, builds: Builds, id: CardId) {
  const cost = upgradeCost(inventory, id);
  if (!cost || (inventory.copies[id] ?? 0) <= cost || spareCards(inventory, builds, id) < cost) return false;
  inventory.copies[id] = (inventory.copies[id] ?? 0) - cost;
  inventory.upgrades[id] = (inventory.upgrades[id] ?? 0) + 1;
  return true;
}

function buildTraits(build: CharacterBuild, inventory: Inventory): Trait[] {
  return build.traits.flatMap((id) => {
    if (!id) return [];
    const rank = inventory.upgrades[id] ?? 0;
    const tuning = traitTuning[id];
    const efficiency = 1 + rank * expeditionBalance.upgrades.trait;
    return [{ id, chance: Math.min(1, tuning.chance * efficiency), strength: tuning.strength * efficiency, seconds: tuning.seconds }];
  });
}

export function characterStats(build: CharacterBuild, inventory: Inventory, growth: CrewGrowth) {
  const stats = crewStats[build.crew];
  const nodes = growthStats(build.crew, growth);
  const stone = buildTraits(build, inventory).filter(({ id }) => id === 'stone').reduce((total, { strength }) => total + strength, 0);
  return { maxHp: Math.round((stats.hp + nodes.hp) * (1 + nodes.health)), armor: stats.armor + nodes.armor + Math.floor(stone),
    pace: expeditionJobs[build.crew].pace * (1 + nodes.move), damage: (stats.damage + nodes.attack) * (1 + nodes.physical + nodes.basic) };
}

export function resolveSkill(build: CharacterBuild, slot: number, inventory: Inventory, growth: CrewGrowth): ResolvedSkill | null {
  const pair = build.pairs[slot];
  if (!pair?.base) return null;
  const base = baseCards[pair.base];
  const link = pair.link && compatibleLink(pair.base, pair.link) ? linkCards[pair.link] : undefined;
  const nodes = growthStats(build.crew, growth, base.weapon);
  const rank = inventory.upgrades[pair.base] ?? 0;
  const linkScale = 1 + (pair.link ? inventory.upgrades[pair.link] ?? 0 : 0) * expeditionBalance.upgrades.link;
  const physical = ['blade','gun','anchor','cannon'].includes(base.weapon);
  const power = (physical ? 1 + nodes.physical + nodes.physicalSkill : 1) * (base.power + nodes.attack) * (1 + nodes.power + rank * expeditionBalance.upgrades.power);
  const traits = buildTraits(build, inventory);
  const haste = traits.filter(({ id }) => id === 'gale').reduce((sum, { strength }) => sum + strength, 0);
  const transformed = (value: LinkId) => link?.mode === value;
  const area = transformed('shock') || transformed('wide') || transformed('explode');
  const radius = area ? Math.max(base.radius, (link?.power ?? 0) * linkScale) + nodes.radius : base.radius + nodes.radius;
  const repeats = transformed('repeat') ? 2 : 1;
  const shots = transformed('multishot') ? 3 + nodes.extra : 1 + (base.cast === 'bolt' ? nodes.extra : 0);
  const support = base.cast === 'heal' || base.cast === 'shield' || base.cast === 'buff';
  return {
    name: link ? link.result.replace('{base}', base.name) : base.name, detail: link ? link.detail : base.detail,
    base: pair.base, link: link ? pair.link : null, weapon: base.weapon, cast: base.cast === 'melee' && radius > 0 ? 'area' : base.cast, art: base.art,
    element: base.element, power: power * (repeats > 1 || shots > 1 ? Math.min(1, (link?.power ?? .78) * linkScale + nodes.repeat) : 1)
      * (support && transformed('duration') ? 1.22 * linkScale : 1),
    reach: base.reach + nodes.reach + (transformed('track') ? .06 * linkScale : 0),
    fleetHaste: nodes.haste + (support ? nodes.support : nodes.offense),
    cooldown: Math.max(.24, base.cooldown * (1 - nodes.cooldown - rank * expeditionBalance.upgrades.cooldown) / (1 + haste)),
    radius, repeats, shots, pierce: nodes.pierce + (transformed('pierce') ? Math.floor((link?.power ?? 0) * linkScale) : 0),
    piercePower: transformed('pierce') ? Math.min(1, .83 * linkScale) : .83,
    bounce: transformed('bounce') ? (link?.power ?? 0) * linkScale : 0, tracking: transformed('track'),
    push: transformed('push') ? (link?.power ?? 0) * linkScale : transformed('shock') ? .031 : 0,
    duration: transformed('duration') ? (link?.power ?? 1) * linkScale : 1, critical: Math.min(.65, nodes.critical),
    criticalPower: expeditionBalance.growth.baseCriticalPower + nodes.criticalPower, traits,
  };
}

export const isSupport = (skill: ResolvedSkill) => skill.cast === 'heal' || skill.cast === 'shield' || skill.cast === 'buff';
export const primaryElement = (skill: ResolvedSkill) => skill.traits.length ? traitCards[skill.traits[0].id].element : skill.element;
