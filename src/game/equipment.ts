import type { Stats } from './characters';

export const equipmentSlots = [
  { id: 'head', label: '머리', glyph: '▴', stat: 'armor', statLabel: '방어력', names: ['선원의 두건', '바람잡이 삼각모', '폭풍 지휘관의 모자', '붉은장미 왕관'], amounts: [1, 2, 3, 5] },
  { id: 'chest', label: '가슴', glyph: '▣', stat: 'maxHealth', statLabel: '최대 체력', names: ['갑판 조끼', '항해자의 외투', '파도막이 흉갑', '심해 수호자의 코트'], amounts: [12, 22, 36, 54] },
  { id: 'legs', label: '하체', glyph: '▥', stat: 'speed', statLabel: '이동 속도', names: ['튼튼한 작업 바지', '바람길 장화', '질풍의 각반', '폭풍을 밟는 장화'], amounts: [8, 16, 26, 40] },
  { id: 'weapon', label: '무기', glyph: '✷', stat: 'damage', statLabel: '공격력', names: ['연습용 장검', '푸른강철 장검', '선장의 제련 장검', '심홍의 유산'], amounts: [3, 6, 10, 16] },
  { id: 'accessory', label: '악세사리', glyph: '◈', stat: 'pickupRadius', statLabel: '수집 반경', names: ['구리 펜던트', '자석 나침반', '별빛의 목걸이', '바다의 심장'], amounts: [12, 24, 40, 60] },
] as const;

export const equipmentRarities = [
  { id: 'common', label: '일반', price: 8 },
  { id: 'rare', label: '희귀', price: 20 },
  { id: 'epic', label: '영웅', price: 46 },
  { id: 'legendary', label: '전설', price: 90 },
] as const;

export type EquipmentSlot = typeof equipmentSlots[number]['id'];
type EquipmentRarity = typeof equipmentRarities[number]['id'];
export type WeaponKind = 'sword' | 'dagger' | 'pistol';
export type EquipmentId = `${EquipmentSlot}-${EquipmentRarity}` | `weapon-${Exclude<WeaponKind, 'sword'>}-${EquipmentRarity}`;

export interface WeaponAttack {
  kind: WeaponKind;
  label: string;
  description: string;
  range: number;
  cooldown: number;
}

const weaponTypes = [
  { kind: 'sword', label: '장검', description: '넓은 부채꼴을 베어 적 여럿을 맞힙니다.', ranges: [112, 124, 139, 155], cooldowns: [.78, .74, .69, .63] },
  { kind: 'dagger', label: '단검', description: '가까운 정면을 짧고 빠르게 찌릅니다.', names: ['갑판 단검', '순풍 단검', '폭풍송곳', '붉은 가시'], ranges: [73, 83, 94, 106], cooldowns: [.49, .45, .40, .36] },
  { kind: 'pistol', label: '총', description: '조준 방향으로 탄환을 한 발 쏩니다. 처음 맞은 적에게 피해를 줍니다.', names: ['선원의 권총', '순풍 화승총', '폭풍 방아쇠', '심홍의 격발'], ranges: [248, 280, 316, 355], cooldowns: [1.06, .98, .89, .81] },
] as const;

interface SetBonus {
  pieces: 2 | 3 | 5;
  stat: keyof Stats;
  amount: number;
  description: string;
  multiplier?: true;
}

interface EquipmentSet {
  name: string;
  bonuses: readonly SetBonus[];
}

const equipmentSets: Record<EquipmentRarity, EquipmentSet> = {
  common: { name: '갑판 근무', bonuses: [
    { pieces: 2, stat: 'maxHealth', amount: 8, description: '최대 체력 +8' },
    { pieces: 3, stat: 'armor', amount: 1, description: '방어력 +1' },
    { pieces: 5, stat: 'damage', amount: 3, description: '공격력 +3' },
  ] },
  rare: { name: '순풍 항해', bonuses: [
    { pieces: 2, stat: 'pickupRadius', amount: 12, description: '수집 반경 +12' },
    { pieces: 3, stat: 'speed', amount: 9, description: '이동 속도 +9' },
    { pieces: 5, stat: 'experienceMultiplier', amount: .2, description: '경험치 배율 +20%p' },
  ] },
  epic: { name: '폭풍 지휘관', bonuses: [
    { pieces: 2, stat: 'damage', amount: 4, description: '공격력 +4' },
    { pieces: 3, stat: 'range', amount: 14, description: '공격 범위 +14' },
    { pieces: 5, stat: 'cooldown', amount: .88, multiplier: true, description: '기본 공격 쿨타임 −12%' },
  ] },
  legendary: { name: '붉은장미 선장', bonuses: [
    { pieces: 2, stat: 'armor', amount: 2, description: '방어력 +2' },
    { pieces: 3, stat: 'damage', amount: 8, description: '공격력 +8' },
    { pieces: 5, stat: 'maxHealth', amount: 25, description: '최대 체력 +25' },
  ] },
};

