import prison from './assets/dungeon-rpg/backgrounds/stage-01/prison-corridor.png';
import { enemyArtUrl, sailorFor } from './dungeon-arena';
import { cardKind, gameCard } from './dungeon-card-view';
import { portrait, skillDetails, slotKey } from './dungeon-expedition-view';
import { heroIllustration } from './dungeon-hero-art';
import { pixelIcon, type DungeonIcon } from './dungeon-icons';
import { jobMark, raidButton, skillIcon } from './dungeon-raid-view';
import { crewIds, dungeonName, enemies, rooms, type CrewId, type EnemyId } from './game/dungeon/chapter';
import { expeditionBalance } from './game/dungeon/expedition-balance';
import { buildWithCard, cardOptions, characterStats, equippedCard, resolveSkill, spareCards, upgradeCost,
  type CharacterBuild, type LoadoutSlot } from './game/dungeon/expedition-build';
import { cardFor, cardIds, expeditionJobs, type CardId, type Weapon } from './game/dungeon/expedition-cards';
import { crewLevel, freePoints, growthStats, growthTrees, type ExpeditionGrowth } from './game/dungeon/expedition-growth';
import { cardForJob, expeditionLedgerBalance, type CardKind, type ExpeditionProfile } from './game/dungeon/expedition-profile';
import { expeditionStep, roomWaves } from './game/dungeon/expedition';

export const hubTabs = {
  route: { title: '항해실', icon: 'map' },
  crew: { title: '선원실', icon: 'crew' },
  growth: { title: '훈련실', icon: 'star' },
  vault: { title: '보물창고', icon: 'chest' },
  trade: { title: '교역소', icon: 'bag' },
  journal: { title: '항해 일지', icon: 'book' },
  settings: { title: '설정', icon: 'menu' },
} as const satisfies Record<string, { title: string; icon: DungeonIcon }>;
export type HubTab = keyof typeof hubTabs;

export interface VoyageSelection {
  crew: CrewId;
  card?: CardId;
  slot?: LoadoutSlot;
  node?: string;
  preview?: number;
  kind?: CardKind;
  weapon?: Weapon;
  job?: CrewId;
  favorite: boolean;
  query: string;
  journal: 'skills' | 'foes' | 'voyages' | 'awards';
  preset: number;
}

const traitKind = (value: LoadoutSlot['kind']) => cardKind[value];
const crewMark = (id: CrewId) => `${jobMark(id)} ${expeditionJobs[id].name}`;
const crewName = (value: CrewId) => sailorFor(value).name;
const stageEnemies = [...new Set(rooms.flatMap((_, index) => roomWaves(index).flatMap(({ patrols }) => patrols.flatMap(({ groups }) => groups.map(({ kind }) => kind)))))];
const behaviors = { melee: '가까운 대상을 추격', ranged: '거리를 두고 사격', charger: '빠르게 돌진', support: '무리에 섞여 전진',
  elite: '체력과 방어가 높은 정예', boss: '주기적으로 범위 강타' } as const;
const weapons: Record<Weapon, string> = { blade: '검술', gun: '총술', anchor: '닻', cannon: '대포', element: '원소', summon: '소환', medicine: '약제' };
const active = (value: boolean) => `aria-pressed="${value}"`;
const list = (entries: string[]) => entries.length ? entries.join('') : '<p class="voy-muted">기록이 없습니다.</p>';

export const expeditionTime = (ticks: number) => {
  const seconds = Math.floor(ticks * expeditionStep);
  return `${Math.floor(seconds / 60)}분 ${String(seconds % 60).padStart(2, '0')}초`;
};

function timeStats(profile: ExpeditionProfile) {
  return profile.journal.bestTicks ? expeditionTime(profile.journal.bestTicks) : '기록 수집 중';
}

function monster(profile: ExpeditionProfile, kind: EnemyId, showUnknown: boolean) {
  const known = profile.journal.seen.includes(kind);
  if (!known && !showUnknown) return '';
  const enemy = enemies[kind];
  return `<article class="voy-monster" data-known="${known}"><img src="${enemyArtUrl(kind)}" alt=""><span>
    <strong>${known ? enemy.name : '미확인'}</strong><small>${known ? behaviors[enemy.behavior] : '교전 후 도감 등록'}</small></span>
    ${known && profile.journal.kills[kind] ? `<b>${profile.journal.kills[kind]}회</b>` : ''}</article>`;
}

