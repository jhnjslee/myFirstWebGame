import type { Stats } from './characters';

export const equipmentSlots = [
  { id: 'head', label: '머리', glyph: '▴', stat: 'armor', statLabel: '방어력', names: ['선원의 두건', '바람잡이 삼각모', '폭풍 지휘관의 모자', '붉은장미 왕관'], amounts: [1, 2, 3, 5] },
  { id: 'chest', label: '가슴', glyph: '▣', stat: 'maxHealth', statLabel: '최대 체력', names: ['갑판 조끼', '항해자의 외투', '파도막이 흉갑', '심해 수호자의 코트'], amounts: [12, 22, 36, 54] },
  { id: 'legs', label: '하체', glyph: '▥', stat: 'speed', statLabel: '이동 속도', names: ['튼튼한 작업 바지', '바람길 장화', '질풍의 각반', '폭풍을 밟는 장화'], amounts: [8, 16, 26, 40] },
  { id: 'weapon', label: '무기', glyph: '✷', stat: 'damage', statLabel: '공격력', names: ['연습용 무기', '푸른강철 무기', '선장의 제련 무기', '심홍의 유산'], amounts: [3, 6, 10, 16] },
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
export type EquipmentId = `${EquipmentSlot}-${EquipmentRarity}`;

export interface Equipment {
  id: EquipmentId;
  name: string;
  slot: typeof equipmentSlots[number];
  rarity: typeof equipmentRarities[number];
  stat: keyof Stats;
  amount: number;
}

export const equipmentCatalog: readonly Equipment[] = equipmentSlots.flatMap((slot) => equipmentRarities.map((rarity, index) => ({
  id: `${slot.id}-${rarity.id}` as EquipmentId,
  name: slot.names[index], slot, rarity, stat: slot.stat, amount: slot.amounts[index],
})));

export function findEquipment(id: unknown): Equipment | undefined {
  return equipmentCatalog.find((gear) => gear.id === id);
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