export interface Equipment {
  id: EquipmentId;
  name: string;
  slot: typeof equipmentSlots[number];
  rarity: typeof equipmentRarities[number];
  set: EquipmentSet;
  weapon?: WeaponAttack;
  stat: keyof Stats;
  amount: number;
}

export const equipmentCatalog: readonly Equipment[] = equipmentSlots.flatMap((slot) => equipmentRarities.flatMap((rarity, index) => {
  const gear: Equipment = {
    id: `${slot.id}-${rarity.id}`, name: slot.names[index], slot, rarity,
    set: equipmentSets[rarity.id], stat: slot.stat, amount: slot.amounts[index],
  };
  if (slot.id !== 'weapon') return [gear];
  return weaponTypes.map((type): Equipment => ({
    ...gear,
    id: type.kind === 'sword' ? gear.id : `weapon-${type.kind}-${rarity.id}`,
    name: 'names' in type ? type.names[index] : gear.name,
    weapon: { kind: type.kind, label: type.label, description: type.description, range: type.ranges[index], cooldown: type.cooldowns[index] },
  }));
}));

export function findEquipment(id: unknown): Equipment | undefined {
  return equipmentCatalog.find((gear) => gear.id === id);
}

export function equipmentSetProgress(equipped: Readonly<Partial<Record<EquipmentSlot, EquipmentId>>>) {
  const counts = new Map<EquipmentSet, number>();
  for (const slot of equipmentSlots) {
    const gear = findEquipment(equipped[slot.id]);
    if (gear?.slot.id !== slot.id) continue;
    counts.set(gear.set, (counts.get(gear.set) ?? 0) + 1);
  }
  return equipmentRarities.map(({ id }) => {
    const set = equipmentSets[id];
    const pieces = counts.get(set) ?? 0;
    return { rarity: id, set, pieces, activeBonuses: set.bonuses.filter((bonus) => pieces >= bonus.pieces) };
  });
}

// Rows are stage numbers 1–10. Values are basis points conditional on a chest drop.
const rarityByStage = [
  [9400, 570, 29, 1], [9000, 940, 58, 2], [8600, 1300, 96, 4], [8200, 1640, 153, 7],
  [7800, 1980, 207, 13], [7300, 2400, 277, 23], [6800, 2750, 410, 40],
  [6200, 3150, 585, 65], [5600, 3500, 800, 100], [5000, 3800, 1050, 150],
];

export function rollEquipmentDrop(stage: number, excluded: ReadonlySet<EquipmentId>, random: () => number) {
  const stageIndex = Math.min(rarityByStage.length - 1, Math.max(0, stage - 1));
  const dropChance = (15 + stageIndex * 2) / 10_000;
  if (excluded.size >= equipmentCatalog.length || random() >= dropChance) return;
  return rollChestEquipment(stage, excluded, random);
}

export function rollChestEquipment(stage: number, excluded: ReadonlySet<EquipmentId>, random: () => number) {
  if (excluded.size >= equipmentCatalog.length) return;
  const stageIndex = Math.min(rarityByStage.length - 1, Math.max(0, stage - 1));
  const weights = rarityByStage[stageIndex];
  let roll = random() * 10_000;
  const rarity = equipmentRarities.find((_, index) => {
    roll -= weights[index];
    return roll < 0;
  });
  if (!rarity) return;

  const candidates = equipmentCatalog.filter((gear) => gear.rarity.id === rarity.id && !excluded.has(gear.id));
  if (candidates.length === 0) return;
  return candidates[Math.floor(random() * candidates.length)];
}
