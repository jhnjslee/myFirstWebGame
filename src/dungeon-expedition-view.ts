import { sailorFor } from './dungeon-arena';
import { cardKind, gameCard } from './dungeon-card-view';
import { heroPortrait } from './dungeon-hero-art';
import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { crewIds, rooms, type CrewId } from './game/dungeon/chapter';
import { expeditionBalance } from './game/dungeon/expedition-balance';
import { buildWithCard, cardOptions, equipIssue, equippedCard, resolveSkill, spareCards, upgradeCost, type LoadoutSlot, type ResolvedSkill } from './game/dungeon/expedition-build';
import { cardFor, cardIds, expeditionJobs, type CardId } from './game/dungeon/expedition-cards';
import { crewLevel, freePoints, growthTrees } from './game/dungeon/expedition-growth';
import { statusLabels, type ExpeditionRun } from './game/dungeon/expedition-state';
import { canOrganize, expeditionStep } from './game/dungeon/expedition';

export interface ExpeditionSelection {
  crew?: CrewId;
  recruit?: number;
  slot?: LoadoutSlot;
  card?: CardId;
  utility?: 'reward' | 'shop' | 'pack' | 'route';
  offer?: CardId;
}

export const iconButton = (id: string, label: string, icon: DungeonIcon, attributes = '') =>
  raidButton(id, id.startsWith('close-') ? '<span class="exp-x" aria-hidden="true"></span>' : pixelIcon(icon), `class="exp-icon" aria-label="${label}" title="${label}" ${attributes}`);
const roomIcon = (room: (typeof rooms)[number]) => room.encounters === 'final' ? 'boss' : { combat: 'sword', event: 'event', rest: 'rest', treasure: 'chest' }[room.kind] as DungeonIcon;
export const slotKey = ({ kind, index }: LoadoutSlot) => `${kind}-${index}`;
export const portrait = (crew: CrewId, compact = true) => heroPortrait(crew, compact);
const cardOptionsFor = (run: ExpeditionRun, id: CardId, index = 0) => ({ rank: run.inventory.upgrades[id], count: spareCards(run.inventory, run.builds, id), index });

export function routeMarkup(room: number) {
  return `<ol class="exp-route" aria-label="던전 진행도">${rooms.map((entry, index) => `<li data-visited="${index < room}" ${index === room ? 'aria-current="step"' : ''} title="${entry.name}">${pixelIcon(roomIcon(entry))}</li>`).join('')}</ol>`;
}

export function rosterMarkup(run: ExpeditionRun, selection: ExpeditionSelection) {
  return run.roster.map((crew, slot) => {
    if (!crew) return canOrganize(run) ? raidButton(`crew-${slot}`, `${pixelIcon('plus')}<span>동료 추가</span>`,
      `class="exp-roster-empty" aria-label="${slot + 1}번 출전 슬롯" aria-pressed="${selection.recruit === slot}"`) : '';
    const hero = run.party.find((entry) => entry.crew === crew)!;
    const sailor = sailorFor(crew);
    const active = canOrganize(run);
    const face = `${portrait(crew)}<div class="exp-roster-copy"><strong>${sailor.name}</strong><small>Lv.${crewLevel(run.growth[crew])}</small>
      <span class="exp-hp-text"><b data-value="hp">${hero.hp}</b> / ${hero.maxHp}</span><meter min="0" max="${hero.maxHp}" value="${hero.hp}" aria-label="${sailor.name} 체력"></meter></div>`;
    return `<div class="exp-sailor" id="raid-vital-${crew}" data-job="${crew}" data-down="${!hero.hp}">
      ${active ? raidButton(`crew-${slot}`, face, `aria-pressed="${selection.crew === crew && selection.recruit === undefined}"`) : `<div class="exp-roster-face">${face}</div>`}
      <small class="exp-unit-status">${statusLabels(hero).join(' · ')}</small>${active ? '' : `<div class="exp-cooldowns">${hero.skills.map((skill, index) =>
        skill ? `<span data-skill-slot="${index}" title="${skill.name}" aria-label="${skill.name}">${skillIcon(skill.base)}<i></i></span>` : '').join('')}</div>`}
    </div>`;
  }).join('');
}

