import { sailorFor } from './dungeon-arena';
import { cardKind, gameCard } from './dungeon-card-view';
import { heroPortrait } from './dungeon-hero-art';
import { growthDetails, growthMap } from './expedition-growth-view';
import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { crewIds, rooms, type CrewId } from './game/dungeon/chapter';
import { expeditionBalance } from './game/dungeon/expedition-balance';
import { cardOptions, equippedCard, spareCards, upgradeCost, type LoadoutSlot, type ResolvedSkill } from './game/dungeon/expedition-build';
import { cardFor, cardIds, expeditionJobs, type CardId } from './game/dungeon/expedition-cards';
import { freePoints } from './game/dungeon/expedition-growth';
import { statusLabels, type ExpeditionRun } from './game/dungeon/expedition-state';
import { canOrganize, expeditionStep } from './game/dungeon/expedition';

export interface ExpeditionSelection {
  crew?: CrewId;
  recruit?: number;
  slot?: LoadoutSlot;
  result?: number;
  utility?: 'reward' | 'shop' | 'pack' | 'route';
  offer?: CardId;
  flippedReward?: number;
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
    const face = `${portrait(crew)}<div class="exp-roster-copy"><strong>${sailor.name}</strong>${active ? `<small>각성 ${freePoints(run.growth[crew])}P</small>` : ''}
      <span class="exp-hp-text"><b data-value="hp">${hero.hp}</b>/${hero.maxHp}</span><meter min="0" max="${hero.maxHp}" value="${hero.hp}" aria-label="${sailor.name} 체력"></meter></div>`;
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
    if (node.dataset.down !== String(!hero.hp)) node.dataset.down = String(!hero.hp);
    if (root.dataset.theme === 'prison') {
      const danger = String(hero.hp > 0 && hero.hp <= hero.maxHp * .25);
      if (node.dataset.danger !== danger) node.dataset.danger = danger;
    }
    const meter = node.querySelector('meter')!;
    if (meter.value !== hero.hp) {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        meter.animate([{ filter: hero.hp < meter.value ? 'brightness(1.8) sepia(1)' : 'brightness(1.6)' }, { filter: 'none' }], 190);
      meter.value = hero.hp;
      node.querySelector('[data-value="hp"]')!.textContent = String(hero.hp);
    }
    const labels = statusLabels(hero).join(' · ');
    const status = node.querySelector('.exp-unit-status')!;
    if (status.textContent !== labels) status.textContent = labels;
    for (const [index, skill] of hero.skills.entries()) {
      if (!skill) continue;
      const cell = node.querySelector<HTMLElement>(`[data-skill-slot="${index}"] i`);
      if (cell) cell.style.setProperty('--cooldown', `${Math.min(100, Math.max(0, (hero.ready[index] - run.tick) * expeditionStep / (skill.cooldown * (1 - skill.fleetHaste)) * 100))}%`);
    }
  }
}

export function skillDetails(skill: ResolvedSkill | null) {
  if (!skill) return '';
  const support = skill.cast === 'heal' || skill.cast === 'shield' || skill.cast === 'buff';
  return `<p class="exp-reading"><strong>${skill.name}</strong><small>${support ? '효과' : '위력'} ${Math.round(skill.power)} · 사거리 ${Math.round(skill.reach * 100)} · ${(skill.cooldown * (1 - skill.fleetHaste)).toFixed(2)}초
    ${skill.radius > 0 ? ` · 범위 ${Math.round(skill.radius * 100)}` : ''}</small><span>${skill.detail}</span></p>`;
}

function cardSlot(run: ExpeditionRun, crew: CrewId, slot: LoadoutSlot, active?: LoadoutSlot) {
  const current = equippedCard(run.builds[crew], slot);
  const key = slotKey(slot);
  const hasCards = cardOptions(run.builds, run.inventory, crew, slot).length > 0;
  return raidButton(`slot-${key}`, current ? `${skillIcon(current)}<span>${cardFor(current).name}${run.inventory.upgrades[current] ? ' +' + run.inventory.upgrades[current] : ''}</span>` : `${pixelIcon('plus')}<span>${cardKind[slot.kind]}</span>`,
    `class="exp-slot" data-build-slot="${key}" data-ready="${hasCards}" aria-pressed="${active && slotKey(active) === key || false}"
    aria-label="${slot.index + 1}번 ${cardKind[slot.kind]} 슬롯${current ? ' · ' + cardFor(current).name : ''}"`);
}

