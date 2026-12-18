import { loadDungeonArt, enemyArtUrl } from './dungeon-arena';
import type { EnemyId } from './game/dungeon/chapter';
import { boxCenter, createCardEffects, gameCard } from './dungeon-card-view';
import { readDungeonFeel, saveDungeonFeel } from './dungeon-feel';
import { pixelIcon } from './dungeon-icons';
import { raidButton } from './dungeon-raid-view';
import { createDungeonSound, type DungeonCue } from './dungeon-sound';
import { crewView, growthView, hubTabs, journalView, routeView, tradeView, vaultCards, vaultView,
  type HubTab, type VoyageSelection } from './expedition-lobby-view';
import { crewIds } from './game/dungeon/chapter';
import { expeditionBalance } from './game/dungeon/expedition-balance';
import { spareCards, upgradeCard, upgradeCost, type LoadoutSlot } from './game/dungeon/expedition-build';
import { cardFor, isExpeditionCard, type CardId } from './game/dungeon/expedition-cards';
import { expeditionGrowthKey, freePoints, readExpeditionGrowth, unlockNode, writeExpeditionGrowth } from './game/dungeon/expedition-growth';
import { buyTradeCard, drawTradeCard, equipPermanentCard, exchangeTraining, expeditionProfileKey, loadPreset, readExpeditionProfile, savePreset, writeExpeditionProfile,
  type ExpeditionProfile } from './game/dungeon/expedition-profile';
import { type Destination } from './game/ship';
import './expedition-lobby.css';

interface HubActions {
  launch(mode: 'new' | 'resume'): void;
  classic(destination: Destination): void;
  sound(): boolean;
  setSound(enabled: boolean): void;
  bgmEnabled(): boolean;
  setBgmEnabled(enabled: boolean): void;
  volume(): number;
  previewVolume(value: number): void;
  saveVolume(): void;
}

const sectionFor: Record<Destination, HubTab> = { stages: 'route', practice: 'growth', equipment: 'crew',
  shop: 'trade', settings: 'settings', credits: 'journal', dungeon: 'route' };
const classicFor: Record<HubTab, { station: Destination; label: string }> = {
  route: { station: 'stages', label: '생존 항해' },
  crew: { station: 'equipment', label: '생존 장비' },
  growth: { station: 'practice', label: '생존 연습' },
  vault: { station: 'equipment', label: '생존 장비' },
  trade: { station: 'shop', label: '생존 상점' },
  journal: { station: 'credits', label: '제작자' },
  settings: { station: 'settings', label: '공통 설정' },
};
const initialSelection = (): VoyageSelection => ({ crew: 'captain', favorite: false, query: '', journal: 'skills', preset: 0 });

export function hubNotices(profile = readExpeditionProfile(), growth = readExpeditionGrowth()) {
  const canUpgrade = (Object.keys(profile.inventory.copies) as CardId[]).some((id) => {
    const cost = upgradeCost(profile.inventory, id);
    return cost && spareCards(profile.inventory, profile.builds, id) >= cost && (profile.inventory.copies[id] ?? 0) > cost;
  });
  return { route: !!profile.active, crew: false, growth: freePoints(growth.fleet) > 0 || crewIds.some((crew) => freePoints(growth[crew]) > 0), vault: canUpgrade,
    trade: false, journal: profile.journal.unread, settings: false };
}

export function syncHubStationNotices(container: HTMLElement) {
  const notices = hubNotices();
  for (const button of container.querySelectorAll<HTMLElement>('[data-destination]')) {
    const destination = button.dataset.destination as Destination;
    const tab = sectionFor[destination];
    const unread = notices[tab] || destination === 'equipment' && notices.vault;
    if (unread) button.dataset.expeditionNotice = destination === 'dungeon' || destination === 'stages' ? '이어하기' : '새 소식';
    else delete button.dataset.expeditionNotice;
  }
}

function parseSlot(value: string): LoadoutSlot | undefined {
  const [kind, index] = value.split('-');
  if ((kind === 'base' || kind === 'link' || kind === 'trait') && /^[0-2]$/.test(index)) return { kind, index: Number(index) };
}