export function updateVitals(root: HTMLElement, run: ExpeditionRun) {
  for (const hero of run.party) {
    const node = root.querySelector<HTMLElement>(`#raid-vital-${hero.crew}`);
    if (!node) continue;
    node.dataset.down = String(!hero.hp);
    const meter = node.querySelector('meter')!;
    if (meter.value !== hero.hp) {
      meter.value = hero.hp;
      node.querySelector('[data-value="hp"]')!.textContent = String(hero.hp);
    }
    const labels = statusLabels(hero).join(' · ');
    const status = node.querySelector('.exp-unit-status')!;
    if (status.textContent !== labels) status.textContent = labels;
    for (const [index, skill] of hero.skills.entries()) {
      if (!skill) continue;
      const cell = node.querySelector<HTMLElement>(`[data-skill-slot="${index}"] i`);
      if (cell) cell.style.setProperty('--cooldown', `${Math.min(100, Math.max(0, (hero.ready[index] - run.tick) * expeditionStep / skill.cooldown * 100))}%`);
    }
  }
}

export function skillDetails(skill: ResolvedSkill | null) {
  if (!skill) return '';
  const support = skill.cast === 'heal' || skill.cast === 'shield' || skill.cast === 'buff';
  return `<p class="exp-reading"><strong>${skill.name}</strong><small>${support ? '효과' : '위력'} ${Math.round(skill.power)} · 사거리 ${Math.round(skill.reach * 100)} · ${skill.cooldown.toFixed(2)}초
    ${skill.radius > 0 ? ` · 범위 ${Math.round(skill.radius * 100)}` : ''}</small><span>${skill.detail}</span></p>`;
}

function cardSlot(run: ExpeditionRun, crew: CrewId, slot: LoadoutSlot, active?: LoadoutSlot, picked?: CardId) {
  const current = equippedCard(run.builds[crew], slot);
  const key = slotKey(slot);
  const fit = picked && !equipIssue(run.builds, run.inventory, crew, slot, picked);
  const hasCards = cardOptions(run.builds, run.inventory, crew, slot).length > 0;
  return raidButton(`slot-${key}`, current ? `${skillIcon(current)}<span>${cardFor(current).name}</span>` : `${pixelIcon('plus')}<span>${cardKind[slot.kind]}</span>`,
    `class="exp-slot" data-build-slot="${key}" data-ready="${hasCards}" data-card-fit="${Boolean(fit)}" aria-pressed="${active && slotKey(active) === key || false}"
    aria-label="${slot.index + 1}번 ${cardKind[slot.kind]} 슬롯${current ? ' · ' + cardFor(current).name : ''}"`);
}

