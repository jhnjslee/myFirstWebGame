import './style.css';
import { equipmentResultMarkup, equipmentShopMarkup, equippedSlotsMarkup, inventoryMarkup } from './equipment-ui';
import { sailors } from './game/characters';
import type { BattleScene } from './game/battle-scene';
import { equipmentSlots, findEquipment, type EquipmentId } from './game/equipment';
import { drawPortrait } from './game/pixel-art';
import { buyEquipment, buyUpgrade, maxShopLevel, profileKey, readProfile, shopItems, shopPrice, startingStats, toggleEquipment, updateProfile, type Profile } from './game/profile';
import { enableSound, playCue } from './game/sound';
import { stages, type Point, type Stage } from './game/stages';
import { advanceRun, createRun, pickUpgrade, xpRequired, type Run } from './game/survival';

const screens = [...document.querySelectorAll<HTMLElement>('[data-screen]')];
const masthead = document.querySelector<HTMLElement>('#masthead')!;
const wallet = document.querySelector<HTMLElement>('#wallet')!;
const stageList = document.querySelector<HTMLElement>('#stage-list')!;
const shopList = document.querySelector<HTMLElement>('#shop-list')!;
const shopStatus = document.querySelector<HTMLElement>('#shop-status')!;
const equipmentShop = document.querySelector<HTMLElement>('#equipment-shop')!;
const equipmentShopList = document.querySelector<HTMLElement>('#equipment-shop-list')!;
const equipmentSlot = document.querySelector<HTMLSelectElement>('#equipment-slot')!;
const shopTabs = [...document.querySelectorAll<HTMLButtonElement>('[data-shop-view]')];
const equippedSlots = document.querySelector<HTMLElement>('#equipped-slots')!;
const equipmentList = document.querySelector<HTMLElement>('#equipment-list')!;
const equipmentStatus = document.querySelector<HTMLElement>('#equipment-status')!;
const soundSetting = document.querySelector<HTMLInputElement>('#setting-sound')!;
const effectsSetting = document.querySelector<HTMLInputElement>('#setting-effects')!;
const endingTitle = document.querySelector<HTMLElement>('#ending-title')!;
const endingText = document.querySelector<HTMLElement>('#ending-text')!;
const lobbyStage = document.querySelector<HTMLElement>('#lobby-stage')!;
const crew = document.querySelector<HTMLElement>('#crew')!;
const details = document.querySelector<HTMLElement>('#sailor-details')!;
const startButton = document.querySelector<HTMLButtonElement>('#start')!;
const startError = document.querySelector<HTMLElement>('#start-error')!;
const arenaHost = document.querySelector<HTMLElement>('#arena')!;
const combatHeader = document.querySelector<HTMLElement>('#combat-header')!;
const meters = document.querySelector<HTMLElement>('#meters')!;
const overlay = document.querySelector<HTMLElement>('#game-overlay')!;
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!;
const hudPortrait = document.querySelector<HTMLCanvasElement>('#hud-portrait')!;
const hudName = document.querySelector<HTMLElement>('#hud-name')!;
const hudWeapon = document.querySelector<HTMLElement>('#hud-weapon')!;
const hudTime = document.querySelector<HTMLElement>('#hud-time')!;
const hudKills = document.querySelector<HTMLElement>('#hud-kills')!;
const hudCoins = document.querySelector<HTMLElement>('#hud-coins')!;
const hpMeter = document.querySelector<HTMLProgressElement>('#health-meter')!;
const xpMeter = document.querySelector<HTMLProgressElement>('#xp-meter')!;
const hudHealth = document.querySelector<HTMLElement>('#hud-health')!;
const hudLevel = document.querySelector<HTMLElement>('#hud-level')!;
const hudXp = document.querySelector<HTMLElement>('#hud-xp')!;
const hudStage = document.querySelector<HTMLElement>('#hud-stage')!;