export function routeView(profile: ExpeditionProfile) {
  const { active: checkpoint, journal } = profile;
  return `<div class="voy-main-layout voy-route">
    <aside class="voy-side"><h2>던전</h2>
      <div class="voy-route-marker" aria-current="true">${pixelIcon('boss')} <span>${dungeonName}</span></div>
      ${checkpoint ? `<div class="voy-resume"><small>진행 중인 원정</small><strong>${rooms[checkpoint.checkpoint.room].name}</strong>
        <span>${checkpoint.checkpoint.wave + 1} 웨이브</span></div>` : ''}</aside>
    <figure class="voy-dungeon-art"><img src="${prison}" alt="감옥의 철창과 횃불"><figcaption>해적선 최하층</figcaption></figure>
    <section class="voy-scroll voy-route-detail"><h2>${dungeonName}</h2><p>젖은 지하 감옥으로 들어가 해군의 방어선을 뚫고 간수장을 격파합니다.</p>
      <dl class="voy-facts"><div><dt>난이도</dt><dd>일반</dd></div><div><dt>전체 구역</dt><dd>${rooms.length}개</dd></div>
        <div><dt>${journal.bestTicks ? '최단 교전 기록' : '예상 시간'}</dt><dd>${timeStats(profile)}</dd></div><div><dt>클리어</dt><dd>${journal.clears ? `${journal.clears}회` : '첫 클리어 전'}</dd></div></dl>
      <h3>주요 적</h3><div class="voy-monsters">${stageEnemies.filter((id) => id !== 'jailer').map((id) => monster(profile, id, true)).join('')}</div>
      <h3>보스</h3>${monster(profile, 'jailer', true)}
      <h3>주요 보상</h3><p>기본·연계·특성 카드, 원정 인장과 선원 성장 경험치</p>
      <small>조건 · 출전 가능한 선원 1명 이상</small>
      <details class="voy-route-rooms"><summary>구역과 웨이브</summary><ol>${rooms.map((room, index) =>
        `<li>${room.name}${room.kind === 'combat' ? ` · ${roomWaves(index).length} 웨이브` : ''}</li>`).join('')}</ol></details></section>
    <footer class="voy-local-actions">${checkpoint ? raidButton('resume', `${pixelIcon('play')} 이어하기`) : ''}
      ${raidButton('launch', `${pixelIcon('wheel')} ${checkpoint ? '새 출항 준비' : '출항 준비'}`, 'class="raid-primary"')}</footer></div>`;
}

function crewList(selected: CrewId, growth?: ExpeditionGrowth) {
  return `<div class="voy-crew-list" aria-label="선원">${crewIds.map((crew) => raidButton(`crew-${crew}`,
    `${portrait(crew)} <span><strong>${crewName(crew)}</strong><small>${expeditionJobs[crew].name}${growth ? ` · Lv.${crewLevel(growth[crew])}` : ''}</small></span>`,
    `data-job="${crew}" ${active(crew === selected)}`)).join('')}</div>`;
}

function crewArt(crew: CrewId, build: CharacterBuild, growth: ExpeditionGrowth, profile: ExpeditionProfile) {
  const stats = characterStats(build, profile.inventory, growth[crew]);
  const xpUnit = expeditionBalance.growth.xpPerPoint;
  return `<figure class="voy-hero-art" data-job="${crew}"><img src="${heroIllustration(crew)}" alt="">
    <figcaption><h2>${crewName(crew)}</h2><small>${crewMark(crew)} · Lv.${crewLevel(growth[crew])}</small>
      <progress value="${growth[crew].xp % xpUnit}" max="${xpUnit}" aria-label="다음 레벨 경험치"></progress>
      <span>${pixelIcon('heart')} ${stats.maxHp} ${pixelIcon('sword')} ${stats.damage} ${pixelIcon('shield')} ${stats.armor}</span></figcaption></figure>`;
}

