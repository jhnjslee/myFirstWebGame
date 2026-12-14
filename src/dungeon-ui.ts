import { battleLayers, loadDungeonArt, sailorFor } from './dungeon-arena';
import { boxCenter, cardFace, createCardEffects, gameCard } from './dungeon-card-view';
import { createCombatFeedback } from './dungeon-combat-feedback';
import { dungeonFeel, readDungeonFeel, saveDungeonFeel } from './dungeon-feel';
import { heroPortrait } from './dungeon-hero-art';
import { createHeroAnimator } from './dungeon-hero-motion';
import { hudButton, partyHudMarkup, rewardCards, updatePartyHud } from './dungeon-hud-view';
import { pixelIcon } from './dungeon-icons';
import { crewPanel, fusionPanel, growthPanel, overviewMarkup, prepButton, routeMarkup } from './dungeon-prep-view';
import { activeDepth, floorMarkup, previewSkillSP, raidButton, skillDetail, skillHint, skillIcon, type Pick } from './dungeon-raid-view';
import { dungeonProjection, setDungeonProjection } from './dungeon-projection';
import { dungeonSceneFor } from './dungeon-scenes';
import { createDungeonSound, type DungeonCue } from './dungeon-sound';
import { createWaveView } from './dungeon-wave-view';
import { crewIds, dungeonName, rooms, type CrewId } from './game/dungeon/chapter';
import { autoFuse, autoPlaceSkills, availableSkill, boardIssue, claimRaidReward, createRaidBoard, crewInRow, depthOf, equippableSkills, fuse, fusionIds, fusionMatches, ingredientsFor, jobs,
  putCrew, putSkill, raidConfig, rowSP, skillFor, skillIds, slotIssue, starterSkills, type RaidSkill } from './game/dungeon/raid-board';
import { readRaidProgress, saveRaidProgress } from './game/dungeon/raid-progress';
import { advanceRoom, createRaidRun, dungeonTick, dungeonStepSeconds, endDungeon, enterRoom, mayReorganize,
  moveRaidFighter, nextWave, type CombatEvent, type DungeonRun } from './game/dungeon/run';
import { menuControls } from './menu-input';
import './dungeon.css';

type Drawer = 'pack' | 'book' | 'favorites' | 'map' | 'shop' | 'audio' | 'crew' | 'fusion' | 'growth';
interface DungeonAudio {
  sync: () => void;
  sound: () => boolean;
  volume: () => number;
  setSound: (enabled: boolean) => void;
  previewVolume: (value: number) => void;
  saveVolume: () => void;
}
interface Drag {
  selection: Pick;
  pointerId: number;
  startX: number;
  startY: number;
  fromDeck: boolean;
  origin: ReturnType<typeof boxCenter>;
  active: boolean;
  target?: HTMLElement;
}
const finished = (run: DungeonRun) => run.phase === 'cleared' || run.phase === 'defeat' || run.phase === 'retreated';
const skillDrawer = (drawer: Drawer | undefined) => drawer === 'pack' || drawer === 'book' || drawer === 'favorites';