let selected = sailors[0];
let selectedStage = stages[0];
let profile = readProfile();
let page = 'home';
let run: Run | undefined;
let battle: BattleScene | undefined;
let battleRequest: Promise<BattleScene> | undefined;
let recordedCoins = 0;
let recordedClear = false;
let recordedEquipment = false;
let lastHud = '';
let lastPhase = '';
let pointer: { id: number; x: number; y: number; dx: number; dy: number } | undefined;
let mouseAim: Point | undefined;
const keys = new Set<string>();

equipmentSlot.innerHTML = equipmentSlots.map((slot) => `<option value="${slot.id}">${slot.label}</option>`).join('');

function showPage(next: string) {
  if (next === 'home' && run && (run.phase === 'playing' || run.phase === 'paused')) {
    run.phase = 'retreated';
    recordProgress(run);
    renderPhase(run);
    return;
  }
  const screen = screens.find((entry) => entry.dataset.screen === next);
  if (!screen) return;
  page = next;
  document.body.dataset.page = next;
  for (const entry of screens) entry.hidden = entry !== screen;
  masthead.inert = false;
  if (next !== 'game') {
    run = undefined;
    mouseAim = undefined;
    battle?.setRun();
    clearInput();
    screen.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }
  if (next === 'lobby') {
    lobbyStage.textContent = `${stageLabel(selectedStage)} · ${selectedStage.duration}초 생존`;
  }
  if (next === 'shop') shopStatus.textContent = '';
  if (next === 'equipment') equipmentStatus.textContent = '';
  refreshProfile();
  window.scrollTo(0, 0);
}

function stageLabel(stage: Stage) {
  return `${stage.number}탄 · ${stage.name}`;
}

function renderStages() {
  stageList.innerHTML = stages.map((stage) => {
    const cleared = profile.clearedStages.includes(stage.id);
    return `<article class="stage-card">
      <span><strong>${stageLabel(stage)}</strong><small>${stage.description}</small>
        <span class="stage-extra"><small>${stage.duration}초 생존 · 클리어 보상 ${stage.clearReward}코인${cleared ? ' · 클리어 완료' : ''}</small>
        ${cleared ? `<button type="button" class="secondary" data-ending="${stage.id}">엔딩 다시 보기</button>` : ''}</span>
      </span><button type="button" class="primary" data-stage="${stage.id}">선원 선택</button>
    </article>`;
  }).join('');
}

function renderShop() {
  equipmentShopList.innerHTML = equipmentShopMarkup(profile, equipmentSlot.value);
  shopList.innerHTML = shopItems.map((item) => {
    const level = profile.upgrades[item.id];
    const price = shopPrice(item, level);
    const maxed = level === maxShopLevel;
    const canBuy = !maxed && profile.coins >= price;
    const label = maxed ? '최대 강화' : canBuy ? '구매' : '코인 부족';
    return `<article class="shop-card">
      <span class="training-info"><span class="shop-icon" aria-hidden="true">${item.glyph}</span>
      <span><strong>${item.name}</strong><small>${item.description} · 강화 ${level}/${maxShopLevel}단계</small></span></span>
      <span class="shop-offer">${maxed ? '' : `<span class="shop-cost">${price}코인</span>`}
      <button type="button" class="secondary" data-buy="${item.id}" aria-label="${item.name} ${label}${maxed ? '' : ` ${price}코인`}" ${canBuy ? '' : 'disabled'}>${label}</button></span>
    </article>`;
  }).join('');
}

function refreshProfile() {
  profile = readProfile();
  if (run) {
    const owned = new Set(profile.ownedEquipment);
    for (const id of owned) run.excludedEquipment.add(id);
    run.pickups = run.pickups.filter((item) => item.kind !== 'equipment' || !owned.has(item.id));
  }
  wallet.textContent = String(profile.coins);
  if (page === 'shop') renderShop();
  if (page === 'equipment') {
    equippedSlots.innerHTML = equippedSlotsMarkup(profile);
    equipmentList.innerHTML = inventoryMarkup(profile);
  }
  if (page === 'stages') renderStages();
  if (page === 'lobby') renderSailor();
  soundSetting.checked = profile.settings.sound;
  effectsSetting.checked = profile.settings.reducedEffects;
}