export function crewView(profile: ExpeditionProfile, growth: ExpeditionGrowth, state: VoyageSelection) {
  const { crew, slot, card, preset, preview } = state;
  const build = profile.builds[crew];
  const current = slot && equippedCard(build, slot);
  const options = slot ? cardOptions(profile.builds, profile.inventory, crew, slot) : [];
  const staged = slot && card && options.includes(card) ? buildWithCard(build, slot, card) : build;
  const example = slot && slot.kind !== 'trait' ? slot.index : preview;
  const resolved = example !== undefined ? resolveSkill(staged, example, profile.inventory, growth[crew]) : null;
  const buildSlot = (target: LoadoutSlot) => {
    const id = equippedCard(build, target);
    return raidButton(`slot-${slotKey(target)}`,
      id ? `${skillIcon(id)}<span>${cardFor(id).name}</span>` : `${pixelIcon('plus')}<span>${traitKind(target.kind)}</span>`,
      `class="voy-slot" ${active(!!slot && slotKey(target) === slotKey(slot))} aria-label="${target.index + 1}번 ${traitKind(target.kind)} 슬롯${id ? ' · ' + cardFor(id).name : ''}"`);
  };
  return `<div class="voy-main-layout voy-crew">
    <aside class="voy-side">${crewList(crew, growth)}</aside>${crewArt(crew, build, growth, profile)}
    <section class="voy-scroll voy-loadout"><h2>스킬 조합</h2>
      <div class="voy-pairs">${build.pairs.map((_, index) => {
        const result = resolveSkill(build, index, profile.inventory, growth[crew]);
        return `<div class="voy-pair">${buildSlot({ kind: 'base', index })}${pixelIcon('plus')}${buildSlot({ kind: 'link', index })}${pixelIcon('arrow')}
          ${raidButton(`result-${index}`, result ? `${skillIcon(result.base)}<span>${result.name}</span>` : '—',
             `class="voy-slot voy-combo" ${result ? '' : 'disabled'}`)}</div>`;
      }).join('')}</div>
      <h3>특성</h3><div class="voy-traits">${[0, 1, 2].map((index) => buildSlot({ kind: 'trait', index })).join('')}</div>
      ${slot ? `<section class="voy-card-pick"><h3>${slot.index + 1}번 ${traitKind(slot.kind)}</h3>
        ${options.length ? `<div class="raid-deck" aria-label="장착 가능한 카드">${options.map((id, index) => gameCard(`pick-${id}`, id,
          { index, selected: id === card, count: spareCards(profile.inventory, profile.builds, id), rank: profile.inventory.upgrades[id] })).join('')}</div>` :
            '<p class="voy-muted">장착 가능한 카드가 없습니다.</p>'}
        ${resolved ? skillDetails(resolved) : card ? `<p>${cardFor(card).detail}</p>` : current ? `<p>${cardFor(current).detail}</p>` : ''}
        <div class="voy-inline-actions">${card && options.includes(card) ? raidButton('equip', '장착', 'class="raid-primary"') : ''}
          ${current ? raidButton('unequip', '해제') : ''}</div></section>` : skillDetails(resolved)}
    </section>
    <footer class="voy-local-actions voy-preset"><span>프리셋</span>${[0, 1, 2].map((index) => raidButton(`preset-${index}`, String(index + 1),
      `${active(preset === index)} title="${profile.presets[crew]?.[index] ? '저장됨' : '비어 있음'}"`)).join('')}
      ${raidButton('save-preset', '저장')}${raidButton('load-preset', '적용', profile.presets[crew]?.[preset] ? '' : 'disabled')}
      ${raidButton('view-growth', `${pixelIcon('star')} 성장`)}</footer></div>`;
}