export function contextMarkup(run: ExpeditionRun, selection: ExpeditionSelection, reveal: boolean) {
  const { crew, recruit, slot, result: selectedResult } = selection;
  if (recruit !== undefined) {
    const stock = [...crewIds].sort((a,b) => Number(run.roster.includes(a)) - Number(run.roster.includes(b)));
    return `<header><h2>출전 선원</h2>${iconButton('close-context', '닫기', 'cross')}</header><section class="exp-context-body exp-recruits">
      ${stock.map((id) => raidButton(`recruit-${id}`, `${portrait(id)}<span><strong>${sailorFor(id).name}</strong><small>${run.roster.includes(id) ? '출전 중 · ' : ''}${expeditionJobs[id].name} · 각성 ${freePoints(run.growth[id])}P</small></span>`, `data-job="${id}" ${run.roster.includes(id) ? 'disabled' : ''}`)).join('')}
      ${!stock.length ? '<p>모든 선원이 출전 중입니다.</p>' : ''}</section>`;
  }
  if (!crew) return '';
  const hero = run.party.find((entry) => entry.crew === crew)!;
  const build = run.builds[crew];
  const record = run.growth[crew];
  const pairs = build.pairs.map((_, index) => {
    const result = hero.skills[index];
    return `<div class="exp-pair">${cardSlot(run, crew, { kind: 'base', index }, slot)}${pixelIcon('plus')}${cardSlot(run, crew, { kind: 'link', index }, slot)}${pixelIcon('arrow')}
      ${raidButton(`result-${index}`, result ? `${skillIcon(result.base)}<span>${result.name}</span>` : '—', `class="exp-slot exp-result" data-result="${index}" ${result ? `title="${result.name}"` : 'disabled'}`)} </div>`;
  }).join('');
  const options = slot ? cardOptions(run.builds, run.inventory, crew, slot) : [];
  const current = slot && equippedCard(build, slot);
  const resultIndex = slot && slot.kind !== 'trait' ? slot.index : selectedResult;
  const detail = resultIndex === undefined ? null : hero.skills[resultIndex];
  const note = current ? cardFor(current) : undefined;
  const buildChoices = options.length ? `<div class="exp-card-gallery" data-reveal="${reveal}" aria-label="장착 가능한 카드">${options.map((id, index) =>
    gameCard(`card-${id}`, id, cardOptionsFor(run, id, index))).join('')}</div>` : '';
  return `<header class="exp-crew-header">${portrait(crew, false)}
    <div>${jobMark(crew)}<h2>${sailorFor(crew).name}</h2><small>${expeditionJobs[crew].name} · 각성 ${freePoints(record)}P</small>
      </div>
    <div class="exp-stats"><span>${pixelIcon('heart')} ${hero.hp}/${hero.maxHp}</span><span>${pixelIcon('sword')} ${+hero.damage.toFixed(2)}</span><span>${pixelIcon('shield')} ${hero.armor}</span></div>
    <div class="exp-crew-tools">${iconButton('growth', '각성 트리', 'star', `data-notify="${freePoints(record) > 0}"`)}${iconButton('close-context', '닫기', 'cross')}</div>
  </header><div class="exp-build-columns">
    <section class="exp-context-body exp-build-slots">
      <div class="exp-combination-labels"><span>기본</span><span>연계</span><strong>결과</strong></div><div class="exp-pairs">${pairs}</div>
      <h3>특성</h3><div class="exp-traits">${build.traits.map((_, index) => cardSlot(run, crew, { kind: 'trait', index }, slot)).join('')}</div>
    </section>
    <section class="exp-pick" aria-label="카드 편성">
      ${slot ? `<header class="exp-pick-title"><h3>${slot.index + 1}번 ${cardKind[slot.kind]}${note ? ` · ${note.name}` : ''}</h3>${current ? raidButton('unequip', '해제') : ''}</header>
        <div class="exp-choice-body">${buildChoices}
          ${!options.length && !current ? `<p class="exp-muted">${slot.kind === 'link' && !build.pairs[slot.index].base ? '기본 스킬을 먼저 장착하세요.' : '장착 가능한 카드가 없습니다.'}</p>` : ''}
          ${detail ? skillDetails(detail) : note ? `<p class="exp-reading"><strong>${note.name}</strong><span>${note.detail}</span></p>` : ''}</div>` :
        `<div class="exp-choice-body">${detail ? skillDetails(detail) : '<p class="exp-muted">슬롯을 선택하세요.</p>'}</div>`}
      <footer class="exp-crew-edit">${raidButton('replace', `${pixelIcon('swap')} 교체`, crewIds.every((id) => run.roster.includes(id)) ? 'disabled' : '')}
        ${raidButton('remove', '출전 해제')}</footer>
    </section>
  </div>`;
}