function showEnding(stage: Stage) {
  endingTitle.textContent = stage.ending.title;
  endingText.textContent = stage.ending.text;
  showPage('ending');
}

async function purchase(id: string) {
  const item = shopItems.find((candidate) => candidate.id === id);
  if (!item) return;
  let purchased = false;
  await updateProfile((current) => {
    const next = buyUpgrade(current, id);
    purchased = next !== current;
    return next;
  });
  refreshProfile();
  if (page !== 'shop') return;
  shopStatus.textContent = purchased ? `${item.name} 강화를 구입했습니다.` : '보유 코인과 강화 단계를 확인하세요.';
  shopList.querySelector<HTMLButtonElement>(`[data-buy="${item.id}"]:not(:disabled)`)?.focus({ preventScroll: true });
}

async function purchaseEquipment(id: string) {
  const gear = findEquipment(id);
  if (!gear) return;
  let purchased = false;
  await updateProfile((current) => {
    const next = buyEquipment(current, id);
    purchased = next !== current;
    return next;
  });
  refreshProfile();
  if (page !== 'shop') return;
  shopStatus.textContent = purchased ? `${gear.name}을(를) 장비 보관함에 추가했습니다.` : '보유 장비와 코인을 확인하세요.';
  equipmentSlot.focus({ preventScroll: true });
}

async function changeEquipment(id: string) {
  const gear = findEquipment(id);
  if (!gear) return;
  const updated = await updateProfile((current) => toggleEquipment(current, id));
  refreshProfile();
  if (page !== 'equipment') return;
  const action = updated.equipped[gear.slot.id] === gear.id ? '장착했습니다' : '해제했습니다';
  equipmentStatus.textContent = `${gear.name}을(를) ${action}.`;
  equipmentList.querySelector<HTMLButtonElement>(`[data-equip="${id}"]`)?.focus({ preventScroll: true });
}

function switchShop(view: string) {
  const gear = view === 'equipment';
  equipmentShop.hidden = !gear;
  shopList.hidden = gear;
  for (const tab of shopTabs) tab.setAttribute('aria-pressed', String(tab.dataset.shopView === view));
  shopStatus.textContent = '';
}

function recordProgress(active: Run) {
  const earned = active.rewardCoins - recordedCoins;
  const cleared = active.phase === 'survived' && !recordedClear;
  const ended = active.phase === 'survived' || active.phase === 'defeated' || active.phase === 'retreated';
  const settle = ended && !recordedEquipment;
  if (earned === 0 && !cleared && !settle) return;
  recordedCoins = active.rewardCoins;
  recordedClear ||= cleared;
  recordedEquipment ||= settle;
  let acquired: EquipmentId[] = [];
  void updateProfile((current) => {
    if (settle) acquired = [...new Set(active.collectedEquipment)].filter((id) => !current.ownedEquipment.includes(id));
    return {
      ...current,
      coins: current.coins + earned,
      ownedEquipment: [...current.ownedEquipment, ...acquired],
      clearedStages: cleared && !current.clearedStages.includes(active.stage.id)
        ? [...current.clearedStages, active.stage.id] : current.clearedStages,
    };
  }).then(() => {
    refreshProfile();
    const loot = overlay.querySelector<HTMLElement>('#result-equipment');
    if (settle && run === active && loot) loot.innerHTML = equipmentResultMarkup(acquired);
  });
}

function changeSetting<K extends keyof Profile['settings']>(key: K, value: Profile['settings'][K]) {
  void updateProfile((current) => ({ ...current, settings: { ...current.settings, [key]: value } })).then(refreshProfile);
}

