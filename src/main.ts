import './style.css';
import { initializeTypography } from './typography/runtime';
void initializeTypography();
if (import.meta.env.DEV) void import('./typography/studio').then(m => m.mountTypographyStudio());
import { mountLandscapeHint } from './landscape-hint';
import { showBattleMap } from './battle-map';
import { mountDungeon } from './dungeon-ui';
import { mountExpeditionLobby, syncHubStationNotices } from './expedition-lobby';
import type { Destination } from './game/ship';
import { equipmentResultMarkup, equipmentSetsMarkup, equipmentShopMarkup, equippedSlotsMarkup, inventoryMarkup } from './equipment-ui';
import { createDirectionGuide, edgeGuideSize, projectGuide } from './facility-guide';
import { captainFrameSize, playCaptainRoar } from './game/captain-art';
import { createBackgroundMusic } from './game/bgm';
import { sailors } from './game/characters';
import type { BattleScene } from './game/battle-scene';
import { isMiniBoss } from './game/enemies';
import { equipmentSlots, findEquipment, type EquipmentId } from './game/equipment';
import { guardCaptainName } from './game/guard-captain';
import { guardianName } from './game/guardian';
import { jesterName } from './game/jester';
import { drawPortrait } from './game/pixel-art';
import { buyEquipment, buyUpgrade, maxShopLevel, profileKey, readProfile, shopItems, shopPrice, startingLoadout, toggleEquipment, updateProfile, type Profile } from './game/profile';
import { enableSound, playCue, playEnemyHits } from './game/sound';
import { specialAttacks, specialLimit } from './game/special-attacks';
import { stageOneRegions } from './game/stage-one/layout';
import { bossStage, stages, stageUnlocked, survivalStages, type BattleView, type Point, type Stage } from './game/stages';
import { activeBoss, advanceRun, createRun, pendingFortObjective, pickUpgrade, playerMaxMana, practiceCommand, xpRequired, type Run, type Upgrade } from './game/survival';
import { handleMenuKey, menuControls, menuEntry, replaceMenuList } from './menu-input';
import { mountShip } from './ship-ui';
import { mountPirateUi, syncPirateSlider } from './pirate-ui';
import { typographyLabel } from './typography';
import { mountGameLanguage } from './typography/language';
mountPirateUi(document.querySelector<HTMLElement>('#pages')!);

// Only the same-origin deck frame may request the survival voyage room.
const deckHost=new URLSearchParams(location.search).get('fromDeck')==='1'
  && window.frameElement?.id==='deck-voyage' ? window.frameElement : null;
const screens = [...document.querySelectorAll<HTMLElement>('[data-screen]')];
const wallet = document.querySelector<HTMLElement>('#wallet')!;
const shipCanvas = document.querySelector<HTMLCanvasElement>('#ship-deck')!;
const lobbyTitle = document.querySelector<HTMLElement>('#lobby-title')!;
const stageObjectiveLabel = document.querySelector<HTMLElement>('#stage-objective')!;
const stageEnding = document.querySelector<HTMLButtonElement>('#stage-ending')!;
const stageList = document.querySelector<HTMLElement>('#stage-list')!;
const shopList = document.querySelector<HTMLElement>('#shop-list')!;
const shopStatus = document.querySelector<HTMLElement>('#shop-status')!;
const equipmentShop = document.querySelector<HTMLElement>('#equipment-shop')!;
const equipmentShopList = document.querySelector<HTMLElement>('#equipment-shop-list')!;
const equipmentSlot = document.querySelector<HTMLSelectElement>('#equipment-slot')!;
const shopTabs = [...document.querySelectorAll<HTMLButtonElement>('[data-shop-view]')];
const equippedSlots = document.querySelector<HTMLElement>('#equipped-slots')!;
const equipmentSets = document.querySelector<HTMLElement>('#equipment-sets')!;
const equipmentList = document.querySelector<HTMLElement>('#equipment-list')!;
const equipmentStatus = document.querySelector<HTMLElement>('#equipment-status')!;
const languageSetting = document.querySelector<HTMLSelectElement>('#setting-language')!;
const applyGameLanguage = mountGameLanguage(document.body);
const soundSetting = document.querySelector<HTMLInputElement>('#setting-sound')!;
const bgmSetting = document.querySelector<HTMLInputElement>('#setting-bgm-enabled')!;
const bgmVolumeSetting = document.querySelector<HTMLInputElement>('#setting-bgm-volume')!;
const bgmVolumeValue = document.querySelector<HTMLElement>('#bgm-volume-value')!;
const musicPlayer = document.querySelector<HTMLAudioElement>('#game-bgm')!;
const music = createBackgroundMusic(musicPlayer);
let bgmEnabled = false;
const titleSoundButton = document.querySelector<HTMLButtonElement>('#title-sound')!;
const effectsSetting = document.querySelector<HTMLInputElement>('#setting-effects')!;
const endingTitle = document.querySelector<HTMLElement>('#ending-title')!;
const endingText = document.querySelector<HTMLElement>('#ending-text')!;
const lobbyStage = document.querySelector<HTMLElement>('#lobby-stage')!;
const crew = document.querySelector<HTMLElement>('#crew')!;
const details = document.querySelector<HTMLElement>('#sailor-details')!;
const startButton = document.querySelector<HTMLButtonElement>('#start')!;
const startLabel = document.querySelector<HTMLElement>('#start-label')!;
const startError = document.querySelector<HTMLElement>('#start-error')!;
const arenaHost = document.querySelector<HTMLElement>('#arena')!;
const gameScreen = document.querySelector<HTMLElement>('#game')!;
const combatHud = document.querySelector<HTMLElement>('#combat-hud')!;
const overlay = document.querySelector<HTMLElement>('#game-overlay')!;
const pauseButton = document.querySelector<HTMLButtonElement>('#pause')!;
const battleMapButton = document.querySelector<HTMLButtonElement>('#battle-map')!;
const autoAimButton = document.querySelector<HTMLButtonElement>('#auto-aim')!;
const autoAimLabel = autoAimButton.querySelector('strong')!;
const hudTime = document.querySelector<HTMLElement>('#hud-time')!;
const hudItem = document.querySelector<HTMLElement>('#hud-item')!;
const stageRegion = document.querySelector<HTMLElement>('#stage-region')!;
const fortGuide = createDirectionGuide('해군 요새');
fortGuide.element.classList.add('fort-guide');
fortGuide.element.hidden = true;
fortGuide.element.setAttribute('aria-hidden', 'true');
combatHud.append(fortGuide.element);
const stageMetrics = document.querySelector<HTMLElement>('#stage-metrics')!;
const practiceMetrics = document.querySelector<HTMLButtonElement>('#practice-metrics')!;
const practiceWorld = document.querySelector<HTMLButtonElement>('#practice-world')!;
const hpMeter = document.querySelector<HTMLProgressElement>('#health-meter')!;
const manaMeter = document.querySelector<HTMLProgressElement>('#mana-meter')!;
const xpMeter = document.querySelector<HTMLProgressElement>('#xp-meter')!;
const bossHealthMeter = document.querySelector<HTMLProgressElement>('#boss-health-meter')!;
const bossPhase = document.querySelector<HTMLElement>('#boss-phase')!;
const practicePanel = document.querySelector<HTMLElement>('#practice-panel')!;
const practiceToggle = document.querySelector<HTMLButtonElement>('#practice-toggle')!;
const practiceTools = document.querySelector<HTMLElement>('#practice-tools')!;
const practiceStatus = document.querySelector<HTMLElement>('#practice-status')!;
const practiceVault = document.querySelector<HTMLButtonElement>('[data-practice="vault"]')!;
const practiceMiniBoss = document.querySelector<HTMLButtonElement>('[data-practice="mini-boss"]')!;
const practiceHealthButton = document.querySelector<HTMLButtonElement>('[data-practice="unlimited-health"]')!;
const practiceHealthLabel = practiceHealthButton.querySelector('strong')!;
manaMeter.max = playerMaxMana;