export function contextMarkup(run: ExpeditionRun, selection: ExpeditionSelection, reveal: boolean) {
  const { crew, recruit, slot, card } = selection;
  if (recruit !== undefined) {
    const stock = crewIds.filter((id) => !run.roster.includes(id));
    return `<header><h2>출전 선원</h2>${iconButton('close-context', '닫기', 'cross')}</header><section class="exp-context-body exp-recruits">
      ${stock.map((id) => raidButton(`recruit-${id}`, `${portrait(id)}<span><strong>${sailorFor(id).name}</strong><small>${expeditionJobs[id].name} · Lv.${crewLevel(run.growth[id])}</small></span>`, `data-job="${id}"`)).join('')}
      ${!stock.length ? '<p>모든 선원이 출전 중입니다.</p>' : ''}</section>`;
  }
  if (!crew) return '';
  const hero = run.party.find((entry) => entry.crew === crew)!;
  const build = run.builds[crew];
  const record = run.growth[crew];
  const xpUnit = expeditionBalance.growth.xpPerPoint;
  const pairs = build.pairs.map((_, index) => {
    const result = hero.skills[index];
    return `<div class="exp-pair">${cardSlot(run, crew, { kind: 'base', index }, slot, card)}${pixelIcon('plus')}${cardSlot(run, crew, { kind: 'link', index }, slot, card)}${pixelIcon('arrow')}
      ${raidButton(`result-${index}`, result ? `${skillIcon(result.base)}<span>${result.name}</span>` : '—', `class="exp-slot exp-result" data-result="${index}" ${result ? `title="${result.name}"` : 'disabled'}`)} </div>`;
  }).join('');
  const options = slot ? cardOptions(run.builds, run.inventory, crew, slot) : [];
  const current = slot && equippedCard(build, slot);
  const preview = slot && card && options.includes(card) ? buildWithCard(build, slot, card) : undefined;
  const detail = slot && slot.kind !== 'trait' ? resolveSkill(preview ?? build, slot.index, run.inventory, record) : null;
  const note = card ? cardFor(card) : current ? cardFor(current) : undefined;
  return `<header class="exp-crew-header">${portrait(crew, false)}
    <div>${jobMark(crew)}<h2>${sailorFor(crew).name}</h2><small>${expeditionJobs[crew].name} · Lv.${crewLevel(record)}</small>
      <progress value="${record.xp % xpUnit}" max="${xpUnit}" aria-label="다음 레벨 경험치"></progress></div>
    <div class="exp-crew-tools">${iconButton('growth', '성장 트리', 'star', `data-notify="${freePoints(record) > 0}"`)}${iconButton('close-context', '닫기', 'cross')}</div>
  </header><section class="exp-context-body">
    <div class="exp-stats"><span>${pixelIcon('heart')} ${hero.hp}/${hero.maxHp}</span><span>${pixelIcon('sword')} ${hero.damage}</span><span>${pixelIcon('shield')} ${hero.armor}</span></div>
    <h3>스킬 조합</h3><div class="exp-pairs">${pairs}</div>
    <h3>특성</h3><div class="exp-traits">${build.traits.map((_, index) => cardSlot(run, crew, { kind: 'trait', index }, slot, card)).join('')}</div>
    ${slot ? `<section class="exp-pick"><div class="exp-pick-title"><h3>${slot.index + 1}번 ${cardKind[slot.kind]}</h3>${current ? raidButton('unequip', '해제') : ''}</div>
      ${options.length ? `<div class="raid-deck" data-reveal="${reveal}" aria-label="장착 가능한 카드">${options.map((id, index) => gameCard(`card-${id}`, id,
          { ...cardOptionsFor(run, id, index), selected: id === card })).join('')}</div>` :
        `<p class="exp-muted">${slot.kind === 'link' && !build.pairs[slot.index].base ? '기본 스킬을 먼저 장착하세요.' : '장착 가능한 카드가 없습니다.'}</p>`}
      ${detail ? skillDetails(detail) : note ? `<p class="exp-reading"><strong>${note.name}</strong><span>${note.detail}</span></p>` : ''}
      ${preview ? raidButton('equip', '장착', 'class="raid-primary exp-equip"') : ''}</section>` : ''}
    <footer class="exp-crew-edit">${raidButton('replace', `${pixelIcon('swap')} 교체`, crewIds.every((id) => run.roster.includes(id)) ? 'disabled' : '')}
      ${raidButton('remove', '출전 해제')}</footer>
  </section>`;
}