function renderSailor() {
  const stats = startingStats(selected.stats, profile);
  for (const button of crew.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.sailor === selected.id));
  }
  details.style.setProperty('--sailor', selected.color);
  const attributes = [
    ['체력', stats.maxHealth], ['공격력', stats.damage], ['방어력', stats.armor],
    ['이동 속도', stats.speed], ['공격 범위', stats.range], ['공격 간격', `${stats.cooldown.toFixed(2)}초`],
  ];
  details.innerHTML = `
    <div class="detail-heading"><h2>${selected.name} · ${selected.title}</h2><span class="detail-role">${selected.role}</span></div>
    <div class="loadout">
      <div><span>기본 무기</span><strong>${selected.weapon}</strong><p>${selected.attackDescription}</p></div>
      <div><span>고유 효과</span><strong>${selected.passive}</strong><p>${selected.passiveDescription}</p></div>
    </div>
    <dl class="stat-grid">${attributes.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

for (const sailor of sailors) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sailor-card';
  button.dataset.sailor = sailor.id;
  button.style.setProperty('--sailor', sailor.color);
  button.innerHTML = `
    <canvas class="portrait" width="64" height="64" aria-hidden="true"></canvas>
    <span class="card-text"><strong>${sailor.name}</strong><span>${sailor.title}</span></span>
    <span class="select-mark" aria-hidden="true">◆</span>`;
  drawPortrait(button.querySelector('canvas')!, sailor);
  button.addEventListener('click', () => {
    selected = sailor;
    renderSailor();
  });
  crew.append(button);
}
renderSailor();
refreshProfile();

async function startRun() {
  profile = readProfile();
  if (profile.settings.sound) enableSound();
  const active = createRun(selected, selectedStage, startingStats(selected.stats, profile), Math.random, profile.ownedEquipment);
  run = active;
  recordedCoins = 0;
  recordedClear = false;
  recordedEquipment = false;
  mouseAim = undefined;
  lastHud = '';
  lastPhase = '';
  startError.hidden = true;
  clearInput();
  showPage('game');
  hudName.textContent = active.sailor.name;
  hudWeapon.textContent = active.sailor.weapon;
  hudStage.textContent = stageLabel(active.stage);
  drawPortrait(hudPortrait, active.sailor);
  renderHud(active);
  renderPhase(active);

  try {
    battle ??= await (battleRequest ??= import('./game/battle-scene').then(({ mountBattle }) => (
      mountBattle(arenaHost, stepBattle, () => profile.settings.reducedEffects)
    )));
    if (run === active) battle.setRun(active);
  } catch (error) {
    battleRequest = undefined;
    if (run === active) {
      showPage('lobby');
      startError.textContent = '전장을 불러오지 못했습니다. 전투 시작 버튼을 다시 눌러 보세요.';
      startError.hidden = false;
    }
    console.error(error);
  }
}

function timeLabel(seconds: number) {
  const integer = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(integer / 60)).padStart(2, '0')}:${String(integer % 60).padStart(2, '0')}`;
}

function renderHud(active: Run) {
  const time = timeLabel(active.stage.duration - active.elapsed);
  const health = Math.ceil(active.player.health);
  const { stats, kills, rewardCoins, xp, level } = active;
  const view = `${time}:${health}:${stats.maxHealth}:${kills}:${rewardCoins}:${xp}:${level}`;
  if (view === lastHud) return;
  lastHud = view;

  const required = xpRequired(level);
  hudTime.textContent = time;
  hudKills.textContent = String(kills);
  hudCoins.textContent = String(rewardCoins);
  hpMeter.max = stats.maxHealth;
  hpMeter.value = health;
  xpMeter.max = required;
  xpMeter.value = xp;
  hudHealth.textContent = `${health} / ${stats.maxHealth}`;
  hudLevel.textContent = `Lv. ${level}`;
  hudXp.textContent = `${xp} / ${required} XP`;
}