let selected = sailors[0];
let selectedStage = stages[0];
let profile = readProfile();
let pendingSound: { value: boolean } | undefined;
let pendingBgmVolume: { value: number } | undefined;
let autoAim = profile.settings.autoAim;
let page = 'title';
let practiceMode = false;
let worldDebugMap = false;
let practiceWorldSeed: number | undefined;
let run: Run | undefined;
let musicRun: Run | undefined;
let battle: BattleScene | undefined;
let nextMetricsAt = 0;
let battleRequest: Promise<BattleScene> | undefined;
let recordedCoins = 0;
let recordedClear = false;
let recordedEquipment = false;
let lastHud = '';
let lastPhase = '';
let disposeChart: (() => void) | undefined;
let pointer: { id: number; x: number; y: number; dx: number; dy: number; dragged: boolean } | undefined;
let pointerAim: Point | undefined;
const keys = new Set<string>();
const dungeon = mountDungeon(document.querySelector<HTMLElement>('#dungeon')!, {
  sync: () => syncMusic(),
  exit: () => showPage('home'),
  sound: () => pendingSound?.value ?? profile.settings.sound,
  volume: () => pendingBgmVolume?.value ?? profile.settings.bgmVolume,
  setSound,
  bgmEnabled: () => bgmEnabled,
  setBgmEnabled,
  previewVolume: previewBgmVolume,
  saveVolume: saveBgmVolume,
});
let expeditionLaunch: 'new' | 'resume' = 'resume';
const expeditionLobby = mountExpeditionLobby(document.querySelector<HTMLElement>('#expedition-hub')!, {
  launch(mode) { expeditionLaunch = mode; showPage('dungeon'); },
  classic: openShipDestination,
  sound: () => pendingSound?.value ?? profile.settings.sound,
  volume: () => pendingBgmVolume?.value ?? profile.settings.bgmVolume,
  setSound,
  bgmEnabled: () => bgmEnabled,
  setBgmEnabled,
  previewVolume: previewBgmVolume,
  saveVolume: saveBgmVolume,
});
const shipStations = document.querySelector<HTMLElement>('#ship-stations')!;
const ship = mountShip(shipCanvas, shipStations, document.querySelector<HTMLCanvasElement>('#ship-minimap')!, inputVector,
  (destination) => { expeditionLobby.open(destination); showPage('expedition-hub'); });

function openShipDestination(destination: Destination) {
  if (destination === 'practice' || destination === 'stages') {
    practiceMode = destination === 'practice';
    if (!practiceMode && !stageUnlocked(selectedStage, readProfile().clearedStages)) selectedStage = survivalStages[0];
    showPage('lobby');
  } else {
    showPage(destination);
  }
}

equipmentSlot.innerHTML = equipmentSlots.map((slot) => `<option value="${slot.id}">${slot.label}</option>`).join('');

function showPage(next: string, returning = false) {
  if (page === 'title' && next === 'home' && !deckHost &&
      new URLSearchParams(location.search).get('lobby') !== '2d') {
    location.assign('/dev/lobby-3d/index.html');
    return;
  }
  if (next === 'home' && run && !run.practice && (run.phase === 'playing' || run.phase === 'paused')) {
    run.phase = 'retreated';
    recordProgress(run);
    renderPhase(run);
    return;
  }
  if (deckHost && next === 'home') {
    deckHost.dispatchEvent(new Event('voyage:back'));
    return;
  }
  const screen = screens.find((entry) => entry.dataset.screen === next);
  if (!screen) return;
  const previous = page;
  if (previous === 'home' && next !== 'home') ship.hide();
  if (previous === 'dungeon' && next !== 'dungeon') dungeon.hide();
  if (previous === 'expedition-hub' && next !== 'expedition-hub') expeditionLobby.hide();
  const keyboard = document.activeElement?.matches(':focus-visible');
  page = next;
  document.body.dataset.page = next;
  for (const entry of screens) entry.hidden = entry !== screen;
  if (next !== 'game') {
    disposeChart?.();
    disposeChart = undefined;
    run = undefined;
    pointerAim = undefined;
    battle?.setRun();
    clearInput();
  }
  if (next === 'lobby') startError.hidden = true;
  if (next === 'dungeon') dungeon.show(expeditionLaunch);
  if (next === 'shop') shopStatus.textContent = '';
  if (next === 'equipment') equipmentStatus.textContent = '';
  if (previous === 'title' && next === 'home' && profile.settings.sound) enableSound();
  refreshProfile();
  window.scrollTo(0, 0);
  if (next === 'home') {
    practiceMode = false;
    ship.show();
    syncHubStationNotices(shipStations);
    shipCanvas.focus({ preventScroll: true });
    return;
  }
  if (next !== 'game') {
    const returnTarget = returning ? menuControls(screen).find((control) => control.dataset.page === previous) : undefined;
    (returnTarget ?? menuEntry(screen) ?? screen.querySelector('h1'))?.focus({ preventScroll: !keyboard });
  }
}