const percentStat = (stat: string) => !['hp', 'armor', 'attack', 'pierce', 'extra'].includes(stat);
const formattedGrowth = (stat: string, value: number) => {
  const sign = stat === 'cooldown' && value ? '−' : '+';
  return sign + (percentStat(stat) ? `${Math.round(value * 100)}%` : String(value));
};
export function growthView(profile: ExpeditionProfile, growth: ExpeditionGrowth, state: VoyageSelection) {
  const { crew, node } = state;
  const current = growth[crew];
  const branches = growthTrees[crew];
  const selected = branches.flatMap(({ nodes }) => nodes).find(({ id }) => id === node);
  const points = freePoints(current);
  const unlocked = Boolean(selected && current.nodes.includes(selected.id));
  const prereq = selected?.requires && branches.flatMap(({ nodes }) => nodes).find(({ id }) => id === selected.requires);
  const available = points > 0 && (!prereq || current.nodes.includes(prereq.id));
  const total = selected ? growthStats(crew, current, selected.effect.scope)[selected.effect.stat] : 0;
  return `<div class="voy-main-layout voy-growth">
    <header class="voy-growth-header">${crewList(crew, growth)}<b>${pixelIcon('star')} ${points} 포인트</b></header>
    ${crewArt(crew, profile.builds[crew], growth, profile)}
    <section class="voy-tree voy-scroll" aria-label="성장 노드">${branches.map(({ label, nodes }) => `<div class="voy-tree-branch"><h3>${label}</h3>
      ${nodes.map(({ id, label, requires }) => {
        const unlocked = current.nodes.includes(id);
        const available = !requires || current.nodes.includes(requires);
        return raidButton(`node-${id}`, `${pixelIcon(unlocked ? 'check' : 'star')} <span>${label}</span>`,
          `data-node="${unlocked ? 'unlocked' : available && points ? 'ready' : 'locked'}" ${active(id === node)}`);
      }).join('')}</div>`).join('')}</section>
    <section class="voy-scroll voy-node-detail">${selected ? `<h2>${selected.label}</h2><p>${selected.effect.scope ? weapons[selected.effect.scope] : '공통'} · ${unlocked ? '활성화됨' : '1 포인트'}</p>
      <p class="voy-delta">${formattedGrowth(selected.effect.stat, total)} ${unlocked ? '' : `→ ${formattedGrowth(selected.effect.stat, total + selected.effect.value)}`}</p>
      ${prereq ? `<small>연결 · ${prereq.label}</small>` : ''}` : '<h2>성장 경로</h2><p class="voy-muted">노드를 선택해 효과를 확인하세요.</p>'}</section>
    <footer class="voy-local-actions">${selected && !unlocked ? raidButton('unlock', '활성화 · 1 포인트', `class="raid-primary" ${available ? '' : 'disabled'}`) : ''}
      ${raidButton('view-crew', '선원 편성')}</footer></div>`;
}

function filteredCards(profile: ExpeditionProfile, state: VoyageSelection) {
  const query = state.query.trim().toLowerCase();
  return cardIds.filter((id) => {
    const item = cardFor(id);
    return Boolean(profile.inventory.copies[id]) && (!state.kind || item.kind === state.kind)
      && (!state.job || cardForJob(id, state.job))
      && (!state.weapon || item.kind === 'base' && item.weapon === state.weapon || item.kind === 'link' && item.weapons.includes(state.weapon))
      && (!state.favorite || profile.favorites.includes(id)) && (!query || item.name.toLowerCase().includes(query));
  }).sort((a, b) => Number(profile.favorites.includes(b)) - Number(profile.favorites.includes(a)));
}

const option = (key: string, label: string, selected: boolean) => `<option value="${key}" ${selected ? 'selected' : ''}>${label}</option>`;
export function vaultCards(profile: ExpeditionProfile, state: VoyageSelection) {
  return list(filteredCards(profile, state).map((id, index) => gameCard(`inspect-${id}`, id, { index, selected: id === state.card,
    count: profile.inventory.copies[id], rank: profile.inventory.upgrades[id] })));
}

function upgradePreview(profile: ExpeditionProfile, growth: ExpeditionGrowth, id: CardId) {
  const item = cardFor(id);
  const rank = profile.inventory.upgrades[id] ?? 0;
  const enhanced = { ...profile.inventory, upgrades: { ...profile.inventory.upgrades, [id]: rank + 1 } };
  const crew = item.kind === 'base' ? item.crew : crewIds.find((candidate) => profile.builds[candidate].pairs.some(({ link }) => link === id));
  if (crew && item.kind !== 'trait') {
    const saved = profile.builds[crew];
    const index = Math.max(0, saved.pairs.findIndex((pair) => pair[item.kind] === id));
    const build = item.kind === 'base' ? buildWithCard(saved, { kind: 'base', index }, id) : saved;
    const before = resolveSkill(build, index, profile.inventory, growth[crew]);
    const after = resolveSkill(build, index, enhanced, growth[crew]);
    if (before && after) {
      const stats = [['power', '위력', 1], ['cooldown', '쿨타임', 2], ['radius', '범위', 3], ['reach', '사거리', 3],
        ['pierce', '관통 횟수', 0], ['piercePower', '관통 위력 배율', 2], ['bounce', '도탄 위력 배율', 2],
        ['push', '넉백', 3], ['duration', '지속 효과 배율', 2]] as const;
      const rows = stats.filter(([stat]) => before[stat] !== after[stat]).map(([stat, label, digits]) =>
        `<span>${label} ${before[stat].toFixed(digits)} → ${after[stat].toFixed(digits)}</span>`);
      if (rows.length) return `<p class="voy-delta">${rows.join('')}</p>`;
    }
  }
  const scale = item.kind === 'trait' ? expeditionBalance.upgrades.trait : expeditionBalance.upgrades.link;
  return `<p class="voy-delta">효율 ${Math.round(100 * (1 + rank * scale))}% → ${Math.round(100 * (1 + (rank + 1) * scale))}%</p>`;
}