function renderPhase(active: Run) {
  const view = `${active.phase}:${active.level}`;
  if (view === lastPhase) return;
  lastPhase = view;
  const playing = active.phase === 'playing';
  overlay.hidden = playing;
  masthead.inert = !playing;
  combatHeader.inert = !playing;
  meters.inert = !playing;
  arenaHost.inert = !playing;
  if (playing) {
    overlay.replaceChildren();
    arenaHost.focus({ preventScroll: true });
    return;
  }

  clearInput();
  if (active.phase === 'level-up') {
    overlay.innerHTML = `<div class="overlay-panel">
      <h2 id="overlay-title" class="overlay-title">레벨 업 · Lv. ${active.level}</h2>
      <p class="overlay-subtitle">이번 전투에 적용할 강화 하나를 고르세요.<span class="keyboard-hint upgrade-guide">← → 이동 · 스페이스바 선택 · 1–3 바로 선택</span></p>
      <div class="upgrades">${active.choices.map((choice, index) => `<button type="button" class="upgrade" data-upgrade="${choice.id}" aria-keyshortcuts="${index + 1}">
        <span class="upgrade-icon" aria-hidden="true">${choice.glyph}</span><kbd aria-hidden="true">${index + 1}</kbd>
        <strong>${choice.name}</strong><span>${choice.description}</span>
      </button>`).join('')}</div>
    </div>`;
  } else if (active.phase === 'paused') {
    overlay.innerHTML = `<div class="overlay-panel">
      <h2 id="overlay-title" class="overlay-title">일시정지</h2>
      <p class="overlay-subtitle">계속하면 현재 전투로 돌아갑니다.</p>
      <div class="overlay-actions"><button class="primary" type="button" data-action="resume">계속하기</button><button class="secondary" type="button" data-page="home">전투 종료</button></div>
    </div>`;
  } else {
    const cleared = active.phase === 'survived';
    const title = cleared ? `${active.stage.number}탄 클리어` : '전투 종료';
    overlay.innerHTML = `<div class="overlay-panel">
      <h2 id="overlay-title" class="overlay-title">${title}</h2>
      <p class="overlay-subtitle">생존 ${timeLabel(active.elapsed)} · Lv. ${active.level} · 처치 ${active.kills}<br />지갑에 코인 ${active.rewardCoins}개 획득${cleared ? ` · 클리어 보상 ${active.stage.clearReward}개 포함` : ''}</p>
      <div class="result-equipment" id="result-equipment" role="status">${active.collectedEquipment.length ? '<p>장비 상자를 여는 중…</p>' : equipmentResultMarkup([])}</div>
      <div class="overlay-actions">${cleared ? '<button class="primary" type="button" data-action="ending">엔딩 보기</button>' : '<button class="primary" type="button" data-action="retry">다시 도전</button>'}<button class="secondary" type="button" data-page="equipment">장비 보관함</button><button class="secondary" type="button" data-page="shop">상점으로</button><button class="secondary" type="button" data-page="home">홈으로</button></div>
    </div>`;
  }
  overlay.querySelector('button')?.focus({ preventScroll: true });
}

function choose(id: string) {
  if (!run || !pickUpgrade(run, id)) return;
  recordProgress(run);
  renderHud(run);
  renderPhase(run);
}

function togglePause() {
  if (!run || (run.phase !== 'playing' && run.phase !== 'paused')) return;
  run.phase = run.phase === 'paused' ? 'playing' : 'paused';
  renderPhase(run);
}

startButton.addEventListener('click', startRun);
pauseButton.addEventListener('click', togglePause);
document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.page) showPage(button.dataset.page);
  if (button.dataset.buy) void purchase(button.dataset.buy);
  if (button.dataset.buyEquipment) void purchaseEquipment(button.dataset.buyEquipment);
  if (button.dataset.equip) void changeEquipment(button.dataset.equip);
  if (button.dataset.shopView) switchShop(button.dataset.shopView);
  const stage = stages.find((candidate) => candidate.id === button.dataset.stage);
  if (stage) {
    selectedStage = stage;
    showPage('lobby');
  }
  const completed = stages.find((candidate) => candidate.id === button.dataset.ending && profile.clearedStages.includes(candidate.id));
  if (completed) showEnding(completed);
  if (button.dataset.upgrade) choose(button.dataset.upgrade);
  if (button.dataset.action === 'resume') togglePause();
  if (button.dataset.action === 'retry') startRun();
  if (button.dataset.action === 'ending' && run?.phase === 'survived') showEnding(run.stage);
});
equipmentSlot.addEventListener('change', () => {
  equipmentShopList.innerHTML = equipmentShopMarkup(profile, equipmentSlot.value);
  shopStatus.textContent = '';
});
soundSetting.addEventListener('change', () => {
  if (soundSetting.checked) enableSound();
  changeSetting('sound', soundSetting.checked);
});
effectsSetting.addEventListener('change', () => changeSetting('reducedEffects', effectsSetting.checked));
window.addEventListener('storage', (event) => {
  if (event.key === profileKey || event.key === null) refreshProfile();
});

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const previousCard = new Set(['KeyW', 'KeyA', 'ArrowUp', 'ArrowLeft']);