function stageLabel(stage: Stage) {
  return `${stage.number}탄 · ${stage.name}`;
}

function stageObjective(stage: Stage) {
  if (stage.kind === 'boss') return `${guardianName} 처치`;
  return stage.finalBoss ? `${stage.duration}초 생존 · 왕실 해군 요새에서 ${guardCaptainName} 격파` : `${stage.duration}초 생존`;
}

const miniBossNames = { boss: '중간 보스', jester: jesterName };

const stagePositions: Record<Stage['id'], readonly [number, number]> = {
  meadow: [50, 49], shore: [72, 59], woods: [27, 58], fen: [41, 66], ruins: [30, 32], vault: [82, 36],
};

function renderVoyage() {
  const available = (stage: Stage) => practiceMode || stageUnlocked(stage, profile.clearedStages);
  lobbyTitle.textContent = practiceMode ? '훈련실' : '항해실';
  replaceMenuList(stageList, stages.map((stage) => {
    const [x, y] = stagePositions[stage.id];
    const open = available(stage);
    const active = stage.id === selectedStage.id;
    const label = stageLabel(stage);
    return `<button type="button" class="route-stop" id="stage-${stage.id}" data-stage="${stage.id}"
      style="--x:${x}%;--y:${y}%" aria-pressed="${active}" data-locked="${!open}"
      aria-label="${label}${open ? '' : ' · 잠김'}" title="${label}${open ? '' : ' · 잠김'}">
      <span aria-hidden="true">${stage.kind === 'boss' ? '✦' : stage.number}</span>
    </button>`;
  }).join(''));
  lobbyStage.textContent = stageLabel(selectedStage);
  const stage = selectedStage;
  const open = available(stage);
  if (!open) {
    stageObjectiveLabel.textContent = stage.kind === 'boss' ? '1~5탄을 모두 클리어하면 열립니다.' : `${stage.number - 1}탄을 클리어하면 열립니다.`;
  } else if (practiceMode) {
    stageObjectiveLabel.textContent = stage.kind === 'boss' ? `${guardianName} 소환 가능`
      : `몬스터·${miniBossNames[stage.miniBoss]}${stage.finalBoss ? `·${guardCaptainName}` : ''} 소환 가능`;
  } else {
    stageObjectiveLabel.textContent = stageObjective(stage);
  }
  const cleared = !practiceMode && profile.clearedStages.includes(stage.id);
  stageEnding.hidden = !cleared;
  stageEnding.dataset.ending = cleared ? stage.id : '';
  startButton.disabled = !open;
  startLabel.textContent = !open ? '잠김' : practiceMode ? '훈련 시작' : stage.kind === 'boss' ? '문 안으로' : '출항';
}

function renderShop() {
  replaceMenuList(equipmentShopList, equipmentShopMarkup(profile, equipmentSlot.value), equipmentSlot);
  const markup = shopItems.map((item) => {
    const level = profile.upgrades[item.id];
    const price = shopPrice(item, level);
    const maxed = level === maxShopLevel;
    const canBuy = !maxed && profile.coins >= price;
    const label = maxed ? '최대 강화' : canBuy ? '구매' : '코인 부족';
    return `<article class="shop-card">
      <span class="training-info"><span class="shop-icon" aria-hidden="true">${item.glyph}</span>
      <span><strong>${item.name}</strong><small>${item.description} · 강화 ${level}/${maxShopLevel}단계</small></span></span>
      <span class="shop-offer">${maxed ? '' : `<span class="shop-cost">${price}코인</span>`}
      <button type="button" id="training-${item.id}" class="secondary" data-buy="${item.id}" aria-label="${item.name} ${label}${maxed ? '' : ` ${price}코인`}" ${canBuy ? '' : 'disabled'}>${label}</button></span>
    </article>`;
  }).join('');
  replaceMenuList(shopList, markup, shopTabs.find((tab) => tab.dataset.shopView === 'training'));
}

function readCurrentProfile() {
  const saved = readProfile();
  if (!pendingSound && !pendingBgmVolume) return saved;
  return {
    ...saved,
    settings: {
      ...saved.settings,
      sound: pendingSound?.value ?? saved.settings.sound,
      bgmVolume: pendingBgmVolume?.value ?? saved.settings.bgmVolume,
    },
  };
}

function renderBgmVolume(volume: number) {
  bgmVolumeSetting.value = String(volume);
  syncPirateSlider(bgmVolumeSetting);
  bgmVolumeValue.textContent = `${volume}%`;
  bgmVolumeSetting.setAttribute('aria-valuetext', `${volume}%`);
  music.setVolume(volume);
}

function refreshProfile() {
  profile = readCurrentProfile();
  if (run) {
    const owned = new Set(profile.ownedEquipment);
    for (const id of owned) run.excludedEquipment.add(id);
    run.pickups = run.pickups.filter((item) => item.kind !== 'equipment' || !owned.has(item.id));
  }
  wallet.textContent = String(profile.coins);
  if (page === 'shop') renderShop();
  if (page === 'equipment') {
    equippedSlots.innerHTML = equippedSlotsMarkup(profile);
    equipmentSets.innerHTML = equipmentSetsMarkup(profile);
    replaceMenuList(equipmentList, inventoryMarkup(profile), document.querySelector<HTMLButtonElement>('#equipment [data-page="shop"]') ?? undefined);
  }
  if (page === 'lobby') {
    renderVoyage();
    renderSailor();
  }
  languageSetting.value = profile.settings.language;
  applyGameLanguage(profile.settings.language);
  soundSetting.checked = profile.settings.sound;
  effectsSetting.checked = profile.settings.reducedEffects;
  renderBgmVolume(profile.settings.bgmVolume);
  syncMusic();
}