export function mountExpeditionLobby(root: HTMLElement, actions: HubActions) {
  let tab: HubTab = 'route';
  let selection = initialSelection();
  let profile = readExpeditionProfile();
  let growth = readExpeditionGrowth();
  let feel = readDungeonFeel();
  let notification = '';
  let noticeTimer = 0;
  let reveal: CardId | undefined;
  let changeTab = false;
  const sound = createDungeonSound();
  const effects = createCardEffects(root);
  const cue = (name: DungeonCue) => { if (actions.sound()) sound.play(name); };
  const get = (id: string) => root.querySelector<HTMLElement>(`#voy-${id}`);
  const isActive = () => !root.hidden;
  const refreshProfile = () => { profile = readExpeditionProfile(); growth = readExpeditionGrowth(); };
  const save = () => writeExpeditionProfile(profile);

  function settingsView() {
    const labels = { ui: 'UI 효과음', combat: '전투 효과음', ambient: '환경음', effects: '전투 이펙트' };
    return `<section class="voy-settings voy-scroll"><h2>원정 설정</h2>
      <label>효과음<input data-voy-setting="sound" type="checkbox" ${actions.sound() ? 'checked' : ''}></label>
      <label>배경음악 재생<input data-voy-setting="bgmEnabled" type="checkbox" ${actions.bgmEnabled() ? 'checked' : ''}></label>
      <label>배경음악 음량<input data-voy-setting="bgm" type="range" min="0" max="100" value="${actions.volume()}"></label>
      ${(['ui', 'combat', 'ambient', 'effects'] as const).map((id) => `<label>${labels[id]}<input data-voy-setting="${id}" type="range" min="0" max="100" value="${feel[id]}"></label>`).join('')}
      <label>화면 흔들림<input data-voy-setting="shake" type="checkbox" ${feel.shake ? 'checked' : ''}></label></section>`;
  }

  function render() {
    const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.dataset.raid : undefined;
    const scrollers = [...root.querySelectorAll('.voy-scroll, .raid-deck')].map((node) => ({ top: node.scrollTop, left: node.scrollLeft }));
    const notices = hubNotices(profile, growth);
    const classic = classicFor[tab];
    const body = tab === 'route' ? routeView(profile) : tab === 'crew' ? crewView(profile, growth, selection) :
      tab === 'growth' ? growthView(profile, growth, selection) : tab === 'vault' ? vaultView(profile, growth, selection) :
      tab === 'trade' ? tradeView(profile, selection) : tab === 'journal' ? journalView(profile, growth, selection) : settingsView();
    root.dataset.tab = tab;
    root.innerHTML = `<div class="voy-chamber raid-shell">
      <header class="voy-hud"><button type="button" data-menu-back data-page="home" aria-label="갑판으로">${pixelIcon('arrow')} 갑판</button>
        <h1 id="voy-title" tabindex="-1">${hubTabs[tab].title}</h1>
        <nav data-menu-entry aria-label="원정 메뉴">${Object.entries(hubTabs).map(([id, item]) => raidButton(`tab-${id}`,
          `${pixelIcon(item.icon)} <span>${item.title}</span>`, `aria-pressed="${tab === id}" ${notices[id as HubTab] ? 'data-notify="true"' : ''}`)).join('')}</nav>
        ${raidButton('classic', classic.label, 'class="voy-classic"')}</header>
      <div class="voy-body">${body}</div>
      <p id="voy-status" class="voy-status" role="status">${notification}</p>
      ${reveal ? `<div class="voy-draw-reveal" aria-live="polite">${gameCard('close-reveal', reveal, { selected: true, note: '카드 획득' })}</div>` : ''}
      <dialog class="voy-confirm" aria-labelledby="voy-confirm-title"><h2 id="voy-confirm-title">새 원정 시작</h2>
        <p>새로 출항하면 현재 원정 기록이 사라집니다.</p>
        <div class="voy-inline-actions">${raidButton('cancel-launch', '취소', 'autofocus')}${raidButton('confirm-launch', '새 출항', 'class="raid-primary"')}</div></dialog>
    </div>`;
    const query = root.querySelector<HTMLInputElement>('[data-voy-query]');
    if (query) query.value = selection.query;
    if (!changeTab) root.querySelectorAll('.voy-scroll, .raid-deck').forEach((elem, index) => {
      elem.scrollTop = scrollers[index]?.top ?? 0;
      elem.scrollLeft = scrollers[index]?.left ?? 0;
    });
    const map = root.querySelector('.voy-growth-map');
    if (map && (changeTab || !scrollers.length)) {
      map.scrollLeft = (map.scrollWidth-map.clientWidth)/2;
      map.scrollTop = (map.scrollHeight-map.clientHeight)/2;
    }
    changeTab = false;
    if (focused) root.querySelector<HTMLElement>(`[data-raid="${focused}"]`)?.focus({ preventScroll: true });
  }

  function announce(message: string, audio: DungeonCue = 'tap') {
    notification = message;
    const box = get('status');
    if (box) box.textContent = message;
    cue(audio);
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
      notification = '';
      const current = get('status');
      if (current) current.textContent = '';
    }, 2600);
  }

  function navigate(next: HubTab) {
    const crew = selection.crew;
    if (tab === 'settings') actions.saveVolume();
    tab = next;
    selection = { ...initialSelection(), crew };
    reveal = undefined;
    changeTab = true;
    if (next === 'journal' && profile.journal.unread) { profile.journal.unread = false; save(); }
    cue(next === 'journal' || next === 'vault' ? 'deck' : 'tap');
    render();
    root.querySelector<HTMLElement>(`[data-raid="tab-${next}"]`)?.focus({ preventScroll: true });
  }

  function equip(id: CardId | null, source?: HTMLElement) {
    const { crew, slot } = selection;
    if (!slot) return;
    const origin = boxCenter(source);
    const issue = equipPermanentCard(profile, crew, slot, id, growth);
    if (issue) { announce(issue, 'fail'); return; }
    save();
    selection.card = undefined;
    render();
    const target = root.querySelector('[data-raid^="slot-"][aria-pressed="true"]');
    if (id) {
      effects.flight(id, origin, boxCenter(target), 'equip');
      effects.flash(target, 'result');
    }
    cue(id ? 'equip' : 'undo');
  }

  function trade(reward: CardId | undefined) {
    if (!reward) { announce('원정 인장이 부족합니다.', 'fail'); return; }
    save();
    reveal = reward;
    render();
    announce(`${cardFor(reward).name} 획득`, 'reveal');
  }

  root.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-raid]');
    if (!target || target.disabled || !isActive()) return;
    const action = target.dataset.raid!;
    const { crew, card, slot, preset } = selection;
    if (action.startsWith('tab-') && Object.hasOwn(hubTabs, action.slice(4))) navigate(action.slice(4) as HubTab);
    else if (action === 'classic') actions.classic(classicFor[tab].station);
    else if (action === 'launch') {
      if (profile.active) root.querySelector('dialog')?.showModal();
      else { cue('ready'); actions.launch('new'); }
    } else if (action === 'cancel-launch') root.querySelector('dialog')?.close();
    else if (action === 'confirm-launch') {
      if (!root.querySelector('dialog[open]')) return;
      root.querySelector('dialog')?.close();
      cue('ready');
      actions.launch('new');
    } else if (action === 'resume' && profile.active) { cue('ready'); actions.launch('resume'); }
    else if (action.startsWith('crew-')) {
      const id = crewIds.find((candidate) => action === `crew-${candidate}`);
      if (id) {
        Object.assign(selection, { crew: id, fleet: false, card: undefined, slot: undefined, node: undefined, preview: undefined });
        cue('tap');
        render();
      }
    } else if (action.startsWith('slot-')) {
      selection.slot = parseSlot(action.slice(5));
      selection.card = selection.preview = undefined;
      cue('deck');
      render();
      root.querySelector('.voy-card-pick')?.scrollIntoView({ block: 'nearest' });
    } else if (action.startsWith('result-')) {
      selection.preview = Number(action.slice(7));
      selection.slot = selection.card = undefined;
      render();
    } else if (action.startsWith('pick-') && slot) {
      const id = action.slice(5);
      if (isExpeditionCard(id)) equip(id, target);
    } else if (action.startsWith('inspect-') && isExpeditionCard(action.slice(8))) {
      selection.card = action.slice(8) as CardId;
      cue('grab');
      render();
    } else if (action === 'unequip' && slot) equip(null);
    else if (action === 'view-growth') navigate('growth');
    else if (action === 'view-crew') navigate('crew');
    else if (action === 'tree-fleet' || action === 'tree-awake') {
      selection.fleet = action === 'tree-fleet';
      selection.node = undefined;
      changeTab = true;
      render();
    }
    else if (action.startsWith('node-')) { selection.node = action.slice(5); cue('tap'); render(); }
    else if (action.startsWith('unlock-') && unlockNode(selection.fleet ? 'fleet' : crew, growth[selection.fleet ? 'fleet' : crew], action.slice(7))) {
      const node = action.slice(7);
      selection.node = node;
      writeExpeditionGrowth(growth);
      render();
      effects.flash(root.querySelector(`[data-raid="node-${node}"]`), 'result', 360);
      announce('성장 노드 활성화', 'reveal');
    } else if (action.startsWith('preset-')) { selection.preset = Number(action.slice(7)); render(); }
    else if (action === 'save-preset' && savePreset(profile, crew, preset)) {
      save(); render(); announce(`프리셋 ${preset + 1} 저장`, 'equip');
    } else if (action === 'load-preset') {
      const issue = loadPreset(profile, crew, preset, growth);
      if (issue) announce(issue, 'fail');
      else { save(); render(); announce(`프리셋 ${preset + 1} 적용`, 'equip'); }
    } else if (action === 'favorites-only') { selection.favorite = !selection.favorite; render(); }
    else if (action === 'favorite' && card) {
      profile.favorites = profile.favorites.includes(card) ? profile.favorites.filter((id) => id !== card) : [...profile.favorites, card];
      save(); render(); cue('tap');
    } else if (action === 'reinforce' && card && upgradeCard(profile.inventory, profile.builds, card)) {
      const origin = boxCenter(get('vault-gallery')?.querySelector('[aria-pressed="true"]'));
      save();
      render();
      const target = root.querySelector('.voy-oversize-card .raid-game-card');
      const center = boxCenter(target);
      effects.flight(card, origin, center, 'result', 365);
      effects.flash(target, 'result', 400);
      announce(`${cardFor(card).name} +${profile.inventory.upgrades[card]}`, 'forge');
    } else if (action === 'buy' && card && buyTradeCard(profile, card)) {
      selection.card = undefined;
      trade(card);
    } else if (action === 'trade-draw' || action === 'trade-specialty') trade(drawTradeCard(profile, action === 'trade-specialty' ? crew : undefined));
    else if (action === 'exchange' && exchangeTraining(profile, growth, crew, expeditionBalance.growth.xpPerPoint)) {
      save(); writeExpeditionGrowth(growth); render(); announce('각성 포인트 1 획득', 'treasure');
    } else if (action === 'close-reveal') { reveal = undefined; render(); }
    else if (action.startsWith('journal-')) {
      const section = action.slice(8);
      if (section === 'skills' || section === 'foes' || section === 'voyages' || section === 'awards') {
        selection.journal = section;
        selection.card = undefined;
        changeTab = true;
        cue('deck');
        render();
      }
    }
  });

  root.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    if (Object.hasOwn(input.dataset, 'voyQuery')) {
      selection.query = input.value;
      const gallery = get('vault-gallery');
      if (gallery) gallery.innerHTML = vaultCards(profile, selection);
    }
    const key = input.dataset.voySetting;
    if (key === 'bgm') actions.previewVolume(input.valueAsNumber);
    else if (key === 'bgmEnabled') actions.setBgmEnabled(input.checked);
    else if (key === 'sound') actions.setSound(input.checked);
    else if (key === 'shake' || key === 'ui' || key === 'combat' || key === 'ambient' || key === 'effects') {
      if (key === 'shake') feel.shake = input.checked;
      else feel[key] = input.valueAsNumber;
      sound.update(feel);
      saveDungeonFeel(feel);
    }
  });

  root.addEventListener('change', (event) => {
    const select = event.target as HTMLSelectElement;
    const filter = select.dataset.voyFilter;
    if (filter === 'kind') selection.kind = (select.value || undefined) as VoyageSelection['kind'];
    else if (filter === 'weapon') selection.weapon = (select.value || undefined) as VoyageSelection['weapon'];
    else if (filter === 'job') selection.job = (select.value || undefined) as VoyageSelection['job'];
    if (filter) {
      const gallery = get('vault-gallery');
      if (gallery) gallery.innerHTML = vaultCards(profile, selection);
    }
    if (select.dataset.voySetting === 'bgm') actions.saveVolume();
  });

  window.addEventListener('storage', (event) => {
    if (!isActive() || event.key !== expeditionProfileKey && event.key !== expeditionGrowthKey) return;
    refreshProfile();
    root.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    render();
  });

  return {
    open(destination: Destination) {
      refreshProfile();
      feel = readDungeonFeel();
      sound.update(feel);
      selection = initialSelection();
      navigate(sectionFor[destination]);
      void loadDungeonArt().then(() => {
        if (isActive()) root.querySelectorAll<HTMLImageElement>('[data-enemy-art]').forEach(img => {
          img.src = enemyArtUrl(img.dataset.enemyArt as EnemyId);
        });
      });
    },
    hide() {
      if (tab === 'settings') actions.saveVolume();
      effects.skip();
      window.clearTimeout(noticeTimer);
      notification = '';
      root.querySelector('dialog')?.close();
    },
    key(event: KeyboardEvent) {
      if (root.querySelector('dialog[open]')) return true;
      if (event.key === 'Escape' && reveal) {
        event.preventDefault();
        reveal = undefined;
        render();
        return true;
      }
      return document.activeElement?.matches('[data-voy-query]') && event.key !== 'Escape';
    },
  };
}