export function utilityMarkup(run: ExpeditionRun, selection: ExpeditionSelection) {
  const close = iconButton('close-utility', '닫기', 'cross');
  const footer = (controls: string) => controls ? `<footer class="exp-utility-footer">${controls}</footer>` : '';
  const heading = (title: string) => `<header><h2>${title}</h2>${close}</header>`;
  if (selection.utility === 'route') return `${heading('던전 항로')}<ol class="exp-rooms">${rooms.map((room, index) =>
    `<li aria-current="${index === run.room ? 'step' : 'false'}">${pixelIcon(roomIcon(room))}<div><strong>${room.name}</strong><small>${room.brief}</small></div></li>`).join('')}</ol>`;
  if (selection.utility === 'reward') {
    const reward = selection.offer;
    return `${heading('획득할 카드')}<section class="exp-shop-body"><div class="exp-reward-cards" data-reveal="true">${run.reward.map((id, index) =>
      gameCard(`offer-${id}`, id, { rank: run.inventory.upgrades[id], selected: id === reward, index, note: `보유 ${run.inventory.copies[id] ?? 0}장` })).join('')}</div>
      ${reward && run.reward.includes(reward) ? `<p>${cardFor(reward).detail}</p>` : ''}</section>
      ${footer(reward && run.reward.includes(reward) ? raidButton('claim', '보상 획득', 'class="raid-primary"') : '')}`;
  }
  if (selection.utility === 'shop') {
    const { price, draw } = expeditionBalance.shop;
    const focused = selection.offer && run.offers.includes(selection.offer) ? selection.offer : undefined;
    return `${heading('보급 상점')}<section class="exp-shop-body"><div class="exp-reward-cards">${run.offers.map((id, index) =>
      gameCard(`offer-${id}`, id, { ...cardOptionsFor(run, id, index), selected: selection.offer === id, note: `${price} 금화` })).join('')}</div>
      ${!run.offers.length ? '<p class="exp-muted">진열 카드가 모두 판매되었습니다.</p>' : ''}
      ${focused ? `<p>${cardFor(focused).detail}</p>` : ''}</section>${footer(
        (focused ? raidButton('buy', `구매 · ${price} 금화`, run.gold < price ? 'disabled' : '') : '') +
        raidButton('draw', `무작위 카드 · ${draw} 금화`, run.gold < draw ? 'disabled' : ''))}`;
  }
  if (selection.utility === 'pack') {
    const selected = selection.offer;
    const cost = selected && upgradeCost(run.inventory, selected);
    const affordable = selected && cost && spareCards(run.inventory, run.builds, selected) >= cost && (run.inventory.copies[selected] ?? 0) > cost;
    return `${heading('보유 카드')}<section class="exp-shop-body">
      <div class="raid-deck" aria-label="보유 카드">${cardIds.filter((id) => run.inventory.copies[id]).map((id, index) =>
        gameCard(`offer-${id}`, id, { ...cardOptionsFor(run, id, index), count: run.inventory.copies[id], selected: selected === id })).join('')}</div>
      ${selected ? `<p>${cardFor(selected).detail}</p>` : ''}
    </section>${footer(selected ? cost ? raidButton('upgrade', `강화 · 여분 ${cost}장`, affordable ? 'class="raid-primary"' : 'disabled') : '<small>최대 강화 단계</small>' : '')}`;
  }
  return '';
}

export function growthMarkup(run: ExpeditionRun, crew: CrewId) {
  const record = run.growth[crew];
  return `<header>${portrait(crew)}<div><h2>${sailorFor(crew).name} 성장</h2><small>Lv.${crewLevel(record)} · 남은 성장 포인트 ${freePoints(record)}</small></div>
      ${iconButton('close-growth', '닫기', 'cross')}</header>
    <section class="exp-growth-tree">${growthTrees[crew].map(({ label, nodes }) => `<div class="exp-branch"><h3>${label}</h3>
      ${nodes.map(({ id, label, effect, requires }) => {
        const unlocked = record.nodes.includes(id);
        const available = freePoints(record) > 0 && (!requires || record.nodes.includes(requires));
        const percentage = !['attack', 'hp', 'armor', 'pierce', 'extra'].includes(effect.stat);
        const value = percentage ? `${Math.round(effect.value * 100)}%` : effect.value;
        return raidButton(`grow-${id}`, `${pixelIcon(unlocked ? 'check' : 'star')}<span>${label}<small>+${value}</small></span>`,
          `data-unlocked="${unlocked}" ${unlocked || !available ? 'disabled' : ''}`);
      }).join('')}</div>`).join('')}</section>`;
}