function vaultDetail(profile: ExpeditionProfile, growth: ExpeditionGrowth, id?: CardId) {
  if (!id) return '<section class="voy-vault-panel"><h2>카드 보관함</h2></section>';
  const item = cardFor(id);
  const spare = spareCards(profile.inventory, profile.builds, id);
  const cost = upgradeCost(profile.inventory, id);
  const owned = profile.inventory.copies[id] ?? 0;
  const holders = crewIds.filter((crew) => profile.builds[crew].pairs.some(({ base, link }) => base === id || link === id) ||
    profile.builds[crew].traits.some((trait) => trait === id));
  return `<section class="voy-vault-panel">
    <div class="voy-scroll voy-vault-detail"><div class="voy-oversize-card">${gameCard(`inspect-${id}`, id, { selected: true, rank: profile.inventory.upgrades[id], count: owned })}</div>
      <h2>${item.name}</h2><p>${item.detail}</p><small>보유 ${owned} · 여분 ${spare}${holders.length ? ' · ' + holders.map(crewName).join(', ') + ' 장착 중' : ''}</small>
      ${cost ? upgradePreview(profile, growth, id) : '<p>최대 강화 단계</p>'}</div>
    <footer class="voy-inline-actions">${raidButton('favorite', `${pixelIcon('star')} 즐겨찾기`, active(profile.favorites.includes(id)))}
      ${cost ? raidButton('reinforce', `강화 · 여분 ${cost}장`, `class="raid-primary" ${spare >= cost && owned > cost ? '' : 'disabled'}`) : ''}</footer></section>`;
}

export function vaultView(profile: ExpeditionProfile, growth: ExpeditionGrowth, state: VoyageSelection) {
  return `<div class="voy-main-layout voy-vault">
    <section class="voy-vault-shelf"><div class="voy-filters"><input type="search" data-voy-query placeholder="카드 이름" aria-label="카드 이름 검색">
      <select aria-label="카드 종류" data-voy-filter="kind">${option('', '모든 종류', !state.kind)}${(Object.keys(cardKind) as CardKind[]).map((key) => option(key, cardKind[key], state.kind === key)).join('')}</select>
      <select aria-label="직업" data-voy-filter="job">${option('', '모든 직업', !state.job)}${crewIds.map((id) => option(id, expeditionJobs[id].name, state.job === id)).join('')}</select>
      <select aria-label="무기" data-voy-filter="weapon">${option('', '모든 무기', !state.weapon)}${Object.entries(weapons).map(([id, label]) => option(id, label, state.weapon === id)).join('')}</select>
      ${raidButton('favorites-only', pixelIcon('star'), `aria-label="즐겨찾기만 표시" ${active(state.favorite)}`)}</div>
      <div id="voy-vault-gallery" class="voy-gallery voy-scroll">${vaultCards(profile, state)}</div></section>
    ${vaultDetail(profile, growth, state.card)}</div>`;
}