export function utilityMarkup(run: ExpeditionRun, selection: ExpeditionSelection) {
  const close = iconButton('close-utility', '닫기', 'cross');
  const footer = (controls: string) => controls ? `<footer class="exp-utility-footer">${controls}</footer>` : '';
  const heading = (title: string) => `<header><h2>${title}</h2>${close}</header>`;
  if (selection.utility === 'route') return `${heading('던전 항로')}<ol class="exp-rooms">${rooms.map((room, index) =>
    `<li aria-current="${index === run.room ? 'step' : 'false'}">${pixelIcon(roomIcon(room))}<div><strong>${room.name}</strong><small>${room.brief}</small></div></li>`).join('')}</ol>`;
  if (selection.utility === 'reward') {
    const cards = run.reward.map((id, index) => {
      if (run.rewardRevealed.includes(index)) return `<div class="exp-reward-face"><div class="exp-reward-turn" data-turn="${selection.flippedReward === index}">
        <div class="exp-reward-cover" aria-hidden="true">${pixelIcon('wheel')}</div>
        <div class="exp-reward-front">${gameCard(`revealed-${index}`, id, { index, rank: run.inventory.upgrades[id], disabled: true })}</div>
        </div></div>`;
      return raidButton(`reward-${index}`, `${pixelIcon('wheel')}`,
        `class="exp-reward-back" aria-label="${index + 1}번 보상 카드 뒤집기" ${run.rewardPicks ? '' : 'disabled'}`);
    });
    return `${heading('전리품')}<section class="exp-shop-body"><p class="exp-reward-count" aria-live="polite">
      ${run.rewardPicks ? `뒤집을 카드 ${run.rewardPicks}장` : `${run.rewardRevealed.length}장 획득`}${run.soulstoneDrop && run.rewardRevealed.length ? ' · 영혼석 +1' : ''}</p>
      <div class="exp-blind-rewards">${cards.join('')}</div></section>`;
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

export function growthMarkup(run: ExpeditionRun, crew: CrewId, selected: string) {
  const fleet = selected.startsWith('fleet:');
  const tree = fleet ? 'fleet' : crew;
  const record = run.growth[tree];
  const node = fleet ? selected.slice(6) : selected;
  return `<header>${portrait(crew)}<div><h2>${fleet ? '선단' : sailorFor(crew).name + ' 각성'}</h2><small>${fleet ? '영혼석' : '각성 포인트'} ${freePoints(record)}</small></div>
      ${raidButton(fleet ? 'node-vitality' : 'node-fleet:physical',fleet ? '각성' : '선단')}
      ${iconButton('close-growth', '닫기', 'cross')}</header>
    <div class="exp-growth-layout"><section class="exp-growth-map" aria-label="성장 노드">${growthMap(tree, record, node, fleet ? 'fleet:' : '')}</section>
      <section class="exp-growth-info">${growthDetails(tree, record, node, 'unlock', fleet ? 'fleet:' : '')}</section></div>`;
}
