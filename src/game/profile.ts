import type { Sailor } from './characters';
import { equipmentSetProgress, equipmentSlots, findEquipment, type EquipmentId, type EquipmentSlot } from './equipment';

export type GameLanguage = 'ko' | 'en';

export const profileKey = 'crimson-rose-crew.profile.v1';

export const shopItems = [
  { id: 'health', name: '튼튼한 조끼', glyph: '✚', description: '시작 최대 체력 +10', basePrice: 4, stat: 'maxHealth', amount: 10 },
  { id: 'damage', name: '정비된 무기', glyph: '✷', description: '시작 공격력 +3', basePrice: 5, stat: 'damage', amount: 3 },
  { id: 'pickup', name: '선원의 주머니', glyph: '◈', description: '시작 수집 반경 +12', basePrice: 6, stat: 'pickupRadius', amount: 12 },
] as const;
export const maxShopLevel = 3;
type ShopItem = typeof shopItems[number];
type ShopId = ShopItem['id'];

export interface Profile {
  coins: number;
  upgrades: Record<ShopId, number>;
  clearedStages: string[];
  ownedEquipment: EquipmentId[];
  equipped: Partial<Record<EquipmentSlot, EquipmentId>>;
  settings: { language: GameLanguage; sound: boolean; bgmVolume: number; reducedEffects: boolean; autoAim: boolean };
}

const defaults: Profile = {
  coins: 0, upgrades: { health: 0, damage: 0, pickup: 0 }, clearedStages: [], ownedEquipment: [], equipped: {},
  settings: { language: 'ko', sound: true, bgmVolume: 100, reducedEffects: false, autoAim: true },
};
let fallback = defaults;
let storageUnavailable = false;

function wholeNumber(value: unknown, maximum = Number.MAX_SAFE_INTEGER) {
  return typeof value === 'number' && Number.isSafeInteger(value) ? Math.max(0, Math.min(maximum, value)) : 0;
}

export function readProfile(): Profile {
  if (storageUnavailable) return fallback;
  let raw: string | null;
  try {
    raw = localStorage.getItem(profileKey);
  } catch {
    storageUnavailable = true;
    return fallback;
  }
  if (!raw) return defaults;

  try {
    const saved = JSON.parse(raw) as (Partial<Profile> & { settings?: { autoAttack?: boolean } }) | null;
    const owned = new Set<EquipmentId>();
    if (Array.isArray(saved?.ownedEquipment)) {
      for (const id of saved.ownedEquipment) {
        const gear = findEquipment(id);
        if (gear) owned.add(gear.id);
      }
    }
    const equipped: Profile['equipped'] = {};
    for (const slot of equipmentSlots) {
      const gear = findEquipment(saved?.equipped?.[slot.id]);
      if (gear?.slot.id === slot.id && owned.has(gear.id)) equipped[slot.id] = gear.id;
    }
    return {
      coins: wholeNumber(saved?.coins),
      upgrades: {
        health: wholeNumber(saved?.upgrades?.health, maxShopLevel),
        damage: wholeNumber(saved?.upgrades?.damage, maxShopLevel),
        pickup: wholeNumber(saved?.upgrades?.pickup, maxShopLevel),
      },
      clearedStages: Array.isArray(saved?.clearedStages) ? saved.clearedStages.filter((id) => typeof id === 'string') : [],
      ownedEquipment: [...owned],
      equipped,
      settings: {
        language: saved?.settings?.language === 'en' ? 'en' : 'ko',
        sound: saved?.settings?.sound !== false,
        bgmVolume: Number.isSafeInteger(saved?.settings?.bgmVolume)
          ? wholeNumber(saved?.settings?.bgmVolume, 100) : defaults.settings.bgmVolume,
        reducedEffects: saved?.settings?.reducedEffects === true,
        autoAim: (saved?.settings?.autoAim ?? saved?.settings?.autoAttack) !== false,
      },
    };
  } catch {
    return defaults;
  }
}

export function updateProfile(change: (profile: Profile) => Profile): Promise<Profile> {
  const save = () => {
    const updated = change(readProfile());
    fallback = updated;
    if (!storageUnavailable) {
      try {
        localStorage.setItem(profileKey, JSON.stringify(updated));
      } catch {
        storageUnavailable = true;
      }
    }
    return updated;
  };

  return navigator.locks ? navigator.locks.request(profileKey, save) : Promise.resolve(save());
}

export function shopPrice(item: ShopItem, level: number) {
  return item.basePrice + level * 4;
}

export function buyUpgrade(profile: Profile, id: string): Profile {
  const item = shopItems.find((candidate) => candidate.id === id);
  if (!item) return profile;
  const level = profile.upgrades[item.id];
  const price = shopPrice(item, level);
  if (level >= maxShopLevel || profile.coins < price) return profile;

  return { ...profile, coins: profile.coins - price, upgrades: { ...profile.upgrades, [item.id]: level + 1 } };
}

export function buyEquipment(profile: Profile, id: string): Profile {
  const gear = findEquipment(id);
  if (!gear || profile.ownedEquipment.includes(gear.id) || profile.coins < gear.rarity.price) return profile;
  return { ...profile, coins: profile.coins - gear.rarity.price, ownedEquipment: [...profile.ownedEquipment, gear.id] };
}

export function toggleEquipment(profile: Profile, id: string): Profile {
  const gear = findEquipment(id);
  if (!gear || !profile.ownedEquipment.includes(gear.id)) return profile;
  const equipped = { ...profile.equipped };
  if (equipped[gear.slot.id] === gear.id) delete equipped[gear.slot.id];
  else equipped[gear.slot.id] = gear.id;
  return { ...profile, equipped };
}

export function startingLoadout(sailor: Sailor, profile: Profile) {
  const stats = { ...sailor.stats };
  const weapon = sailor.id === 'captain' ? findEquipment(profile.equipped.weapon)?.weapon : undefined;
  if (weapon) {
    stats.range = weapon.range;
    stats.cooldown = weapon.cooldown;
  }
  for (const item of shopItems) stats[item.stat] += item.amount * profile.upgrades[item.id];
  for (const id of Object.values(profile.equipped)) {
    const gear = findEquipment(id);
    if (gear) stats[gear.stat] += gear.amount;
  }
  for (const { activeBonuses } of equipmentSetProgress(profile.equipped)) {
    for (const { stat, amount, multiplier } of activeBonuses) {
      if (multiplier) stats[stat] *= amount;
      else stats[stat] += amount;
    }
  }
  return { stats, weapon };
}