export function tradeView(profile: ExpeditionProfile, state: VoyageSelection) {
  const { buy, draw, specialty, growth } = expeditionLedgerBalance.trade;
  const offer = state.card && profile.offers.includes(state.card) ? cardFor(state.card) : undefined;
  return `<div class="voy-main-layout voy-trade">
    <section class="voy-shop-stall voy-scroll"><h2>판매 카드</h2>
      <div class="voy-gallery">${list(profile.offers.map((id, index) => gameCard(`inspect-${id}`, id, { index, selected: state.card === id, note: `${buy} 인장` })))}</div></section>
    <section class="voy-scroll voy-trade-detail"><span class="voy-seals">${pixelIcon('gold')} ${profile.seals} 원정 인장</span>
      ${offer ? `<h2>${offer.name}</h2><p>${offer.detail}</p>${raidButton('buy', `구매 · ${buy} 인장`, `class="raid-primary" ${profile.seals < buy ? 'disabled' : ''}`)}` : ''}
      <h3>직업별 뽑기 · 성장 교환</h3>${crewList(state.crew)}
      </section>
    <footer class="voy-local-actions">${raidButton('exchange', `성장 포인트 1 · ${growth} 인장`, profile.seals < growth ? 'disabled' : '')}
      ${raidButton('trade-draw', `무작위 · ${draw} 인장`, profile.seals < draw ? 'disabled' : '')}
      ${raidButton('trade-specialty', `${expeditionJobs[state.crew].name} · ${specialty} 인장`, profile.seals < specialty ? 'disabled' : '')}</footer></div>`;
}

export function journalView(profile: ExpeditionProfile, growth: ExpeditionGrowth, state: VoyageSelection) {
  const journal = profile.journal;
  const tabs = { skills: '스킬 도감', foes: '몬스터 도감', voyages: '항해 기록', awards: '업적' } as const;
  let body = '';
  if (state.journal === 'skills') {
    body = `<h2>발견 카드</h2><div class="voy-gallery">${list(journal.cards.map((id, index) =>
      gameCard(`inspect-${id}`, id, { index, selected: state.card === id, note: profile.inventory.copies[id] ? '소장' : '발견' })))}</div>
      ${state.card && journal.cards.includes(state.card) ? `<p><strong>${cardFor(state.card).name}</strong> · ${cardFor(state.card).detail}</p>` : ''}
      <h2>발견 조합</h2><ol class="voy-recipes">${list(journal.combinations.map(({ base, link, name }) =>
        `<li>${skillIcon(base)} ${cardFor(base).name} + ${cardFor(link).name} → <strong>${name}</strong></li>`))}</ol>`;
  } else if (state.journal === 'foes') {
    body = `<h2>몬스터</h2><div class="voy-monsters">${list(journal.seen.map((id) => monster(profile, id, false)))}</div>`;
  } else if (state.journal === 'voyages') {
    body = `<h2>${dungeonName}</h2><dl class="voy-facts"><div><dt>클리어</dt><dd>${journal.clears}회</dd></div><div><dt>간수장 격파</dt><dd>${journal.bossDefeats}회</dd></div>
      <div><dt>최고 도달</dt><dd>${journal.deepest ? rooms[journal.deepest - 1].name : '기록 없음'}</dd></div><div><dt>최단 기록</dt><dd>${timeStats(profile)}</dd></div>
      <div><dt>누적 교전</dt><dd>${expeditionTime(journal.totalTicks)}</dd></div></dl><h3>선원별 스킬 발동</h3><ol class="voy-recipes">${crewIds.map((crew) =>
        `<li>${jobMark(crew)} ${crewName(crew)} <strong>${journal.casts[crew] ?? 0}회</strong></li>`).join('')}</ol>`;
  } else {
    const awards: [string, boolean][] = [
      ['첫 항해 완료', journal.clears > 0], ['카드 강화', Object.values(profile.inventory.upgrades).some((rank) => rank > 0)],
      ['성장 노드 활성화', crewIds.some((crew) => growth[crew].nodes.length > 0)], ['첫 기술 조합', journal.combinations.length > 0],
      ['몬스터 100마리 처치', Object.values(journal.kills).reduce((sum, value) => sum + value, 0) >= 100],
    ];
    body = `<h2>항해 업적</h2><ol class="voy-recipes">${awards.map(([label, earned]) => `<li data-earned="${earned}">${pixelIcon(earned ? 'check' : 'star')} ${label}</li>`).join('')}</ol>`;
  }
  return `<div class="voy-main-layout voy-journal"><aside class="voy-side">${Object.entries(tabs).map(([id, label]) =>
    raidButton(`journal-${id}`, label, active(state.journal === id))).join('')}</aside>
    <section class="voy-scroll voy-journal-content">${body}</section></div>`;
}