function handleUpgradeKey(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    return true;
  }
  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  const move = movement.has(event.code);
  const confirm = event.code === 'Space' || event.key === ' ';
  const shortcut = /^[1-3]$/.test(event.key) ? Number(event.key) - 1 : undefined;
  if (!move && !confirm && shortcut === undefined) return false;

  event.preventDefault();
  if (event.repeat) return true;

  const cards = [...overlay.querySelectorAll<HTMLButtonElement>('button[data-upgrade]')];
  if (cards.length === 0) return true;
  const current = cards.findIndex((card) => card === document.activeElement);
  if (move) {
    const direction = previousCard.has(event.code) ? -1 : 1;
    const next = current < 0 ? (direction < 0 ? cards.length - 1 : 0) : (current + direction + cards.length) % cards.length;
    cards[next].focus({ preventScroll: true });
  } else {
    cards[shortcut ?? Math.max(0, current)]?.click();
  }
  return true;
}

window.addEventListener('keydown', (event) => {
  if (!run || event.defaultPrevented || event.isComposing) return;
  if (run.phase === 'level-up' && handleUpgradeKey(event)) return;
  if (event.key === 'Tab' && !overlay.hidden) {
    const buttons = [...overlay.querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.shiftKey ? index <= 0 : index === buttons.length - 1) {
      event.preventDefault();
      buttons[event.shiftKey ? buttons.length - 1 : 0]?.focus();
    }
  } else if (event.code === 'Escape' && !event.repeat) {
    togglePause();
  } else if (movement.has(event.code) && run.phase === 'playing') {
    event.preventDefault();
    keys.add(event.code);
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run?.phase === 'playing') togglePause();
});

function clearInput() {
  keys.clear();
  if (pointer && arenaHost.hasPointerCapture(pointer.id)) arenaHost.releasePointerCapture(pointer.id);
  pointer = undefined;
}

arenaHost.addEventListener('pointerdown', (event) => {
  if (run?.phase !== 'playing' || event.pointerType === 'mouse' || pointer) return;
  mouseAim = undefined;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0 };
  arenaHost.setPointerCapture(event.pointerId);
});
arenaHost.addEventListener('pointermove', (event) => {
  if (run?.phase === 'playing' && event.pointerType === 'mouse') {
    mouseAim = { x: event.clientX, y: event.clientY };
    return;
  }
  if (!pointer || pointer.id !== event.pointerId) return;
  pointer.dx = (event.clientX - pointer.x) / 34;
  pointer.dy = (event.clientY - pointer.y) / 34;
});
arenaHost.addEventListener('lostpointercapture', (event) => {
  if (pointer?.id === event.pointerId) pointer = undefined;
});

function inputVector() {
  if (pointer) return { x: pointer.dx, y: pointer.dy };
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  return { x: Number(right) - Number(left), y: Number(down) - Number(up) };
}

function stepBattle(active: Run, dt: number) {
  if (active !== run || dt <= 0) return;
  const previousXp = active.xp;
  const previousCoins = active.rewardCoins;
  const aim = mouseAim && battle?.worldAim(mouseAim);
  advanceRun(active, dt, inputVector(), aim);
  recordProgress(active);
  if (profile.settings.sound) {
    if (active.phase === 'level-up') playCue('level');
    else if (active.phase === 'survived') playCue('clear');
    else if (active.phase === 'defeated') playCue('defeat');
    else if (active.rewardCoins > previousCoins) playCue('coin');
    else if (active.xp > previousXp) playCue('gem');
  }
  renderHud(active);
  renderPhase(active);
}