const battleMusicPhases = new Set<Run['phase']>(['loading', 'playing', 'level-up', 'treasure', 'map']);

function syncMusic() {
  const audible = bgmEnabled && !document.hidden;
  if (page === 'game') {
    const combat = run;
    const changedRun = musicRun !== combat;
    musicRun = combat;
    const track = combat?.stage.kind === 'boss' || (combat?.stage.number === 1 && combat.guardCaptain) ? 'guardCaptain' : 'battle';
    if (combat?.phase === 'paused') return music.update(track, false);
    if (combat && battleMusicPhases.has(combat.phase)) return music.update(track, audible, changedRun);
    return music.update(undefined, false);
  }
  musicRun = undefined;
  if (page === 'dungeon') {
    const cue = dungeon.music();
    return music.update(cue.track, audible && !cue.paused);
  }
  music.update(page === 'ending' ? undefined : (page === 'home' || page === 'expedition-hub') ? 'deck' : 'menu', audible);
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
}

async function changeEquipment(id: string) {
  const gear = findEquipment(id);
  if (!gear) return;
  const updated = await updateProfile((current) => toggleEquipment(current, id));
  refreshProfile();
  if (page !== 'equipment') return;
  const action = updated.equipped[gear.slot.id] === gear.id ? '장착했습니다' : '해제했습니다';
  equipmentStatus.textContent = `${gear.name}을(를) ${action}.`;
}

function switchShop(view: string) {
  const gear = view === 'equipment';
  equipmentShop.hidden = !gear;
  shopList.hidden = gear;
  for (const tab of shopTabs) tab.setAttribute('aria-pressed', String(tab.dataset.shopView === view));
  shopStatus.textContent = '';
}