export function mountDungeon(root: HTMLElement, audio: DungeonAudio) {
  const animator = createHeroAnimator();
  const field = createWaveView();
  const cards = createCardEffects(root);
  const sound = createDungeonSound();
  const feel = readDungeonFeel();
  sound.update(feel);
  const cue = (event: DungeonCue) => { if (audio.sound()) sound.play(event); };
  const combatFeel = createCombatFeedback(root, feel, cue);
  const get = (id: string) => root.querySelector<HTMLElement>(`#dungeon-${id}`)!;
  let saved = readRaidProgress();
  let board = createRaidBoard();
  let run: DungeonRun | undefined;
  let launchPreview: DungeonRun | undefined;
  let launchFormation = '';
  let pick: Pick | undefined;
  let dragged: Drag | undefined;
  let detailCrew: CrewId | undefined;
  let drawerSkill: RaidSkill | undefined;
  let drawer: Drawer | undefined;
  let drawerTrigger: HTMLElement | undefined;
  let drawerSlot: number | undefined;
  let crewSlot: number | undefined;
  let fusionIndex = 0;
  let routeRoom = -1;
  let paused = false;
  let speed = 1;
  let frame = 0;
  let previousFrame = 0;
  let accumulator = 0;
  let noticeTimer = 0;
  let rewardDeferred = false;
  let musicKey = '';
  let backdropRoom = -2;
  let projection = dungeonProjection(1, 1, 16, 9);
  const deck = { query: '', sp: '', crew: '', favorite: false, includeUnavailable: false, open: false };
  const resize = new ResizeObserver(() => {
    if (root.hidden) return;
    updateProjection();
    if (run?.phase === 'fighting') field.paintEffects(get('spells') as HTMLCanvasElement, run, projection, feel.effects);
  });

  const music = () => {
    if (!run || finished(run)) return { track: 'menu' as const, paused: false };
    const { queue, cursor } = run.spawn;
    const boss = queue.some(({ kind }, index) => index < cursor && kind === 'jailer');
    return { track: boss ? 'guardCaptain' as const : 'battle' as const, paused: run.phase === 'fighting' && paused };
  };

  function updateMusic() {
    const cue = music();
    const key = `${cue.track}:${cue.paused}`;
    if (key === musicKey) return;
    musicKey = key;
    audio.sync();
  }

  function shell() {
    root.innerHTML = `<div class="raid-shell">
      <div id="dungeon-stage" class="raid-stage">
        <div id="dungeon-arena" class="dungeon-arena" role="region" aria-label="던전 전장">
          <div id="dungeon-backdrop" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-floor-art" class="raid-floor-art" aria-hidden="true"></div>
          <div id="dungeon-shadows" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-units" class="dungeon-layer" aria-hidden="true"><div id="dungeon-enemies" class="dungeon-enemy-actors"></div></div>
          <canvas id="dungeon-spells" class="dungeon-layer" aria-hidden="true"></canvas>
          <div id="dungeon-feedback" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-impacts" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-floor" class="raid-floor" aria-label="진형 및 공용 스킬 보드"></div>
        </div>
      </div>
      <header class="raid-header">
        <div class="raid-heading">${pixelIcon('wheel')}<div><small id="dungeon-mode"></small><h1 id="dungeon-title" tabindex="-1"></h1></div></div>
        <div id="dungeon-route" class="raid-route-host"></div>
        <div id="dungeon-wave" class="raid-wave"><span id="dungeon-progress"></span>
          <progress id="dungeon-meter" aria-label="웨이브 처치 진행도"></progress><span id="dungeon-remaining"></span></div>
        <div class="raid-actions">
          <span id="dungeon-gold"></span>
          ${hudButton('speed', '전투 속도 1배', '×1', 'id="dungeon-speed" data-icon-only')}
          ${hudButton('pause', '일시정지', pixelIcon('pause'), 'id="dungeon-pause" aria-keyshortcuts="Escape"')}
          ${hudButton('map', '던전 정보', pixelIcon('map'))}
          ${hudButton('book', '스킬북', pixelIcon('book'), 'id="dungeon-book"')}
          ${hudButton('audio', '설정', pixelIcon('menu'), 'aria-haspopup="dialog"')}
          <button type="button" data-page="home" hidden>갑판으로</button>
        </div>
      </header>
      <div id="dungeon-range-info" class="raid-range-info" hidden></div>
      <p id="dungeon-notice" class="raid-notice" role="status"></p>
      <div id="dungeon-end" class="raid-end" hidden></div>
      <footer id="dungeon-toolbar" class="raid-toolbar"></footer>
      <span id="dungeon-drag" class="raid-drag" aria-hidden="true" hidden></span>
      <dialog id="dungeon-drawer" class="raid-drawer" aria-labelledby="dungeon-drawer-title"></dialog>
      <dialog id="dungeon-reward" class="raid-reward" aria-labelledby="dungeon-reward-title"></dialog>
    </div>`;
    const modal = get('drawer') as HTMLDialogElement;
    modal.addEventListener('cancel', (event) => { event.preventDefault(); closeDrawer(); });
    modal.addEventListener('click', (event) => { if (event.target === modal) closeDrawer(); });
    get('reward').addEventListener('cancel', (event) => { event.preventDefault(); deferReward(); });
    resize.disconnect();
    resize.observe(get('arena'));
    get('title').focus({ preventScroll: true });
  }

  const editable = () => !run || mayReorganize(run);
  const dockedDrawer = () => editable();
  const panelName = () => !rewardDeferred && board.reward.length && editable() ? 'reward' : drawer ?? (editable() ? 'overview' : undefined);
  const currentScene = () => dungeonSceneFor(rooms[run?.room ?? -1]?.scene);

  function updateProjection() {
    const arena = get('arena');
    if (!arena.clientWidth || !arena.clientHeight) return;
    const { width, height } = currentScene().backdrop;
    projection = dungeonProjection(arena.clientWidth, arena.clientHeight, width, height);
    setDungeonProjection(arena, projection);
  }

  function updateBackdrop() {
    const room = run?.room ?? -1;
    if (room === backdropRoom) return;
    backdropRoom = room;
    const scene = currentScene();
    const { url, width, height } = scene.backdrop;
    get('backdrop').innerHTML = `<img src="${url}" width="${width}" height="${height}" alt="" draggable="false">`;
    get('arena').style.setProperty('--shadow-width', String(scene.shadow.width));
    get('arena').style.setProperty('--shadow-height', String(scene.shadow.height));
    updateProjection();
  }

  function prepAction() {
    const primary = (action: string, label: string, check = true) => prepButton(action, label, 'wheel',
      `class="raid-primary raid-ready" ${check && boardIssue(board) ? 'disabled' : ''}`);
    if (!run) return primary('embark', '준비 완료');
    if (board.reward.length) return primary('reward-open', '전리품 선택', false);
    if (run.phase === 'between-waves') return primary('next-wave', '다음 웨이브');
    if (run.phase === 'won-room') return primary('next-room', '다음 방', false);
    const room = rooms[run.room];
    const label = { combat: '전투 시작', event: '감방 조사', rest: '휴식', treasure: '상자 열기' }[room.kind];
    return `${room.kind === 'event' ? raidButton('skip', '지나가기') : ''}${primary('enter', label)}`;
  }

  const downCrew = () => run?.party.filter(({ hp }) => hp <= 0).map(({ crew }) => crew) ?? [];

  function paintFloor(highlight = pick) {
    const holder = document.createElement('template');
    const context = panelName();
    const match = context === 'fusion' ? fusionMatches(board)[fusionIndex] : undefined;
    const focus = { crewSlot: context === 'crew' ? crewSlot : undefined,
      skillSlot: context === 'pack' ? drawerSlot : undefined, preview: context === 'pack' ? drawerSkill : undefined, fusion: match?.cells };
    const row = highlight ? activeDepth(highlight, board) : focus.skillSlot !== undefined ? depthOf(focus.skillSlot, 3)
      : focus.crewSlot !== undefined ? depthOf(focus.crewSlot, 2) : match ? depthOf(match.cells[0], 3) : -1;
    holder.innerHTML = floorMarkup(board, highlight, row, downCrew(), focus);
    get('floor-art').replaceChildren(holder.content.firstElementChild!);
    get('floor').replaceChildren(holder.content);
    const range = get('range-info');
    range.innerHTML = skillHint(board, highlight);
    range.hidden = !range.textContent;
  }

  function paintToolbar() {
    const host = get('toolbar');
    if (run?.phase === 'fighting') {
      host.innerHTML = partyHudMarkup(run);
      updatePartyHud(host, run);
      return;
    }
    if (run && finished(run)) {
      host.replaceChildren();
      return;
    }
    const hasFusion = fusionMatches(board).length > 0;
    const menus = [['crew', '선원', 'crew'], ['pack', '스킬', 'sword'], ['fusion', '융합', 'link'], ['shop', '보급', 'bag']] as const;
    host.innerHTML = `<nav class="raid-prep" aria-label="던전 준비">
      <div class="raid-tabs" aria-label="편성 메뉴">${menus.map(([action, label, icon]) =>
        prepButton(action, label, icon, `aria-pressed="${panelName() === action}" ${action === 'fusion' && hasFusion ? 'data-ready="true"' : ''}`)).join('')}</div>
      <small id="dungeon-placement-preview" class="raid-placement-preview"></small>
      <div class="raid-prep-actions">
        ${autoPlaceButton()}
        ${board.xp >= (board.growth + 1) * raidConfig.xpPerGrowth ? prepButton('growth', '성장', 'spark', 'data-ready="true"') : ''}
        ${prepAction()}
      </div>
    </nav>`;
  }

  function paintHeader() {
    const index = run?.room ?? 0;
    const room = rooms[index];
    const fighting = run?.phase === 'fighting';
    get('mode').textContent = `${room.name} · ${run ? fighting ? '교전' : finished(run) ? '결과' : '정비' : '출항 준비'}`;
    get('title').textContent = dungeonName;
    const route = get('route');
    route.hidden = Boolean(fighting);
    if (!fighting && routeRoom !== index) {
      route.innerHTML = `<small>${index + 1} / ${rooms.length}</small>${routeMarkup(index)}`;
      routeRoom = index;
    }
    get('wave').hidden = !fighting;
    get('speed').hidden = !fighting;
    get('pause').hidden = !fighting;
    get('book').hidden = !saved.discovered.length && !editable();
    setHudAction('speed', `전투 속도 ${speed}배`, `×${speed}`);
    setHudAction('pause', paused ? '계속' : '일시정지', pixelIcon(paused ? 'play' : 'pause'));
    const gold = get('gold');
    if (gold.dataset.value !== String(run?.gold ?? 0)) {
      gold.dataset.value = String(run?.gold ?? 0);
      gold.innerHTML = `${pixelIcon('gold')} ${gold.dataset.value}`;
    }
    if (!run || !fighting) return;
    const meter = get('meter') as HTMLProgressElement;
    const total = run.spawn.queue.length;
    const killed = run.spawn.cursor - run.enemies.length;
    meter.max = total || 1;
    meter.value = killed;
    get('progress').textContent = `웨이브 ${run.wave + 1} / ${run.waves.length}`;
    const boss = run.enemies.find(({ kind }) => kind === 'jailer');
    get('remaining').textContent = `남은 적 ${total - killed}${boss ? ` · 간수장 ${boss.hp}/${boss.maxHp}` : ''}`;
  }

  function setHudAction(id: string, label: string, glyph: string) {
    const button = get(id);
    if (button.title === label) return;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.querySelector('.raid-hud-label')!.textContent = label;
    button.querySelector('.raid-hud-glyph')!.innerHTML = glyph;
  }

  function paintScene() {
    const formation = board.formation.join(',');
    if (!run && (!launchPreview || formation !== launchFormation)) {
      launchPreview = createRaidRun(board);
      launchFormation = formation;
    }
    const display = run ?? launchPreview!;
    const scene = currentScene();
    const { heroes, layers } = battleLayers(display, scene);
    for (const [name, markup] of Object.entries(layers)) {
      if (get(name).innerHTML !== markup) get(name).innerHTML = markup;
    }
    const spells = get('spells') as HTMLCanvasElement;
    if (display.phase === 'fighting') field.update(get('enemies'), spells, display, scene, projection, feel.effects);
    else {
      field.clear();
      if (spells.width) spells.width = 0;
    }
    animator.update(get('units'), display, heroes, 590 / speed, paused && display.phase === 'fighting', true);
  }

  function paint() {
    if (drawer && get('drawer').dataset.docked === 'true' && !editable()) closeDrawer();
    const focused = document.activeElement as HTMLElement | null;
    const action = focused && root.contains(focused) ? focused.dataset.raid : undefined;
    const phase = run?.phase ?? 'launch';
    const rewardOpen = !rewardDeferred && board.reward.length > 0;
    root.dataset.mode = rewardOpen ? 'reward' : editable() ? 'prepare' : phase;
    root.dataset.phase = phase;
    updateBackdrop();
    paintHeader();
    const showingFloor = editable();
    get('floor').hidden = !showingFloor;
    get('floor-art').hidden = !showingFloor;
    if (showingFloor) paintFloor();
    else get('range-info').hidden = true;
    paintScene();
    const end = get('end');
    end.hidden = !run || !finished(run) || rewardOpen;
    if (run && finished(run)) {
      end.innerHTML = `<strong>${{ cleared: '간수장 격파', defeat: '파티 전멸', retreated: '탐험 종료' }[run.phase as 'cleared' | 'defeat' | 'retreated']}</strong>
        ${board.reward.length ? raidButton('reward-open', '전리품 선택', 'class="raid-primary"') : ''}
        ${raidButton('restart', '다시 편성', 'class="raid-primary"')}<button type="button" data-page="home">갑판으로</button>`;
    }
    paintToolbar();
    paintReward(rewardOpen && !editable());
    syncDrawer();
    if (action && (!drawer || dockedDrawer())) root.querySelector<HTMLButtonElement>(`[data-raid="${action}"]`)?.focus({ preventScroll: true });
    updateMusic();
  }

  function paintReward(open: boolean) {
    const modal = get('reward') as HTMLDialogElement;
    if (open && !modal.open) {
      if (drawer) closeDrawer();
      modal.innerHTML = rewardCards(board.reward);
      modal.showModal();
    } else if (!open && modal.open) modal.close();
  }

  function deferReward() {
    rewardDeferred = true;
    paint();
    root.querySelector<HTMLButtonElement>('[data-raid="reward-open"]')?.focus();
  }

  function notify(message = '', cue: 'info' | 'discovery' | 'fusion' | 'reward' | 'wave' = 'info') {
    window.clearTimeout(noticeTimer);
    const notice = get('notice');
    notice.replaceChildren();
    if (!message) return;
    const toast = document.createElement('span');
    toast.textContent = message;
    toast.dataset.cue = cue;
    notice.append(toast);
    noticeTimer = window.setTimeout(() => notice.replaceChildren(), 2350);
  }

  const autoPlaceButton = () => raidButton('auto-place', '자동 배치', 'title="같은 행에서 발동 가능한 스킬로 빈 칸을 채웁니다"');

  function deckFilters(slot: number | undefined) {
    const row = slot === undefined ? -1 : depthOf(slot, 3);
    const crew = row < 0 ? board.formation : board.formation.slice(row * 2, row * 2 + 2);
    const name = deck.query.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    return `<details class="raid-deck-filter" ${deck.open ? 'open' : ''}><summary>${pixelIcon('menu')} 카드 찾기</summary>
      <div><input type="search" aria-label="스킬 이름" placeholder="스킬 이름" data-deck="query" value="${name}">
      <select data-deck="sp" aria-label="SP 비용"><option value="">모든 SP</option>${[...new Set(skillIds.map((id) => skillFor(id).sp))].sort().map((sp) => `<option value="${sp}" ${deck.sp === String(sp) ? 'selected' : ''}>${sp} SP</option>`).join('')}</select>
      <select data-deck="crew" aria-label="사용 직업"><option value="">사용 직업</option>${crewIds.filter((id) => crew.includes(id)).map((id) => `<option value="${id}" ${deck.crew === id ? 'selected' : ''}>${jobs[id].job}</option>`).join('')}</select>
      <label><input type="checkbox" data-deck="favorite" ${deck.favorite ? 'checked' : ''}> 즐겨찾기</label>
      <label><input type="checkbox" data-deck="includeUnavailable" ${deck.includeUnavailable ? 'checked' : ''}> 장착 불가 포함</label></div></details>`;
  }

  function syncDrawer(resetScroll = false) {
    const dialog = get('drawer') as HTMLDialogElement;
    if (!panelName()) {
      if (dialog.open) dialog.close();
      return;
    }
    const docked = dockedDrawer();
    if (dialog.open && dialog.matches(':modal') === docked) dialog.close();
    renderDrawer(resetScroll);
    if (!dialog.open) {
      if (docked) dialog.show();
      else dialog.showModal();
    }
  }

  function renderDrawer(resetScroll = false) {
    const panel = panelName();
    if (!panel) return;
    const host = get('drawer');
    const docked = dockedDrawer();
    const preserveScroll = !resetScroll && host.dataset.panel === panel;
    const previousScroll = preserveScroll ? host.querySelector('.raid-drawer-body')?.scrollTop ?? 0 : 0;
    const previousDeck = preserveScroll ? host.querySelector('.raid-deck')?.scrollLeft ?? 0 : 0;
    const slot = drawerSlot;
    const equipped = slot === undefined ? null : board.skills[slot];
    const labels = { overview: '다음 구간', pack: docked ? '장착 가능' : '보유 스킬', book: '스킬북', favorites: '즐겨찾기',
      map: '던전 정보', shop: '보급', audio: '설정', crew: '선원', fusion: '스킬 융합', growth: '성장 보상', reward: '전리품 선택' };
    const tabs = skillDrawer(panel === 'reward' || panel === 'overview' ? undefined : panel) ? (['pack', 'book', 'favorites'] as const).map((id) =>
      raidButton(id, labels[id], `aria-pressed="${id === panel}"`)).join('') : '';
    let content = '';
    let controls = '';
    let selected: RaidSkill | undefined;
    if (panel === 'overview') {
      content = overviewMarkup(board, run, downCrew());
    } else if (panel === 'crew') {
      content = crewPanel(board, run, detailCrew, crewSlot);
      if (detailCrew && !run && board.formation.includes(detailCrew)) controls = raidButton('remove-crew', '출전 해제');
    } else if (panel === 'fusion') {
      const matches = fusionMatches(board);
      const matchIndex = Math.min(fusionIndex, Math.max(0, matches.length - 1));
      content = fusionPanel(board, matches, matchIndex, saved.discovered);
      if (matches.length) controls = prepButton('fuse', '융합', 'link', 'class="raid-primary"');
    } else if (panel === 'growth') {
      content = growthPanel(board);
    } else if (panel === 'reward') {
      content = `<div class="raid-context-rewards" data-reveal="${!preserveScroll}">${board.reward.map((id, index) => gameCard(`reward-${id}`, id, { index })).join('')}</div>`;
      controls = raidButton('reward-later', '나중에');
    } else if (panel === 'pack') {
      const eligible = docked ? equippableSkills(board, slot, downCrew()) : [];
      const owned = skillIds.filter((id) => board.stock[id]);
      const scope = !docked ? owned : deck.includeUnavailable ? owned.filter((id) => id !== equipped && (slot === undefined
        ? board.formation.includes(skillFor(id).crew) : crewInRow(board, skillFor(id).crew, depthOf(slot, 3)))) : eligible;
      const query = deck.query.trim().toLocaleLowerCase();
      const visible = scope.filter((id) => {
        const skill = skillFor(id);
        return !docked || ((!deck.sp || deck.sp === String(skill.sp)) && (!deck.crew || skill.crew === deck.crew)
          && (!deck.favorite || saved.favorites.includes(id)) && (!query || skill.name.toLocaleLowerCase().includes(query)));
      })
        .sort((a, b) => Number(saved.favorites.includes(b)) - Number(saved.favorites.includes(a)));
      selected = drawerSkill && (drawerSkill === equipped || visible.includes(drawerSkill)) ? drawerSkill : equipped ?? visible[0];
      const actions = selected && docked ? skillDrawerActions(selected, slot, eligible.includes(selected)) : undefined;
      const caster = selected && skillFor(selected).crew;
      const usesSkill = caster && (slot === undefined ? board.formation.includes(caster) : crewInRow(board, caster, depthOf(slot, 3)))
        && !downCrew().includes(caster);
      if (actions && selected) {
        const favorite = saved.favorites.includes(selected);
        controls = `${actions.controls}${prepButton(`favorite-${selected}`, favorite ? '등록 해제' : '즐겨찾기', 'star', `aria-pressed="${favorite}"`)}`;
      }
      const filtered = query || deck.sp || deck.crew || deck.favorite;
      const emptyText = filtered && docked ? '검색 조건에 맞는 카드가 없습니다.' : !docked ? '보유 스킬이 없습니다.'
        : slot === undefined ? '지금 편성에 장착할 수 있는 스킬이 없습니다.' : '이 칸에 장착할 수 있는 스킬이 없습니다.';
      content = `<div class="raid-workbench">
        ${docked ? deckFilters(slot) : ''}
        ${visible.length ? `<div class="raid-deck" data-reveal="${!preserveScroll}" style="--deck-open:${dungeonFeel.deckOpenMs}ms" aria-label="스킬 카드 덱">${visible.map((id, index) => gameCard(`inspect-${id}`, id,
          { index, selected: id === selected, count: availableSkill(board, id), draggable: docked, unavailable: docked && !eligible.includes(id) })).join('')}</div>` : `<p class="raid-skill-empty">${emptyText}</p>`}
        ${selected ? `<aside class="raid-workbench-detail" aria-label="선택한 스킬">
          <div class="raid-workbench-preview">${skillIcon(selected)}<div>${skillDetail(selected)}</div></div>
          ${usesSkill && caster ? `<small class="raid-skill-caster">${pixelIcon('crew')} ${sailorFor(caster).name}</small>` : ''}${actions?.info ?? ''}</aside>` : ''}
      </div>`;
    } else if (panel === 'audio') {
      const volume = audio.volume();
      const enabled = audio.sound();
      content = `<div class="raid-audio">
        <label for="dungeon-volume">BGM 음량 <output id="dungeon-volume-value" for="dungeon-volume">${volume}%</output></label>
        <input type="range" id="dungeon-volume" min="0" max="100" value="${volume}">
        ${([['ui', 'UI 효과음'], ['combat', '전투 효과음'], ['ambient', '환경음'], ['effects', '이펙트 강도']] as const).map(([id, label]) =>
          `<label for="dungeon-feel-${id}">${label} <output id="dungeon-feel-${id}-value">${feel[id]}%</output></label>
          <input id="dungeon-feel-${id}" data-feel="${id}" type="range" min="0" max="100" value="${feel[id]}">`).join('')}
        <label><input type="checkbox" data-feel="shake" ${feel.shake ? 'checked' : ''}> 화면 흔들림</label>
        ${raidButton('toggle-sound', enabled ? '소리 끄기' : '소리 켜기', `aria-pressed="${enabled}"`)}
        ${raidButton('leave', run && !finished(run) ? '퇴각' : '갑판으로')}
      </div>`;
    } else if (panel === 'map') {
      content = overviewMarkup(board, run, downCrew(), true);
    } else if (panel === 'shop') {
      const candidates = starterSkills.filter((id) => board.formation.includes(skillFor(id).crew));
      const shopOpen = run?.phase === 'won-room';
      content = `<div class="raid-panel-feature">${pixelIcon('bag')}<div><h3>${shopOpen ? '보급 상점' : '선창 보관함'}</h3><small>보유 스킬 ${Object.values(board.stock).reduce((sum, count) => sum + count, 0)}장 · 금화 ${run?.gold ?? 0}</small></div></div>
        ${shopOpen ? `<div class="raid-context-rewards">${candidates.map((id, index) => gameCard(`buy-${id}`, id,
          { index, note: `금화 ${raidConfig.shopPrice}`, disabled: (run?.gold ?? 0) < raidConfig.shopPrice })).join('')}</div>` :
        `<div class="raid-context-stock">${skillIds.filter((id) => board.stock[id]).map((id) => `<span data-job="${skillFor(id).crew}" title="${skillFor(id).name}">${skillIcon(id)} ×${board.stock[id]}</span>`).join('')}</div>`}`;
    } else {
      const visible = panel === 'book' ? saved.discovered : saved.favorites.filter((id) => saved.discovered.includes(id) || board.stock[id]);
      content = visible.length ? `<div class="raid-catalog">${visible.map((id) => {
        const fusion = fusionIds.find((entry) => entry === id);
        const knownRecipe = fusion && saved.discovered.includes(fusion);
        const recipe = knownRecipe ? '<small>' + ingredientsFor(fusion).map((entry) => skillFor(entry).name).join(' + ') + ' · 같은 행 인접</small>' : '';
        const playable = docked && equippableSkills(board, slot, downCrew()).includes(id);
        const options = `<div class="raid-context-actions">${prepButton(`favorite-${id}`, '즐겨찾기', 'star', `aria-pressed="${saved.favorites.includes(id)}"`)}
          ${knownRecipe && docked ? raidButton(`auto-${id}`, '자동 융합') : ''}
          ${playable ? raidButton(slot === undefined ? `skill-${id}` : `equip-${id}`, '빠른 배치') : ''}</div>`;
        return `<article data-job="${skillFor(id).crew}">${skillIcon(id)}<div>${skillDetail(id)}<small>보유 ${board.stock[id] ?? 0}장${playable ? ' · 장착 가능' : ''}</small>${recipe}${options}</div></article>`;
      }).join('')}</div>` : `<p class="raid-panel-note">${panel === 'book' ? '발견한 스킬이 없습니다.' : '즐겨찾기에 등록한 스킬이 없습니다.'}</p>`;
    }
    host.dataset.panel = panel;
    host.dataset.docked = String(docked);
    const equippedLabel = equipped ? `${skillIcon(equipped)} ${skillFor(equipped).name} 장착 중` : '빈 스킬 칸';
    const slotSummary = slot === undefined ? '' : `<div class="raid-slot-summary">
      <strong>${depthOf(slot, 3) + 1}행 · ${slot % 3 + 1}번 칸</strong>
      ${equipped && panel === 'pack'
        ? raidButton(`inspect-${equipped}`, equippedLabel, `class="raid-equipped-skill" aria-pressed="${selected === equipped}"`)
        : `<span>${equippedLabel}</span>`}
      <small>행 SP ${rowSP(board, depthOf(slot, 3))}/${board.rowLimits[depthOf(slot, 3)]}</small></div>`;
    const title = slot === undefined ? (panel === 'pack' ? '스킬 편성' : labels[panel]) : '스킬 편성';
    host.innerHTML = `<div class="raid-drawer-inner"><header><h2 id="dungeon-drawer-title">${title}</h2>
      <div class="raid-actions">${tabs}${panel === 'overview' ? '' : raidButton(panel === 'reward' ? 'reward-later' : 'close', docked ? '×' : '닫기', 'class="raid-context-close" aria-label="닫기"')}</div></header>
      ${slotSummary}<p id="dungeon-drawer-notice" class="raid-drawer-notice" role="status"></p><div class="raid-drawer-body">${content}</div>${controls ? `<footer class="raid-dock-controls">${controls}</footer>` : ''}</div>`;
    host.querySelector('.raid-drawer-body')!.scrollTop = previousScroll;
    const list = host.querySelector('.raid-deck');
    if (list) list.scrollLeft = previousDeck;
  }

  function skillDrawerActions(id: RaidSkill, slot: number | undefined, allowed: boolean) {
    const issue = allowed ? '' : availableSkill(board, id) <= 0 ? '남은 카드가 없습니다.' :
      (slot === undefined ? '' : slotIssue(board, id, slot)) || '사용할 수 있는 행이 없습니다.';
    if (slot === undefined) return { info: issue ? `<small class="raid-slot-warning">${issue}</small>` : '', controls: raidButton(`skill-${id}`, '보드에 배치', `class="raid-primary" ${allowed ? '' : 'disabled'}`) };
    const row = depthOf(slot, 3);
    if (board.skills[slot] === id) {
      const { crew } = skillFor(id);
      const active = crewInRow(board, crew, row) && !downCrew().includes(crew);
      return {
        info: active ? '' : '<small class="raid-slot-warning">같은 행에 사용할 선원을 배치하거나 스킬을 해제하세요.</small>',
        controls: `<div class="raid-slot-controls">
          ${raidButton('move-equipped', '다른 칸으로 이동')}${raidButton('remove-skill', '장착 해제')}
        </div>`,
      };
    }
    const nextSP = previewSkillSP(board, id, slot)[row];
    const label = board.skills[slot] ? '이 스킬로 교체' : '이 칸에 장착';
    return {
      info: `<small class="raid-slot-budget">행 SP ${rowSP(board, row)} → ${nextSP}/${board.rowLimits[row]}</small>${issue ? `<small class="raid-slot-warning">${issue}</small>` : ''}`,
      controls: raidButton(`equip-${id}`, label, `class="raid-primary" ${allowed ? '' : 'disabled'}`),
    };
  }

  function openDrawer(next: Drawer, trigger: HTMLElement, slot?: number, crewTarget?: number) {
    const dialog = get('drawer') as HTMLDialogElement;
    const fromTab = slot === undefined && skillDrawer(next) && skillDrawer(drawer) && dialog.contains(trigger);
    if (!fromTab) {
      drawerTrigger = trigger;
      drawerSlot = slot;
      drawerSkill = undefined;
      crewSlot = crewTarget;
      detailCrew = crewTarget === undefined ? undefined : board.formation[crewTarget] ?? undefined;
      pick = undefined;
      fusionIndex = 0;
      if (next === 'pack') Object.assign(deck, { query: '', sp: '', crew: '', favorite: false, includeUnavailable: false, open: false });
    }
    if (panelName() === 'reward') rewardDeferred = true;
    drawer = next;
    syncDrawer(!fromTab);
    if (editable()) {
      paintFloor();
      paintToolbar();
    }
    dialog.querySelector<HTMLButtonElement>(`[data-raid="${fromTab ? next : 'close'}"]`)?.focus({ preventScroll: true });
    cue(next === 'pack' ? 'deck' : 'tap');
  }

  function closeDrawer() {
    const triggerAction = drawerTrigger?.dataset.raid;
    drawer = undefined;
    drawerSlot = undefined;
    crewSlot = undefined;
    detailCrew = undefined;
    pick = undefined;
    drawerTrigger = undefined;
    syncDrawer(true);
    if (editable() && !get('floor').hidden) { paintFloor(); paintToolbar(); }
    if (triggerAction) root.querySelector<HTMLButtonElement>(`[data-raid="${triggerAction}"]`)?.focus({ preventScroll: true });
  }

  function stop() {
    cancelAnimationFrame(frame);
    previousFrame = 0;
    accumulator = 0;
    frame = 0;
  }

  function schedule() {
    if (!frame && !paused && !root.hidden && !document.hidden && run?.phase === 'fighting') frame = requestAnimationFrame(step);
  }

  function step(now: number) {
    frame = 0;
    if (!run || paused || root.hidden || document.hidden || run.phase !== 'fighting') {
      stop();
      return;
    }
    accumulator += previousFrame ? Math.min(.2, (now - previousFrame) / 1000) * speed : 0;
    previousFrame = now;
    const events: CombatEvent[] = [];
    let found = '';
    let phase: DungeonRun['phase'] = run.phase;
    while (accumulator >= dungeonStepSeconds && phase === 'fighting') {
      accumulator -= dungeonStepSeconds;
      phase = dungeonTick(run);
      events.push(...run.events);
      found = run.events.find(({ kind }) => kind === 'discovery')?.label ?? found;
    }
    if (found || phase === 'cleared') {
      saved = saveRaidProgress(board.revealed, phase === 'cleared');
      if (found) notify(`스킬 발견 · ${found}`, 'discovery');
    }
    if (phase === 'cleared') cue('reveal');
    else if (phase === 'defeat') cue('loss');
    else if (phase !== 'fighting') cue('wave');
    else if (found) cue('treasure');
    if (phase !== 'fighting') {
      if (phase === 'between-waves') notify('웨이브 격퇴 · 정비', 'wave');
      paint();
      combatFeel.play(run, events);
      stop();
      return;
    }
    paintScene();
    if (events.length) combatFeel.play(run, events);
    paintHeader();
    updatePartyHud(get('toolbar'), run);
    updateMusic();
    schedule();
  }

  function pause() {
    if (run?.phase !== 'fighting') return;
    paused = !paused;
    if (paused) stop();
    paintHeader();
    paintScene();
    updateMusic();
    schedule();
  }

  function leaveDungeon() {
    if (drawer) closeDrawer();
    if (run && !finished(run)) {
      endDungeon(run);
      stop();
      paint();
    } else root.querySelector<HTMLButtonElement>('[data-page="home"]')?.click();
  }

  function place(selection: Pick, action: string, origin?: ReturnType<typeof boxCenter>, returnTo?: ReturnType<typeof boxCenter>) {
    if (!editable()) return;
    const target = () => root.querySelector<HTMLButtonElement>(`[data-raid="${action}"]`);
    if ('crew' in selection && action.startsWith('crew-slot-')) {
      const cell = Number(action.slice(10));
      const placed = run ? moveRaidFighter(run, selection.crew, cell) : putCrew(board, selection.crew, cell);
      if (!placed) return;
      cue('equip');
      detailCrew = selection.crew;
      crewSlot = cell;
      const row = activeDepth(selection, board);
      const inactive = board.skills.slice(row * 3, row * 3 + 3).some((id) => id &&
        !board.formation.slice(row * 2, row * 2 + 2).includes(skillFor(id).crew));
      notify(inactive ? '같은 행에 사용자가 없는 스킬은 발동하지 않습니다.' : '');
    } else if ('skill' in selection && action.startsWith('skill-slot-')) {
      const slot = Number(action.slice(11));
      const row = depthOf(slot, 3);
      const previous = rowSP(board, row);
      const owner = skillFor(selection.skill).crew;
      const source = origin ?? boxCenter(get('drawer').querySelector(`[data-raid="inspect-${selection.skill}"]`));
      const issue = !crewInRow(board, owner, row) || downCrew().includes(owner)
        ? '이 행에 사용할 선원이 없습니다.' : putSkill(board, selection.skill, slot, selection.slot);
      if (issue) {
        cards.flash(target(), 'reject');
        cards.flight(selection.skill, origin, returnTo, 'return', dungeonFeel.returnMs);
        cue('fail');
        if (drawerSlot === slot) get('drawer-notice').textContent = issue;
        else notify(issue);
        return;
      }
      drawer = 'pack';
      drawerSlot = slot;
      drawerSkill = selection.skill;
      notify();
      pick = undefined;
      paint();
      cards.flight(selection.skill, source, boxCenter(target()), 'equip');
      cards.flash(target(), 'equip');
      cards.flash(get('units').querySelector(`.dungeon-unit[data-crew="${owner}"] canvas`), 'equip');
      cue(rowSP(board, row) > previous && rowSP(board, row) === board.rowLimits[row] ? 'limit' : 'equip');
      target()?.focus({ preventScroll: true });
      return;
    } else return;
    pick = undefined;
    paint();
    target()?.focus({ preventScroll: true });
  }

  function reset() {
    cancelDrag();
    stop();
    cards.skip();
    combatFeel.reset();
    window.clearTimeout(noticeTimer);
    run = undefined;
    board = createRaidBoard();
    launchPreview = undefined;
    rewardDeferred = false;
    paused = false;
    speed = 1;
    drawer = undefined;
    drawerTrigger = undefined;
    drawerSlot = undefined;
    crewSlot = undefined;
    fusionIndex = 0;
    routeRoom = -1;
    backdropRoom = -2;
    pick = undefined;
    dragged = undefined;
    detailCrew = undefined;
    drawerSkill = undefined;
    shell();
    paint();
  }

  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-raid]');
    if (!button || button.disabled) return;
    const action = button.dataset.raid!;
    const crew = crewIds.find((id) => action === `crew-${id}`);
    const skill = skillIds.find((id) => action === `skill-${id}`);
    const equip = drawerSlot === undefined ? undefined : skillIds.find((id) => action === `equip-${id}`);
    if (crew && editable()) {
      if (drawer === 'crew' && crewSlot !== undefined && !board.formation[crewSlot]) {
        place({ crew }, `crew-slot-${crewSlot}`);
        return;
      }
      pick = { crew };
      detailCrew = crew;
      paint();
    } else if (skill && editable()) {
      pick = { skill };
      paint();
    } else if (equip && drawerSlot !== undefined && editable()) {
      place({ skill: equip }, `skill-slot-${drawerSlot}`);
    } else if (action.startsWith('inspect-slot-') && editable()) {
      openDrawer('pack', button, Number(action.slice(13)));
    } else if ((action.startsWith('crew-slot-') || action.startsWith('skill-slot-')) && editable()) {
      const type = action.startsWith('crew-slot-') ? 'crew' : 'skill';
      if (pick && (type === 'crew' ? 'crew' in pick : 'skill' in pick)) {
        place(pick, action);
        return;
      }
      if (type === 'skill') {
        openDrawer('pack', button, Number(action.slice(11)));
        return;
      }
      openDrawer('crew', button, undefined, Number(action.slice(10)));
      if (detailCrew) {
        pick = { crew: detailCrew };
        paintFloor();
      }
    } else if (action === 'remove-crew' && !run && detailCrew) {
      const from = board.formation.indexOf(detailCrew);
      if (from < 0) return;
      board.formation[from] = null;
      crewSlot = from;
      detailCrew = undefined;
      pick = undefined;
      paint();
    } else if (action === 'move-equipped' && editable() && drawerSlot !== undefined) {
      const slot = drawerSlot;
      const id = board.skills[slot];
      if (!id) return;
      pick = { skill: id, slot };
      paint();
    } else if (action === 'remove-skill' && editable()) {
      const slot = drawerSlot ?? (pick && 'skill' in pick ? pick.slot : undefined);
      if (slot === undefined) return;
      const removed = board.skills[slot];
      const origin = boxCenter(root.querySelector(`[data-raid="skill-slot-${slot}"]`));
      board.skills[slot] = null;
      drawerSkill = undefined;
      pick = undefined;
      paint();
      if (removed) {
        cards.flight(removed, origin, boxCenter(get('drawer').querySelector('.raid-deck') ?? get('drawer')), 'return', dungeonFeel.returnMs);
        cue('undo');
      }
    } else if (action === 'auto-place' && editable()) {
      const placed = autoPlaceSkills(board, downCrew());
      if (!placed.length) {
        const message = boardIssue(board) || '빈 칸에 배치할 수 있는 스킬이 없습니다.';
        if (drawer) get('drawer-notice').textContent = message;
        else notify(message);
        return;
      }
      pick = undefined;
      notify(`스킬 ${placed.length}개 자동 배치`);
      cue('equip');
      paint();
    } else if (action === 'pack' || action === 'book' || action === 'favorites' || action === 'map' || action === 'shop' || action === 'audio'
      || editable() && (action === 'crew' || action === 'fusion' || action === 'growth')) {
      openDrawer(action, button);
    } else if (action === 'close') {
      closeDrawer();
      cue('undo');
    } else if (action === 'reward-later') {
      deferReward();
    } else if (action === 'reward-open' && board.reward.length) {
      if (drawer) closeDrawer();
      rewardDeferred = false;
      paint();
    } else if (action === 'toggle-sound') {
      audio.setSound(!audio.sound());
      sound.environment(audio.sound());
      renderDrawer();
      get('drawer').querySelector<HTMLElement>('[data-raid="toggle-sound"]')?.focus();
    } else if (action.startsWith('inspect-')) {
      drawerSkill = skillIds.find((id) => action === `inspect-${id}`);
      const canPlace = drawerSkill && editable() && equippableSkills(board, drawerSlot, downCrew()).includes(drawerSkill);
      pick = canPlace && drawerSkill ? { skill: drawerSkill } : undefined;
      renderDrawer();
      if (editable()) paintFloor();
      get('drawer').querySelector<HTMLElement>(`[data-raid="${action}"]`)?.focus();
      cue('tap');
    } else if (action === 'pause') {
      pause();
    } else if (action === 'speed') {
      speed = speed === 1 ? 2 : 1;
      paintHeader();
    } else if (action === 'restart') {
      reset();
    } else if (action === 'leave') {
      leaveDungeon();
    } else if (action === 'embark' || action === 'enter' || action === 'next-wave' || action === 'skip') {
      const issue = boardIssue(board);
      if (issue) { notify(issue); return; }
      if (drawer) closeDrawer();
      if (action === 'embark' && !run) run = createRaidRun(board);
      else if (run && action === 'next-wave') nextWave(run);
      else if (run) enterRoom(run, action !== 'skip');
      paused = false;
      pick = undefined;
      dragged = undefined;
      notify();
      cue(action === 'embark' ? 'ready' : 'wave');
      paint();
      schedule();
    } else if (action === 'next-room' && run) {
      if (drawer) closeDrawer();
      advanceRoom(run);
      rewardDeferred = false;
      cue('ready');
      paint();
    } else if (action.startsWith('grow-row-') && editable() && board.xp >= (board.growth + 1) * raidConfig.xpPerGrowth) {
      const row = Number(action.slice(9));
      board.rowLimits[row]++;
      board.growth++;
      cue('reveal');
      paint();
    } else if (action.startsWith('fusion-match-') && editable()) {
      fusionIndex = Number(action.slice(13));
      paint();
    } else if (action === 'fuse' && editable()) {
      const matches = fusionMatches(board);
      const match = matches[Math.min(fusionIndex, matches.length - 1)];
      const known = match && saved.discovered.includes(match.id);
      const materials = match?.cells.map((slot) => ({ id: board.skills[slot]!, point: boxCenter(root.querySelector(`[data-raid="skill-slot-${slot}"]`)) }));
      if (match && fuse(board, match)) {
        saved = saveRaidProgress(board.revealed);
        pick = undefined;
        drawer = 'pack';
        drawerSlot = match.cells[0];
        drawerSkill = match.id;
        notify(`융합 성공 · ${skillFor(match.id).name}`, 'fusion');
        paint();
        const slot = root.querySelector(`[data-raid="skill-slot-${match.cells[0]}"]`);
        const duration = known ? dungeonFeel.fusionMs : dungeonFeel.discoveryMs;
        materials?.forEach(({ id, point }, index) => cards.flight(id, point, boxCenter(slot), 'fusion', duration * .66, index * 45));
        cards.flash(slot, 'fusion', duration);
        cue(known ? 'fuse' : 'reveal');
      }
    } else {
      const result = skillIds.find((id) => action === `reward-${id}`);
      const purchase = starterSkills.find((id) => action === `buy-${id}`);
      const favorite = skillIds.find((id) => action === `favorite-${id}`);
      const auto = fusionIds.find((id) => action === `auto-${id}`);
      if (result && claimRaidReward(board, result)) {
        const origin = boxCenter(button);
        drawer = undefined;
        drawerSlot = undefined;
        crewSlot = undefined;
        pick = undefined;
        rewardDeferred = false;
        notify(`${skillFor(result).name} 획득`, 'reward');
        paint();
        cards.flight(result, origin, boxCenter(root.querySelector('.raid-tabs [data-raid="pack"]') ?? get('title')), 'reward', dungeonFeel.returnMs);
        cue('treasure');
        root.querySelector<HTMLButtonElement>('[data-raid="next-room"], [data-raid="restart"]')?.focus();
      } else if (purchase && run?.phase === 'won-room' && run.gold >= raidConfig.shopPrice) {
        run.gold -= raidConfig.shopPrice;
        board.stock[purchase] = (board.stock[purchase] ?? 0) + 1;
        paint();
        renderDrawer();
        get('drawer-notice').textContent = `${skillFor(purchase).name} 구입`;
        cue('treasure');
      } else if (favorite && (board.stock[favorite] || saved.discovered.includes(favorite))) {
        saved = saveRaidProgress(board.revealed, false, favorite);
        cue('tap');
        renderDrawer();
        get('drawer').querySelector<HTMLButtonElement>(`[data-raid="${action}"]`)?.focus();
      } else if (auto && editable() && saved.discovered.includes(auto)) {
        if (autoFuse(board, auto)) {
          drawer = 'pack';
          drawerSlot = board.skills.indexOf(auto);
          drawerSkill = auto;
          notify(`융합 성공 · ${skillFor(auto).name}`, 'fusion');
          cue('fuse');
          paint();
        } else get('drawer-notice').textContent = '같은 행의 인접 칸, 재료와 SP를 확인하세요.';
      }
    }
  });

  root.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const filter = target.dataset.deck;
    if (filter) {
      if (filter === 'query' || filter === 'sp' || filter === 'crew') deck[filter] = target.value;
      if ((filter === 'favorite' || filter === 'includeUnavailable') && target instanceof HTMLInputElement) deck[filter] = target.checked;
      const cursor = target instanceof HTMLInputElement && filter === 'query' ? target.selectionStart : null;
      pick = undefined;
      renderDrawer();
      if (editable()) paintFloor();
      const next = get('drawer').querySelector<HTMLInputElement | HTMLSelectElement>(`[data-deck="${filter}"]`);
      next?.focus({ preventScroll: true });
      if (cursor !== null && next instanceof HTMLInputElement) next.setSelectionRange(cursor, cursor);
      return;
    }
    if (!(target instanceof HTMLInputElement)) return;
    const channel = target.dataset.feel;
    if (channel) {
      if (channel === 'shake') feel.shake = target.checked;
      else if (channel === 'ui' || channel === 'combat' || channel === 'ambient' || channel === 'effects') {
        feel[channel] = target.valueAsNumber;
        get(`feel-${channel}-value`).textContent = `${target.value}%`;
      }
      sound.update(feel);
      sound.environment(audio.sound());
      saveDungeonFeel(feel);
      return;
    }
    if (target.id !== 'dungeon-volume') return;
    audio.previewVolume(target.valueAsNumber);
    get('volume-value').textContent = `${target.value}%`;
  });
  root.addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.id === 'dungeon-volume') audio.saveVolume();
  });
  root.addEventListener('toggle', (event) => {
    if (event.target instanceof HTMLDetailsElement && event.target.matches('.raid-deck-filter')) deck.open = event.target.open;
  }, true);

  function showPlacementHint(target: Element | null) {
    const hint = get('placement-preview');
    if (hint) hint.textContent = target?.closest<HTMLElement>('.raid-slot')?.dataset.preview ?? '';
  }
  for (const type of ['pointerover', 'focusin'] as const) {
    root.addEventListener(type, (event) => showPlacementHint(event.target as Element));
  }
  root.addEventListener('pointerover', (event) => {
    const card = (event.target as Element).closest('.raid-deck .raid-game-card');
    if (event.pointerType === 'mouse' && card && !(event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) cue('tap');
  });

  function cancelDrag() {
    const active = dragged;
    if (!active) return;
    dragged = undefined;
    active.target?.removeAttribute('data-drop');
    get('drag').hidden = true;
    if (root.hasPointerCapture(active.pointerId)) root.releasePointerCapture(active.pointerId);
    if (active.active && editable() && !root.hidden) paintFloor();
  }

  function dropTarget(event: PointerEvent, selection: Pick) {
    const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.raid-slot');
    return slot?.dataset.raid?.startsWith('crew' in selection ? 'crew-slot-' : 'skill-slot-') ? slot : undefined;
  }

  root.addEventListener('pointerdown', (event) => {
    const source = (event.target as Element).closest<HTMLButtonElement>('button[data-drag-crew], button[data-drag-skill]');
    if (!editable() || (drawer && !dockedDrawer()) || !source || source.disabled || !event.isPrimary || event.button !== 0) return;
    const crew = crewIds.find((id) => id === source.dataset.dragCrew);
    const skill = skillIds.find((id) => id === source.dataset.dragSkill);
    const slot = source.dataset.from === undefined ? undefined : Number(source.dataset.from);
    const selection = crew ? { crew } : skill ? { skill, slot } : undefined;
    if (selection) dragged = {
      selection, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      fromDeck: Boolean(source.closest('.raid-deck')), origin: boxCenter(source), active: false,
    };
  });
  root.addEventListener('pointermove', (event) => {
    const drag = dragged;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const ghost = get('drag');
    if (!drag.active) {
      const dx = Math.abs(event.clientX - drag.startX);
      const dy = Math.abs(event.clientY - drag.startY);
      if (Math.hypot(dx, dy) < 7 || (event.pointerType === 'touch' && drag.fromDeck && dx > dy)) return;
      const { selection } = drag;
      ghost.innerHTML = 'crew' in selection ? heroPortrait(selection.crew, true)
        : `<span class="raid-game-card" data-job="${skillFor(selection.skill).crew}">${cardFace(selection.skill)}</span>`;
      ghost.dataset.card = String('skill' in selection);
      ghost.hidden = false;
      drag.active = true;
      root.setPointerCapture(event.pointerId);
      paintFloor(selection);
      cue('grab');
    }
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
    ghost.style.rotate = `${Math.min(7, Math.max(-7, (event.movementX || 0) * .75))}deg`;
    const slot = dropTarget(event, drag.selection);
    if (slot !== drag.target) {
      drag.target?.removeAttribute('data-drop');
      drag.target = slot;
      slot?.setAttribute('data-drop', 'true');
      showPlacementHint(slot ?? null);
    }
  });
  root.addEventListener('pointerup', (event) => {
    const gesture = dragged;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const action = gesture.active ? dropTarget(event, gesture.selection)?.dataset.raid : undefined;
    const lastPoint = gesture.active ? { x: event.clientX, y: event.clientY } : undefined;
    cancelDrag();
    if (action) place(gesture.selection, action, lastPoint, gesture.origin);
    else if (lastPoint && 'skill' in gesture.selection) {
      cards.flight(gesture.selection.skill, lastPoint, gesture.origin, 'return', dungeonFeel.returnMs);
      cue('undo');
    }
  });
  root.addEventListener('pointercancel', cancelDrag);
  root.addEventListener('lostpointercapture', (event) => {
    if (event.target === root) cancelDrag();
  });

  document.addEventListener('visibilitychange', () => {
    if (!root.hidden && document.hidden) {
      cancelDrag();
      if (run?.phase === 'fighting' && !paused) pause();
    }
  });

  return {
    music,
    show() {
      saved = readRaidProgress();
      reset();
      sound.environment(audio.sound());
      void loadDungeonArt().then(() => {
        if (root.hidden) return;
        if (run?.phase === 'fighting') paintScene();
        else if (editable() && (panelName() === 'overview' || panelName() === 'map')) syncDrawer();
      });
    },
    hide() {
      stop();
      window.clearTimeout(noticeTimer);
      cancelDrag();
      resize.disconnect();
      field.clear();
      animator.clear();
      cards.skip();
      combatFeel.reset();
      sound.environment(false);
      (get('drawer') as HTMLDialogElement).close();
      (get('reward') as HTMLDialogElement).close();
      run = undefined;
      drawer = undefined;
      drawerTrigger = undefined;
      drawerSlot = undefined;
      dragged = undefined;
      pick = undefined;
    },
    handleKey(event: KeyboardEvent) {
      const reward = get('reward') as HTMLDialogElement;
      if (event.key === 'Tab' && ((drawer && !dockedDrawer()) || reward.open)) {
        const dialog = reward.open ? reward : get('drawer');
        const controls = menuControls(dialog);
        if (controls.length && document.activeElement === controls[event.shiftKey ? 0 : controls.length - 1]) {
          event.preventDefault();
          controls[event.shiftKey ? controls.length - 1 : 0].focus();
          return true;
        }
      }
      if (event.key !== 'Escape' || event.repeat) return false;
      if (cards.skip()) { event.preventDefault(); return true; }
      if (reward.open || panelName() === 'reward') deferReward();
      else if (drawer) closeDrawer();
      else if (run?.phase === 'fighting') pause();
      else if (pick) {
        pick = undefined;
        paint();
      } else {
        leaveDungeon();
      }
      event.preventDefault();
      return true;
    },
  };
}
