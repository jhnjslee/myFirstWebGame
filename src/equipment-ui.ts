import { equipmentCatalog, equipmentSetProgress, equipmentSlots, findEquipment, type Equipment } from './game/equipment';
import type { Profile } from './game/profile';

function equipmentDetails(gear: Equipment) {
  const weapon = gear.weapon;
  return `<span class="equipment-info"><span class="equipment-icon" aria-hidden="true">${gear.slot.glyph}</span>
    <span><strong>${gear.name}</strong><small><span class="equipment-rank">${gear.rarity.label}</span> · ${gear.slot.label} · ${gear.slot.statLabel} +${gear.amount}</small>
    <small class="item-set-name">${gear.set.name} 세트</small>
    ${weapon ? `<small>이정훈 · ${weapon.label} · 범위 ${weapon.range} · 쿨타임 ${weapon.cooldown.toFixed(2)}초</small>` : ''}</span></span>`;
}

export function equipmentShopMarkup(profile: Profile, slot: string) {
  return equipmentCatalog.filter((gear) => gear.slot.id === slot).map((gear) => {
    const owned = profile.ownedEquipment.includes(gear.id);
    const canBuy = !owned && profile.coins >= gear.rarity.price;
    const label = owned ? '보유 중' : canBuy ? '구매' : '코인 부족';
    const price = `${gear.rarity.price}코인`;
    return `<article class="shop-card equipment-card" data-rarity="${gear.rarity.id}">
      ${equipmentDetails(gear)}<span class="shop-offer">${owned ? '' : `<span class="shop-cost">${price}</span>`}
      <button type="button" id="shop-${gear.id}" class="secondary" data-buy-equipment="${gear.id}" aria-label="${gear.name} ${label}${owned ? '' : ` ${price}`}" ${canBuy ? '' : 'disabled'}>${label}</button></span>
    </article>`;
  }).join('');
}

export function equippedSlotsMarkup(profile: Profile) {
  return equipmentSlots.map((slot) => {
    const gear = findEquipment(profile.equipped[slot.id]);
    return `<div class="equipment-slot"${gear ? ` data-rarity="${gear.rarity.id}"` : ''}>
      <span class="equipment-icon" aria-hidden="true">${slot.glyph}</span><span>${slot.label}</span><strong>${gear?.name ?? '미장착'}</strong>
    </div>`;
  }).join('');
}

export function equipmentSetsMarkup(profile: Profile) {
  const sets = equipmentSetProgress(profile.equipped).sort((a, b) => b.pieces - a.pieces);
  return sets.map(({ rarity, set, pieces, activeBonuses }) => {
    const bonuses = set.bonuses.map((bonus) => {
      const active = activeBonuses.includes(bonus);
      return `<li${active ? ' class="set-bonus-active"' : ''}>
        <span>${bonus.pieces}개 장착</span> ${bonus.description}${active ? '<span class="visually-hidden"> · 적용 중</span>' : ''}
      </li>`;
    }).join('');
    return `<li class="equipment-set" data-rarity="${rarity}">
      <div class="equipment-set-heading"><strong>${set.name}</strong><span>${pieces}/${equipmentSlots.length} 장착</span></div>
      <ul>${bonuses}</ul>
    </li>`;
  }).join('');
}

export function inventoryMarkup(profile: Profile) {
  if (profile.ownedEquipment.length === 0) return '<p class="menu-copy">아직 보유한 장비가 없습니다. 상점에서 구입하거나 전투에서 장비 상자를 찾아보세요.</p>';
  return equipmentCatalog.filter((gear) => profile.ownedEquipment.includes(gear.id)).map((gear) => {
    const equipped = profile.equipped[gear.slot.id] === gear.id;
    return `<article class="shop-card equipment-card" data-rarity="${gear.rarity.id}">
      ${equipmentDetails(gear)}<button type="button" id="equip-${gear.id}" class="secondary" data-equip="${gear.id}" aria-label="${gear.name} ${equipped ? '해제' : '장착'}" aria-pressed="${equipped}">${equipped ? '해제' : '장착'}</button>
    </article>`;
  }).join('');
}

export function equipmentResultMarkup(ids: readonly string[]) {
  const gear = ids.map(findEquipment).filter((item) => item !== undefined);
  if (gear.length === 0) return '<p>이번 전투에서 얻은 새 장비가 없습니다.</p>';
  return `<h3 id="result-loot-title">획득 장비</h3><ul tabindex="0" data-menu-scroll aria-labelledby="result-loot-title">${gear.map((item) => `<li data-rarity="${item.rarity.id}">${equipmentDetails(item)}</li>`).join('')}</ul>`;
}