function recordProgress(active: Run) {
  if (active.practice) return;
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

function renderAimMode() {
  autoAimButton.setAttribute('aria-pressed', String(autoAim));
  autoAimLabel.textContent = autoAim ? 'ON' : 'OFF';
}

function toggleAutoAim() {
  if (run?.phase !== 'playing') return;
  autoAim = !autoAim;
  renderAimMode();
  changeSetting('autoAim', autoAim);
}

function renderSailor() {
  const { stats, weapon } = startingLoadout(selected, profile);
  for (const button of crew.querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.sailor === selected.id));
  }
  details.style.setProperty('--sailor', selected.color);
  const attributes = [
    ['체력', stats.maxHealth], ['공격력', stats.damage], ['방어력', stats.armor],
    ['이동 속도', stats.speed], ['공격 범위', stats.range], ['공격 쿨타임', `${stats.cooldown.toFixed(2)}초`],
  ];
  details.innerHTML = `
    <div class="detail-heading"><canvas class="detail-portrait" width="64" height="64" aria-hidden="true"></canvas>
      <div><h2>${selected.name}</h2><span class="detail-role">${selected.title} · ${selected.role}</span></div></div>
    <div class="loadout">
      <div><span>${weapon ? '장착 무기' : '기본 무기'}</span><strong>${weapon?.label ?? selected.weapon}</strong><p>${weapon?.description ?? selected.attackDescription}</p></div>
      <div><span>고유 효과</span><strong>${selected.passive}</strong><p>${selected.passiveDescription}</p></div>
    </div>
    <dl class="stat-grid">${attributes.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  drawPortrait(details.querySelector('canvas')!, selected);
}

for (const sailor of sailors) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sailor-card';
  button.dataset.sailor = sailor.id;
  button.style.setProperty('--sailor', sailor.color);
  button.innerHTML = `
    <canvas class="portrait" width="64" height="64" aria-hidden="true"></canvas>
    <strong class="card-text">${sailor.name}</strong>`;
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
  profile = readCurrentProfile();
  if (!practiceMode && !stageUnlocked(selectedStage, profile.clearedStages)) {
    showPage('lobby');
    return;
  }
  if (profile.settings.sound) music.connect(enableSound());
  worldDebugMap = false;
  const active = createRun(selected, selectedStage, startingLoadout(selected, profile), Math.random, profile.ownedEquipment,
    practiceMode, practiceMode ? practiceWorldSeed : undefined);
  active.phase = 'loading';
  run = active;
  recordedCoins = 0;
  recordedClear = false;
  recordedEquipment = false;
  pointerAim = undefined;
  lastHud = '';
  lastPhase = '';
  practicePanel.hidden = !active.practice;
  practiceTools.hidden = false;
  practiceToggle.setAttribute('aria-expanded', 'true');
  practiceStatus.textContent = '';
  practiceVault.hidden = active.stage.kind === 'boss';
  practiceMiniBoss.hidden = active.stage.kind !== 'survival' || !active.stage.finalBoss;
  practiceMetrics.hidden = !active.world?.stageOne;
  practiceWorld.hidden = !active.world?.stageOne;
  practiceMetrics.setAttribute('aria-pressed', 'false');
  stageMetrics.hidden = true;
  stageMetrics.textContent = '';
  renderPracticeHealth(active);
  startError.hidden = true;
  clearInput();
  showPage('game');
  renderAimMode();
  renderHud(active);
  renderPhase(active);

  try {
    battle ??= await (battleRequest ??= import('./game/battle-scene').then(({ mountBattle }) => (
      mountBattle(arenaHost, stepBattle, () => profile.settings.reducedEffects)
    )));
    if (run === active) await battle.prepareStage(active.stage);
    if (run === active) {
      active.phase = document.hidden ? 'paused' : 'playing';
      battle.setRun(active);
      renderPhase(active);
    }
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

function renderFortGuide(target?: Point, view?: BattleView) {
  fortGuide.element.hidden = !target || !view;
  if (!target || !view) return;
  const width = combatHud.clientWidth;
  const height = combatHud.clientHeight;
  const left = Math.min(edgeGuideSize.width / 2 + 12, width / 3);
  const top = Math.min(108, height / 3);
  const location = projectGuide({
    x: (target.x - view.x) * width / view.width,
    y: (target.y - view.y) * height / view.height,
  }, { left, right: width - left, top, bottom: Math.max(top, height - 147) });
  fortGuide.place(location.x, location.y - (location.edge ? 0 : 20), location.edge);
}

function renderHud(active: Run, viewport?: BattleView) {
  const { stage } = active;
  const remaining = !active.practice && stage.kind === 'survival' ? stage.duration - active.elapsed : undefined;
  const finale = stage.kind === 'survival' && stage.finalBoss && remaining !== undefined && remaining <= 0;
  const world = active.world?.stageOne;
  const fort = pendingFortObjective(active);
  const toFort = Boolean(fort);
  const time = toFort ? '요새' : finale ? 'BOSS' : timeLabel(remaining ?? active.elapsed);
  const location = world && active.phase !== 'loading' && active.elapsed - world.discoveredAt < 2.65 ? stageOneRegions[world.region].name : '';
  const regionLabel = toFort ? '요새 표식을 따라 이동하세요' : location;
  stageRegion.hidden = !regionLabel;
  if (stageRegion.textContent !== typographyLabel(regionLabel)) stageRegion.textContent = regionLabel;
  renderFortGuide(active.phase === 'playing' ? fort : undefined, viewport);
  const fight = active.guardian;
  const boss = activeBoss(active);
  const health = Math.ceil(active.player.health);
  const { mana } = active.player;
  const { stats, xp, level } = active;
  const notice = active.itemNotice && active.elapsed < active.itemNotice.until ? active.itemNotice.text : '';
  if (hudItem.textContent !== typographyLabel(notice)) hudItem.textContent = notice;
  const view = `${time}:${health}:${stats.maxHealth}:${mana}:${xp}:${level}:${boss?.kind}:${boss?.health}:${fight?.phase}`;
  if (view === lastHud) return;
  lastHud = view;

  const required = xpRequired(level);
  hudTime.textContent = time;
  hudTime.setAttribute('aria-label', toFort ? '왕실 해군 요새로 이동' : finale ? `${guardCaptainName} 전투` : `${remaining === undefined ? '경과 시간' : '남은 시간'} ${time}`);
  hpMeter.max = stats.maxHealth;
  hpMeter.value = health;
  manaMeter.value = mana;
  xpMeter.max = required;
  xpMeter.value = xp;
  xpMeter.setAttribute('aria-label', `레벨 ${level} 경험치`);
  bossHealthMeter.hidden = !boss;
  if (boss) {
    const name = isMiniBoss(boss.kind) ? miniBossNames[boss.kind] : boss.kind === 'guard-captain' ? guardCaptainName : guardianName;
    bossHealthMeter.max = boss.maxHealth;
    bossHealthMeter.value = boss.health;
    bossHealthMeter.setAttribute('aria-label', `${name} 체력`);
  }
  const phaseLabel = boss && fight ? `${guardianName} 페이즈 ${fight.phase}/3` : '';
  if (bossPhase.textContent !== phaseLabel) bossPhase.textContent = phaseLabel;
}

const passiveIconFrames = ['speed', 'damage', 'haste', 'range', 'health', 'armor', 'pickup', 'experience'];

function upgradeIconMarkup({ id, glyph }: Upgrade) {
  const frame = passiveIconFrames.indexOf(id);
  if (frame < 0) return `<span class="upgrade-icon" aria-hidden="true">${glyph}</span>`;
  const x = frame % 4 * 100 / 3;
  const y = frame >= 4 ? 100 : 0;
  return `<span class="upgrade-icon upgrade-icon-art" style="--icon-x:${x}%;--icon-y:${y}%" aria-hidden="true"></span>`;
}

function renderPhase(active: Run) {
  const view = `${active.phase}:${active.choiceSerial}`;
  if (view === lastPhase) return;
  lastPhase = view;
  syncMusic();
  disposeChart?.();
  disposeChart = undefined;
  const playing = active.phase === 'playing';
  overlay.hidden = playing;
  combatHud.inert = !playing;
  arenaHost.inert = !playing;
  if (playing) {
    overlay.replaceChildren();
    arenaHost.focus({ preventScroll: true });
    return;
  }

  fortGuide.element.hidden = true;
  clearInput();
  if (active.phase === 'map') {
    disposeChart = showBattleMap(overlay, active, toggleBattleMap, worldDebugMap ? (seed) => {
      practiceWorldSeed = seed;
      void startRun();
    } : undefined);
    return;
  }
  if (active.phase === 'loading') {
    overlay.innerHTML = `<div class="overlay-panel" role="status">
      <div class="loading-mark" aria-hidden="true">✦</div>
      <h2 id="overlay-title" class="overlay-title" tabindex="-1">전장을 불러오는 중</h2>
      <p class="overlay-subtitle">주변 지형과 선원을 준비하는 중입니다.</p>
    </div>`;
    overlay.querySelector('h2')?.focus({ preventScroll: true });
    return;
  }
  if (active.phase === 'level-up' || active.phase === 'treasure') {
    const treasure = active.phase === 'treasure';
    overlay.innerHTML = `<div class="overlay-panel choice-panel">
      <h2 id="overlay-title" class="overlay-title">${treasure ? '보물 상자' : `레벨 업 · Lv. ${active.level}`}</h2>
      <p class="overlay-subtitle">${treasure ? '보상' : '강화'} 하나 선택 · 특수공격 ${active.specials.length}/${specialLimit}<span class="keyboard-hint upgrade-guide">← → 이동 · 스페이스바 선택 · 1–3 바로 선택</span></p>
      <div class="upgrades">${active.choices.map((choice, index) => `<button type="button" class="upgrade" data-upgrade="${choice.id}" aria-keyshortcuts="${index + 1}">
        <kbd aria-hidden="true">${index + 1}</kbd>
        <span class="upgrade-heading">${upgradeIconMarkup(choice)}<strong>${choice.name}</strong></span>
        <span class="upgrade-effect">${choice.description}</span>
      </button>`).join('')}</div>
    </div>`;
  } else if (active.phase === 'paused') {
    overlay.innerHTML = `<div class="overlay-panel">
      <h2 id="overlay-title" class="overlay-title">일시정지</h2>
      <p class="overlay-subtitle">특수공격 ${active.specials.length}/${specialLimit}${active.specials.length ? `<br />${active.specials.map(({ id, rank, evolved }) => `${specialAttacks[id].name} ${evolved ? '진화' : `Lv. ${rank}`}`).join(' · ')}` : ''}</p>
      <div class="overlay-actions"><button class="primary" type="button" data-action="resume">계속하기</button><button class="secondary" type="button" data-page="home">${active.practice ? '갑판으로' : '전투 종료'}</button></div>
    </div>`;
  } else {
    const cleared = active.phase === 'survived';
    const celebrating = cleared && active.sailor.id === 'captain';
    const title = active.practice ? '훈련 종료' : cleared ? (active.stage.kind === 'boss' ? '심해의 문지기 격파' : `${active.stage.number}탄 클리어`) : '전투 종료';
    const miniBossName = active.stage.kind === 'survival' ? miniBossNames[active.stage.miniBoss] : '중간 보스';
    const gateOpened = cleared && active.stage.number === 5 && survivalStages.slice(0, -1).every((stage) => profile.clearedStages.includes(stage.id));
    overlay.innerHTML = `<div class="overlay-panel">
      ${celebrating ? `<canvas class="victory-sprite" width="${captainFrameSize}" height="${captainFrameSize}" aria-hidden="true"></canvas>` : ''}
      <h2 id="overlay-title" class="overlay-title">${title}</h2>
      <p class="overlay-subtitle">생존 ${timeLabel(active.elapsed)} · Lv. ${active.level} · 처치 ${active.kills}${active.practice ? '<br />훈련 보상은 이번 전투에만 적용됩니다.' : `<br />지갑에 코인 ${active.rewardCoins}개 획득${cleared ? ` · 클리어 보상 ${active.stage.clearReward}개 포함` : ''}`}${active.boss === 'defeated' ? `<br />${miniBossName} 처치` : ''}${active.finalBoss === 'defeated' ? `<br />${guardCaptainName} 격파` : ''}</p>
      ${gateOpened ? '<p class="overlay-subtitle">스테이지 선택에서 석문이 열렸습니다.</p>' : ''}
      ${active.practice ? '' : `<div class="result-equipment" id="result-equipment" role="status">${active.collectedEquipment.length ? '<p>장비 상자를 여는 중…</p>' : equipmentResultMarkup([])}</div>`}
      <div class="overlay-actions">${cleared ? '<button class="primary" type="button" data-action="ending">엔딩 보기</button>' : '<button class="primary" type="button" data-action="retry">다시 도전</button>'}<button class="secondary" type="button" data-page="lobby">스테이지 선택</button><button class="secondary" type="button" data-page="equipment">장비 보관함</button><button class="secondary" type="button" data-page="shop">상점으로</button><button class="secondary" type="button" data-page="home">홈으로</button></div>
    </div>`;
    const victory = overlay.querySelector('canvas');
    if (victory) playCaptainRoar(victory, !profile.settings.reducedEffects && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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

function togglePracticeTools() {
  if (!run?.practice || run.phase !== 'playing') return;
  practiceTools.hidden = !practiceTools.hidden;
  practiceToggle.setAttribute('aria-expanded', String(!practiceTools.hidden));
}

function renderPracticeHealth(active: Run) {
  practiceHealthButton.setAttribute('aria-pressed', String(active.unlimitedHealth));
  practiceHealthLabel.textContent = active.unlimitedHealth ? 'ON' : 'OFF';
}

function renderStageMetrics() {
  if (stageMetrics.hidden || performance.now() < nextMetricsAt) return;
  nextMetricsAt = performance.now() + 500;
  const metrics = battle?.stageOneMetrics();
  if (!metrics) return;
  const ms = (value: number) => value.toFixed(1);
  stageMetrics.textContent = [
    `${Math.round(metrics.fps)} FPS · ${ms(metrics.averageMs)} ms · P95 ${ms(metrics.p95Ms)} ms`,
    `전투·화면 갱신 ${ms(metrics.updateMs)} ms`,
    `활성 ${metrics.active} · 로드 ${metrics.loaded}/${metrics.prefetch} · 화면 ${metrics.visible}`,
    `적 ${metrics.activeEnemies}/${metrics.enemies} · 소품 ${metrics.props} · 캐릭터·전리품 ${metrics.renderActors}`,
    `생성 ${ms(metrics.buildMs)} ms · 타일 합성 ${ms(metrics.rasterMs)} ms`,
    `타일 캐시 ${metrics.textureMiB} MiB · JS 힙 ${metrics.heapMiB === undefined ? '—' : `${Math.round(metrics.heapMiB)} MiB`}`,
  ].join('\n');
}

function toggleStageMetrics() {
  if (!run?.world?.stageOne) return;
  stageMetrics.hidden = !stageMetrics.hidden;
  practiceMetrics.setAttribute('aria-pressed', String(!stageMetrics.hidden));
  nextMetricsAt = 0;
  renderStageMetrics();
}

function toggleBattleMap() {
  if (!run || (run.phase !== 'playing' && run.phase !== 'map')) return;
  if (run.phase === 'map') worldDebugMap = false;
  run.phase = run.phase === 'playing' ? 'map' : 'playing';
  renderPhase(run);
}

function toggleWorldDebug() {
  if (run?.phase === 'map' && worldDebugMap) toggleBattleMap();
  else if (run?.phase === 'playing' && run.practice && run.world?.stageOne) {
    worldDebugMap = true;
    toggleBattleMap();
  }
}

startButton.addEventListener('click', startRun);
pauseButton.addEventListener('click', togglePause);
battleMapButton.addEventListener('click', toggleBattleMap);
practiceToggle.addEventListener('click', togglePracticeTools);
autoAimButton.addEventListener('click', (event) => {
  toggleAutoAim();
  if (event.detail > 0) arenaHost.focus({ preventScroll: true });
});
document.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.practice && run?.practice && run.phase === 'playing') {
    if (button === practiceMetrics) {
      toggleStageMetrics();
    } else if (button === practiceWorld) {
      toggleWorldDebug();
    } else if (button.dataset.practice === 'vault') {
      selectedStage = bossStage;
      void startRun();
    } else {
      const notice = practiceCommand(run, button.dataset.practice);
      if (button.dataset.practice === 'boss') syncMusic();
      if (notice) practiceStatus.textContent = notice;
      if (button === practiceHealthButton) renderPracticeHealth(run);
    }
    return;
  }
  if (button.dataset.page) showPage(button.dataset.page, button.hasAttribute('data-menu-back'));
  if (button.dataset.buy) void purchase(button.dataset.buy);
  if (button.dataset.buyEquipment) void purchaseEquipment(button.dataset.buyEquipment);
  if (button.dataset.equip) void changeEquipment(button.dataset.equip);
  if (button.dataset.shopView) switchShop(button.dataset.shopView);
  const stage = stages.find((candidate) => candidate.id === button.dataset.stage);
  if (stage && page === 'lobby') {
    selectedStage = stage;
    renderVoyage();
    startError.hidden = true;
  }
  const completed = stages.find((candidate) => candidate.id === button.dataset.ending && profile.clearedStages.includes(candidate.id));
  if (completed) showEnding(completed);
  if (button.dataset.upgrade) choose(button.dataset.upgrade);
  if (button.dataset.action === 'resume') togglePause();
  if (button.dataset.action === 'retry') startRun();
  if (button.dataset.action === 'ending' && run?.phase === 'survived') showEnding(run.stage);
});
equipmentSlot.addEventListener('change', () => {
  replaceMenuList(equipmentShopList, equipmentShopMarkup(profile, equipmentSlot.value), equipmentSlot);
  shopStatus.textContent = '';
});
function setSound(sound: boolean) {
  if (sound !== profile.settings.sound) {
    const pending = { value: sound };
    pendingSound = pending;
    profile = readCurrentProfile();
    const settle = () => {
      if (pendingSound !== pending) return;
      pendingSound = undefined;
      refreshProfile();
    };
    void updateProfile((current) => ({ ...current, settings: { ...current.settings, sound } })).then(settle, settle);
  }
  if (sound) enableSound();
}

function setBgmEnabled(enabled: boolean) {
  bgmEnabled = enabled;
  bgmSetting.checked = enabled;
  titleSoundButton.textContent = enabled ? '음악 끄기' : '음악 재생';
  titleSoundButton.setAttribute('aria-pressed', String(enabled));
  if (enabled) music.connect(enableSound());
  syncMusic();
}

titleSoundButton.addEventListener('click', () => setBgmEnabled(!bgmEnabled));
bgmSetting.addEventListener('change', () => setBgmEnabled(bgmSetting.checked));
soundSetting.addEventListener('change', () => {
  setSound(soundSetting.checked);
});
function previewBgmVolume(value: number) {
  pendingBgmVolume = { value };
  renderBgmVolume(pendingBgmVolume.value);
}

function saveBgmVolume() {
  const pending = pendingBgmVolume;
  if (!pending) return;
  const settle = () => {
    if (pendingBgmVolume !== pending) return;
    pendingBgmVolume = undefined;
    refreshProfile();
  };
  void updateProfile((current) => ({
    ...current,
    settings: { ...current.settings, bgmVolume: pending.value },
  })).then(settle, settle);
}

bgmVolumeSetting.addEventListener('input', () => previewBgmVolume(bgmVolumeSetting.valueAsNumber));
bgmVolumeSetting.addEventListener('change', saveBgmVolume);
document.addEventListener('pointerdown', () => music.retry(), { capture: true });
document.addEventListener('keydown', () => music.retry(), { capture: true });
languageSetting.addEventListener('change', () => changeSetting('language', languageSetting.value === 'en' ? 'en' : 'ko'));
effectsSetting.addEventListener('change', () => changeSetting('reducedEffects', effectsSetting.checked));
window.addEventListener('storage', (event) => {
  if (event.key === profileKey || event.key === null) refreshProfile();
});

const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
const previousCard = new Set(['KeyW', 'KeyA', 'ArrowUp', 'ArrowLeft']);
const aimKeys = new Set(['KeyI', 'KeyJ', 'KeyK', 'KeyL']);

function focusUpgradeAtPointer(event: PointerEvent) {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLButtonElement>('[data-upgrade]');
  if (card && card !== document.activeElement) card.focus({ preventScroll: true });
}

overlay.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse' || event.pointerType === 'pen') focusUpgradeAtPointer(event);
});
overlay.addEventListener('pointerdown', focusUpgradeAtPointer);

function handleUpgradeKey(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault();
    return true;
  }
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
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;

  if (!run) {
    if (page === 'title') {
      if (document.activeElement === titleSoundButton && (event.key === ' ' || event.key === 'Enter')) return;
      if (event.repeat || ['Tab', 'Escape', 'Shift', 'Control', 'Meta', 'Alt'].includes(event.key)) return;
      event.preventDefault();
      showPage('home');
      return;
    }
    if (page === 'home') {
      if (event.code === 'Escape' && !event.repeat) {
        event.preventDefault();
        showPage('title');
      } else if (document.activeElement instanceof HTMLButtonElement && event.code !== 'KeyE') {
        handleMenuKey(event, shipCanvas.closest<HTMLElement>('[data-screen]')!);
      } else if (movement.has(event.code)) {
        event.preventDefault();
        keys.add(event.code);
      } else if (event.code === 'Space' || event.code === 'KeyE') {
        event.preventDefault();
        if (!event.repeat) ship.interact();
      }
      return;
    }
    const screen = screens.find((entry) => entry.dataset.screen === page);
    if (!screen) return;
    if (page === 'dungeon' && dungeon.handleKey(event)) return;
    if (page === 'expedition-hub' && expeditionLobby.key(event)) return;
    if (event.code === 'Escape' && !event.repeat) {
      const back = screen.querySelector<HTMLButtonElement>('[data-menu-back]');
      if (back) {
        event.preventDefault();
        back.click();
      }
    } else {
      handleMenuKey(event, screen);
    }
    return;
  }

  if (!event.repeat && event.code === 'F4' && run.practice && run.world?.stageOne) {
    event.preventDefault();
    toggleWorldDebug();
    return;
  }

  if (!event.repeat && (event.code === 'KeyM' || event.code === 'Escape' && run.phase === 'map')) {
    if (run.phase === 'playing' || run.phase === 'map') {
      event.preventDefault();
      toggleBattleMap();
      return;
    }
  }
  if (event.code === 'Escape' && !event.repeat) {
    event.preventDefault();
    if (run.phase === 'playing' || run.phase === 'paused') togglePause();
    else if (run.phase !== 'level-up') overlay.querySelector<HTMLButtonElement>('[data-page="home"]')?.click();
    return;
  }

  if (!overlay.hidden) {
    const choosing = run.phase === 'level-up' || run.phase === 'treasure';
    if (choosing && handleUpgradeKey(event)) return;
    if (event.key === 'Tab') {
      const controls = menuControls(overlay);
      const index = controls.findIndex((control) => control === document.activeElement);
      if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
        event.preventDefault();
        controls[event.shiftKey ? controls.length - 1 : 0]?.focus();
      }
    } else if (!choosing) {
      handleMenuKey(event, overlay);
    }
    return;
  }

  if (run.phase !== 'playing') return;

  if (event.code === 'KeyF' && !event.repeat) {
    event.preventDefault();
    toggleAutoAim();
  } else if (event.code === 'KeyP' && !event.repeat && run.practice) {
    event.preventDefault();
    togglePracticeTools();
  } else if (event.code === 'F3' && !event.repeat && run.world?.stageOne) {
    event.preventDefault();
    toggleStageMetrics();
  } else if (movement.has(event.code) || aimKeys.has(event.code)) {
    event.preventDefault();
    if (aimKeys.has(event.code)) pointerAim = undefined;
    keys.add(event.code);
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => {
  syncMusic();
  if (document.hidden && run?.phase === 'playing') togglePause();
});

function clearInput() {
  keys.clear();
  ship.resetInput();
  if (pointer && arenaHost.hasPointerCapture(pointer.id)) arenaHost.releasePointerCapture(pointer.id);
  pointer = undefined;
}

for (const event of ['selectstart', 'contextmenu']) {
  gameScreen.addEventListener(event, (interaction) => interaction.preventDefault());
}

arenaHost.addEventListener('pointerdown', (event) => {
  if (run?.phase !== 'playing') return;
  if (event.pointerType === 'mouse') {
    if (event.button === 0) pointerAim = { x: event.clientX, y: event.clientY };
    return;
  }
  if (pointer) return;
  pointerAim = undefined;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, dragged: false };
  arenaHost.setPointerCapture(event.pointerId);
});
arenaHost.addEventListener('pointermove', (event) => {
  if (run?.phase === 'playing' && event.pointerType === 'mouse') {
    pointerAim = { x: event.clientX, y: event.clientY };
    return;
  }
  if (!pointer || pointer.id !== event.pointerId) return;
  pointer.dx = (event.clientX - pointer.x) / 34;
  pointer.dy = (event.clientY - pointer.y) / 34;
  pointer.dragged ||= Math.hypot(pointer.dx, pointer.dy) > .25;
});
arenaHost.addEventListener('pointerup', (event) => {
  if (pointer?.id !== event.pointerId) return;
  if (run?.phase === 'playing' && !pointer.dragged && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 8.5) {
    pointerAim = { x: event.clientX, y: event.clientY };
  }
  pointer = undefined;
});
for (const event of ['pointercancel', 'lostpointercapture'] as const) {
  arenaHost.addEventListener(event, (interaction) => {
    if (pointer?.id === interaction.pointerId) pointer = undefined;
  });
}

function inputVector() {
  if (pointer) return { x: pointer.dx, y: pointer.dy };
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  return { x: Number(right) - Number(left), y: Number(down) - Number(up) };
}

function stepBattle(active: Run, dt: number, view: BattleView) {
  if (active !== run || dt <= 0) return;
  const previousXp = active.xp;
  const previousCoins = active.rewardCoins;
  const previousGuard = active.guardCaptain;
  const aim = pointerAim && battle?.worldAim(pointerAim);
  const aimDirection = { x: Number(keys.has('KeyL')) - Number(keys.has('KeyJ')), y: Number(keys.has('KeyK')) - Number(keys.has('KeyI')) };
  advanceRun(active, dt, inputVector(), aim, aimDirection.x || aimDirection.y ? aimDirection : undefined, view, autoAim);
  if (previousGuard !== active.guardCaptain) syncMusic();
  recordProgress(active);
  if (profile.settings.sound) {
    playEnemyHits(active.enemyHits);
    if (active.phase === 'level-up' || active.phase === 'treasure') playCue('level');
    else if (active.phase === 'survived') playCue('clear');
    else if (active.phase === 'defeated') playCue('defeat');
    else if (active.rewardCoins > previousCoins) playCue('coin');
    else if (active.xp > previousXp) playCue('gem');
  }
  renderHud(active, view);
  renderStageMetrics();
  renderPhase(active);
}

if (deckHost) {
  document.body.classList.add('from-deck');
  document.querySelector('#lobby .voyage-back')!.textContent = '‹ 갑판으로 돌아가기';
  openShipDestination('stages');
  deckHost.dispatchEvent(new Event('voyage:ready'));
} else mountLandscapeHint();
