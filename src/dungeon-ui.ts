import { battleLayers, loadDungeonArt, sailorFor } from './dungeon-arena';
import { actionButton, boardMarkup, bookMarkup, cardIcon, escapeMarkup, missingPreset, presetsMarkup, quickMarkup } from './dungeon-board-ui';
import { portraitTouch } from './landscape-gate';
import { heroPortrait } from './dungeon-hero-art';
import { createHeroAnimator } from './dungeon-hero-motion';
import { dungeonSceneFor } from './dungeon-scenes';
import { createWaveView } from './dungeon-wave-view';
import { formationSlots, placeCrew, slotsPerRow } from './game/dungeon/formation';
import { ticksFor } from './game/dungeon/combat-state';
import { cardIds, cards, emptyBoard, neededElements, placeRecipe, recipeFor, recipeIds, resolveBoard, type Board, type CardId, type RecipeId, type Stock } from './game/dungeon/cards';
import { crewIds, crewStats, dungeonName, rooms, type CrewId, type Formation } from './game/dungeon/chapter';
import { favoriteLimit, presetLimit, readDungeonProgress, updateDungeonProgress } from './game/dungeon/progress';
import { advanceRoom, availableCards, changeBoard, createDungeonRun, dungeonTick, endDungeon, enterRoom, mayEditBoard, mayReorganize, moveFighter, nextWave, rowAt, secondsFor, statusLabels, dungeonStepSeconds, type DungeonRun, type Fighter } from './game/dungeon/run';
import { enableSound, playCue, playEnemyHits } from './game/sound';
import { menuControls } from './menu-input';
import './dungeon.css';

const speedOptions = [1, 2] as const;
const hudIcons = {
  book: '<path d="M12 6c-3-2-6-3-9-2v14c3-1 6 0 9 2 3-2 6-3 9-2V4c-3-1-6 0-9 2v14M6 8l3 1m-3 3 3 1m6-4 3-1m-3 5 3-1"/>',
  inventory: '<path d="M3 10h18v10H3zM3 10V8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v2m-13 0V5m8 5V5m-6 5v4h4v-4"/>',
  favorites: '<path d="m12 3 2.8 5.6 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9L6.4 20l1.1-6.1L3 9.5l6.2-.9L12 3z"/>',
  formation: '<rect x="4" y="4" width="5" height="5" rx=".6"/><rect x="15" y="4" width="5" height="5" rx=".6"/><rect x="4" y="15" width="5" height="5" rx=".6"/><rect x="15" y="15" width="5" height="5" rx=".6"/>',
};

function hudTool(action: keyof typeof hudIcons, label: string) {
  const icon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${hudIcons[action]}</svg>`;
  return actionButton(action, icon, `class="dungeon-tool dungeon-icon-tool" aria-label="${label}" title="${label}" aria-haspopup="dialog"`);
}

type Panel = 'book' | 'presets' | 'map' | 'settings' | 'formation' | 'favorites';
type DragSource = { card: CardId } | { slot: number };
type Proposal = { fighter: Fighter; board: Board; lost: RecipeId[]; gained: RecipeId[] };

function finished(run: DungeonRun) {
  return run.phase === 'cleared' || run.phase === 'defeat' || run.phase === 'retreated';
}

export function mountDungeon(root: HTMLElement, soundEnabled: () => boolean) {
  const heroAnimator = createHeroAnimator();
  const field = createWaveView();
  let progress = readDungeonProgress();
  let formation: Formation = [...progress.formation];
  let selected: CrewId = 'captain';
  let selectedCell = 0;
  let selectedCard: CardId | undefined;
  let selectedMove: number | undefined;
  let run: DungeonRun | undefined;
  let panel: Panel | undefined;
  let proposal: Proposal | undefined;
  let drag: DragSource | undefined;
  let paused = false;
  let speed = 1;
  let effects = true;
  let frame = 0;
  let previousFrame = 0;
  let accumulator = 0;
  let overlay = false;
  let overlayTrigger = '';
  let partyKey = '';
  let panelKey = '';
  let dropCursor = 0;
  let unseenLoot = false;
  let unseenDiscovery = false;
  const comboCrew = new Set<CrewId>();
  let announcementUntil = 0;
  let lootUntil = 0;
  let notice = '';
  let backdropRoom = -1;
  let editorKey = '';
  let roomActionsKey = '';
  const arenaResize = new ResizeObserver(() => {
    if (run && !root.hidden) field.paintEffects(get('spells') as HTMLCanvasElement, run, effects);
  });

  const currentFighter = () => run?.party.find(({ crew }) => crew === selected);
  const get = (id: string) => root.querySelector<HTMLElement>(`#dungeon-${id}`)!;

  function focusAfter(markup: HTMLElement, render: () => void, focusId?: string) {
    const old = document.activeElement instanceof HTMLElement && markup.contains(document.activeElement) ? document.activeElement.id : '';
    const text = (document.activeElement instanceof HTMLInputElement && old === 'dungeon-preset-name') ? document.activeElement.value : undefined;
    render();
    if (text !== undefined) {
      const input = get('preset-name') as HTMLInputElement | null;
      if (input) input.value = text;
    }
    const id = focusId ?? old;
    const next = id ? markup.querySelector<HTMLElement>(`#${CSS.escape(id)}`) : null;
    if (next && !next.matches(':disabled')) next.focus({ preventScroll: !focusId });
    else if (old) get('editor')?.focus({ preventScroll: true });
  }

  function researchMarkup() {
    const preview = dungeonSceneFor().backdrop;
    const slots = formation.map((assigned, index) => `<label class="dungeon-position">
      <span>${rowAt(index) === 'front' ? '전열' : '후열'} ${index % slotsPerRow + 1}</span>
      ${assigned ? heroPortrait(assigned, false) : '<span class="dungeon-empty-position" aria-hidden="true">◌</span>'}
      <select id="dungeon-formation-${index}" data-formation="${index}" aria-label="${rowAt(index) === 'front' ? '전열' : '후열'} ${index % slotsPerRow + 1}">
        <option value="">빈 자리</option>
        ${crewIds.map((crew) => `<option value="${crew}" ${assigned === crew ? 'selected' : ''}>${sailorFor(crew).name}</option>`).join('')}
      </select></label>`).join('');
    return `<header class="dungeon-heading"><div><p>해적선 최하층</p><h1 id="dungeon-title" tabindex="-1">원소 연구실</h1></div>
      <div class="dungeon-nav"><button type="button" class="dungeon-tool" data-page="home" data-menu-back>‹ 갑판</button></div></header>
      <div class="dungeon-research">
        <section class="dungeon-entry" aria-label="던전 선택">
          <div class="dungeon-entry-art" aria-hidden="true"><img src="${preview.url}" width="${preview.width}" height="${preview.height}" alt="" /><span></span></div>
          <div><p class="dungeon-kicker">1탄 · ${rooms.length}개 방 ${progress.cleared ? '· 돌파 완료' : ''}</p>
            <h2>${dungeonName}</h2><p>왕실 해군 요새 아래에 숨은 원소를 찾으세요. 던전에서 얻은 카드는 탐험 중에만 사용합니다.</p></div>
        </section>
        <section class="dungeon-formation-panel" aria-labelledby="dungeon-formation-title">
          <h2 id="dungeon-formation-title">출항 진형</h2><p>선원 1–4명으로 진입합니다. 이미 배치된 선원을 선택하면 두 자리가 바뀝니다.</p>
          <div class="dungeon-formation-setup">${slots}</div>
          <div class="dungeon-nav" data-menu-entry>${actionButton('prepare', '던전 준비', `class="dungeon-primary" ${formation.some(Boolean) ? '' : 'disabled'}`)}
            ${progress.discovered.length ? actionButton('book', '스킬북', 'class="dungeon-tool"') : ''}</div>
        </section>
      </div>
      <div id="dungeon-panel" class="dungeon-panel" hidden></div>`;
  }

  function renderResearch() {
    arenaResize.disconnect();
    heroAnimator.clear();
    field.clear();
    root.dataset.mode = 'research';
    panelKey = '';
    focusAfter(root, () => { root.innerHTML = researchMarkup(); });
    renderPanel();
  }

  function mountPlay() {
    root.dataset.mode = 'play';
    root.innerHTML = `<div class="dungeon-battle-layout"><div id="dungeon-arena" class="dungeon-arena" role="region" aria-label="던전 전투 공간">
      <div id="dungeon-backdrop" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-environment" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-shadows" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-units" class="dungeon-layer" aria-hidden="true"><div id="dungeon-enemies" class="dungeon-enemy-actors"></div></div>
      <canvas id="dungeon-spells" class="dungeon-layer" aria-hidden="true"></canvas>
      <div id="dungeon-feedback" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-foreground" class="dungeon-layer" aria-hidden="true"></div>
    </div>
    <div id="dungeon-hud" class="dungeon-hud">
      <header class="dungeon-combat-header">
        <div class="dungeon-room-label"><p>${dungeonName}</p><h1 id="dungeon-title" tabindex="-1"></h1><p id="dungeon-progress"></p></div>
        <div class="dungeon-wave-progress"><span id="dungeon-wave-label"></span><progress id="dungeon-wave-meter" max="1" value="0" aria-label="웨이브 처치 진행도"></progress>
          <span id="dungeon-remaining"></span><p id="dungeon-discovery" role="status" aria-live="polite"></p></div>
        <div class="dungeon-top-controls">
          <span id="dungeon-gold" aria-label="탐험 금화"></span>
          ${actionButton('speed', '속도 ×1', 'class="dungeon-tool"')}
          ${actionButton('auto-toggle', 'Auto 켜짐', 'class="dungeon-tool" aria-pressed="true"')}
          ${actionButton('pause', '일시정지', 'class="dungeon-tool" aria-keyshortcuts="Escape"')}
          ${actionButton('map', '지도', 'class="dungeon-tool"')}
          ${actionButton('settings', '설정', 'class="dungeon-tool"')}
        </div>
      </header>
      <footer class="dungeon-battle-footer">
        <div id="dungeon-party" class="dungeon-party" role="group" aria-label="선원 선택"></div>
        <div class="dungeon-compose">
          ${actionButton('compose', '원소 조합', 'class="dungeon-primary" aria-haspopup="dialog"')}
          <div id="dungeon-skill-summary" aria-label="선택한 선원의 조합"></div>
        </div>
        <div class="dungeon-right-hud">
          <div id="dungeon-hud-tools" class="dungeon-nav">
            ${hudTool('book', '스킬북')}
            ${hudTool('inventory', '인벤토리')}
            ${hudTool('favorites', '즐겨찾기')}
            ${hudTool('formation', '진형')}
          </div>
          <div id="dungeon-room-actions" class="dungeon-room-actions"></div>
        </div>
      </footer>
      <p id="dungeon-loot-toast" class="dungeon-loot-toast" role="status" aria-live="polite"></p>
    </div>
    </div>
    <div id="dungeon-overlay" class="dungeon-overlay" role="dialog" aria-modal="true" aria-label="던전 관리" hidden>
      <div class="dungeon-overlay-card">
        <div id="dungeon-notice" class="dungeon-notice" role="status" aria-live="polite"></div>
        <div id="dungeon-workbench" hidden>
          <div class="dungeon-panel-heading"><h2>원소 연구판</h2>${actionButton('compose-close', '닫기', 'class="dungeon-tool"')}</div>
          <div id="dungeon-board-crew" class="dungeon-nav" role="group" aria-label="보드를 편집할 선원"></div>
          <div id="dungeon-editor" class="dungeon-editor" tabindex="-1"></div>
        </div>
        <div id="dungeon-panel" class="dungeon-panel" hidden></div>
      </div>
    </div>`;
    backdropRoom = -1;
    editorKey = '';
    roomActionsKey = '';
    partyKey = '';
    panelKey = '';
    dropCursor = 0;
    unseenLoot = false;
    unseenDiscovery = false;
    announcementUntil = 0;
    lootUntil = 0;
    comboCrew.clear();
    arenaResize.observe(get('arena'));
    renderPlay();
  }

  function renderPlay(focus?: string) {
    if (!run) return;
    const active = run;
    root.dataset.phase = active.phase;
    const room = rooms[active.room];
    const scene = dungeonSceneFor(room.scene);
    const arena = get('arena');
    if (backdropRoom !== active.room) {
      const picture = scene.backdrop;
      arena.style.setProperty('--shadow-width', String(scene.shadow.width));
      arena.style.setProperty('--shadow-height', String(scene.shadow.height));
      const image = get('backdrop').querySelector('img');
      if (image?.getAttribute('src') !== picture.url) {
        get('backdrop').innerHTML = `<img src="${picture.url}" width="${picture.width}" height="${picture.height}" alt="" />`;
      }
      backdropRoom = active.room;
      dropCursor = 0;
      get('loot-toast').textContent = '';
    }
    const holding = paused || (active.rules.pauseOnOverlay && isOverlayOpen());
    const count = active.spawn.queue.length;
    const defeated = active.spawn.cursor - active.enemies.length;
    const pending = count - defeated;
    const bossAhead = active.spawn.queue.findIndex(({ kind }) => kind === 'jailer');
    get('title').textContent = room.name;
    get('progress').textContent = `방 ${active.room + 1} / ${rooms.length}${holding ? ' · 일시정지' : ''}`;
    get('wave-label').textContent = active.waves.length ? `웨이브 ${active.wave + 1} / ${active.waves.length}` : '';
    const meter = get('wave-meter') as HTMLProgressElement;
    meter.hidden = !active.waves.length;
    meter.max = count || 1;
    meter.value = defeated;
    const boss = active.enemies.find(({ kind }) => kind === 'jailer');
    get('remaining').textContent = count ? `남은 적 ${pending}${boss ? ` · 간수장 ${boss.hp}/${boss.maxHp}`
      : bossAhead >= active.spawn.cursor ? ` · 보스 등장까지 ${bossAhead + 1 - active.spawn.cursor}` : ''}` : '';
    get('gold').textContent = `금화 ${active.gold}`;
    get('speed').textContent = `속도 ×${speed}`;
    get('auto-toggle').textContent = active.auto ? 'Auto 켜짐' : 'Auto 꺼짐';
    get('auto-toggle').setAttribute('aria-pressed', String(active.auto));
    get('pause').textContent = holding ? '계속' : '일시정지';
    (get('pause') as HTMLButtonElement).disabled = active.phase !== 'fighting';
    (get('formation') as HTMLButtonElement).disabled = !mayReorganize(active);
    (get('book') as HTMLButtonElement).disabled = !progress.discovered.length;
    for (const id of ['compose', 'inventory', 'favorites']) (get(id) as HTMLButtonElement).disabled = finished(active);
    arena.dataset.effects = String(effects);
    const { layers, heroes } = battleLayers(active, scene);
    for (const [layer, markup] of Object.entries(layers)) {
      if (get(layer).innerHTML !== markup) get(layer).innerHTML = markup;
    }
    field.update(get('enemies'), get('spells') as HTMLCanvasElement, active, scene, effects);
    heroAnimator.update(get('units'), active, heroes, 590 / speed, holding, effects);

    const latestDrop = active.drops.at(-1);
    if (dropCursor < active.drops.length && latestDrop) {
      const batch = active.drops.slice(dropCursor);
      const total = batch.length;
      get('loot-toast').innerHTML = `${cardIcon(latestDrop.card)} ${sailorFor(latestDrop.crew).name} · ${cards[latestDrop.card].name}${total > 1 ? ` 외 ${total - 1}장` : ''}`;
      dropCursor = active.drops.length;
      lootUntil = active.tick + ticksFor(2.6);
      unseenLoot = true;
      for (const fighter of active.party) {
        const recent = batch.filter(({ crew }) => crew === fighter.crew);
        if (!recent.length) continue;
        const previous = { ...fighter.stock };
        for (const { card } of recent) previous[card] = (previous[card] ?? 0) - 1;
        if (availableCombo(fighter, previous)) comboCrew.add(fighter.crew);
      }
    }
    if (active.tick >= lootUntil && active.phase === 'fighting') get('loot-toast').textContent = '';
    if (active.tick >= announcementUntil) get('discovery').textContent = '';
    get('inventory').dataset.highlight = String(unseenLoot);
    get('book').dataset.highlight = String(unseenDiscovery);
    get('compose').dataset.highlight = String(comboCrew.has(selected));
    get('notice').textContent = notice;
    const nextRoomActions = `${active.room}/${active.phase}/${active.wave}/${paused}`;
    if (roomActionsKey !== nextRoomActions) {
      roomActionsKey = nextRoomActions;
      focusAfter(get('room-actions'), () => { get('room-actions').innerHTML = roomActions(active); });
    }
    const nextParty = JSON.stringify([selected, [...comboCrew], active.party.map((fighter) => [fighter.slot, fighter.hp, fighter.skills.length, statusLabels(fighter)])]);
    if (partyKey !== nextParty) {
      partyKey = nextParty;
      focusAfter(get('party'), () => {
        get('party').innerHTML = active.party.map((fighter) => actionButton(`crew-${fighter.crew}`,
          `${heroPortrait(fighter.crew, true)}<span><strong>${sailorFor(fighter.crew).name}</strong>
            <progress max="${fighter.maxHp}" value="${fighter.hp}" aria-label="체력 ${fighter.hp} / ${fighter.maxHp}"></progress>
            <small>${fighter.hp ? statusLabels(fighter).join(' · ') || (rowAt(fighter.slot) === 'front' ? '전열' : '후열') : '쓰러짐'}</small></span>`,
          `class="dungeon-crew" data-highlight="${comboCrew.has(fighter.crew)}" aria-pressed="${selected === fighter.crew}"`)).join('');
      });
    }
    const fighter = currentFighter();
    const summary = fighter?.skills.map(({ id }) => progress.discovered.includes(id)
      ? `<span title="${recipeFor(id).name}">${cardIcon(recipeFor(id).element)}</span>`
      : '<span>미발견</span>').join('') ?? '';
    if (get('skill-summary').innerHTML !== summary) get('skill-summary').innerHTML = summary;
    syncOverlay(focus);
  }

  function availableCombo(fighter: Fighter, previous: Stock) {
    return recipeIds.some((id) => !fighter.skills.some((skill) => skill.id === id)
      && (!recipeFor(id).row || recipeFor(id).row === rowAt(fighter.slot))
      && neededElements(id, previous).length > 0 && neededElements(id, fighter.stock).length === 0);
  }

  function roomActions(active: DungeonRun) {
    const room = rooms[active.room];
    if (finished(active)) {
      const label = active.phase === 'cleared' ? '간수장 격파 · 던전 돌파' : active.phase === 'defeat' ? '파티 전멸' : '탐험 종료';
      return `<strong>${label}</strong><div class="dungeon-nav">${actionButton('research', '원소 연구실', 'class="dungeon-primary" data-menu-back')}
        <button type="button" class="dungeon-tool" data-page="home">갑판 귀환</button></div>`;
    }
    if (active.phase === 'prepare') {
      const label = { combat: '웨이브 시작', treasure: '상자 열기', rest: '휴식', event: '감방 조사' }[room.kind];
      return `<div class="dungeon-nav">${actionButton('enter', label, `class="dungeon-primary" title="${room.brief}"`)}
        ${room.kind === 'event' ? actionButton('pass', '지나가기', 'class="dungeon-tool"') : ''}${actionButton('retreat', '귀환', 'class="dungeon-tool"')}</div>`;
    }
    if (active.phase === 'between-waves' || active.phase === 'won-room') {
      const wave = active.phase === 'between-waves';
      return `<span>${wave ? '재정비 가능' : '방 확보'}</span><div class="dungeon-nav">
        ${actionButton(wave ? 'next-wave' : 'next', wave ? '준비 완료 · 다음 웨이브' : '다음 방', 'class="dungeon-primary"')}
        ${actionButton('retreat', '귀환', 'class="dungeon-tool"')}</div>`;
    }
    return paused ? actionButton('retreat', '퇴각', 'class="dungeon-tool"') : '';
  }

  function isOverlayOpen() { return overlay || Boolean(panel) || Boolean(proposal); }

  function syncOverlay(focus?: string) {
    const opened = isOverlayOpen();
    get('overlay').hidden = !opened;
    get('hud').inert = opened;
    get('workbench').hidden = !overlay || Boolean(panel) || Boolean(proposal);
    if (!opened || drag) return;
    const panelRoot = get('panel');
    panelRoot.hidden = !panel && !proposal;
    if (get('workbench').hidden) {
      if (editorKey) {
        get('editor').replaceChildren();
        get('board-crew').replaceChildren();
        editorKey = '';
      }
      renderPanel(focus);
    } else {
      if (panelRoot.childElementCount) {
        panelRoot.replaceChildren();
        panelKey = '';
      }
      const tabs = run!.party.map((fighter) => actionButton(`select-${fighter.crew}`, sailorFor(fighter.crew).name,
        `class="dungeon-tool" aria-pressed="${selected === fighter.crew}"`)).join('');
      if (get('board-crew').innerHTML !== tabs) focusAfter(get('board-crew'), () => { get('board-crew').innerHTML = tabs; });
      renderEditor(focus);
      if (focus === 'dungeon-compose-close') get('compose-close').focus({ preventScroll: true });
    }
  }

  function renderEditor(focus?: string) {
    const fighter = currentFighter();
    const editor = get('editor');
    if (!run || !fighter || finished(run)) {
      editor.hidden = true;
      return;
    }
    editor.hidden = false;
    const key = JSON.stringify([selected, selectedCell, selectedCard, selectedMove, fighter.board, fighter.stock,
      progress.discovered, progress.favorites[selected], fighter.slot, run.phase, mayEditBoard(run, fighter)]);
    if (editorKey === key && !focus) {
      if (run.phase === 'fighting') {
        const remaining = Math.max(0, fighter.boardReady - run.tick);
        editor.querySelector('[data-board-timer]')!.textContent = remaining ? `변경 대기 ${secondsFor(remaining)}초` : '변경 가능';
        for (const { id } of fighter.skills) {
          const timer = editor.querySelector(`[data-skill-timer="${id}"]`);
          const ticks = Math.max(0, (fighter.ready[id] ?? run.tick) - run.tick);
          if (timer) timer.textContent = ticks ? `${secondsFor(ticks)}초` : '준비';
        }
      }
      return;
    }
    editorKey = key;
    focusAfter(editor, () => { editor.innerHTML = boardMarkup(run!, fighter, progress, selectedCell, selectedCard); }, focus);
    if (selectedMove !== undefined) get(`cell-${selectedMove}`).dataset.moving = 'true';
  }

  function renderPanel(focus?: string) {
    const target = get('panel');
    if (!panel && !proposal) {
      target.hidden = true;
      return;
    }
    const fighter = currentFighter();
    target.hidden = false;
    const key = JSON.stringify([panel, selected, proposal?.gained, proposal?.lost, run?.phase, run?.room, effects,
      fighter?.board, fighter?.stock, fighter?.slot, run && fighter && mayEditBoard(run, fighter), progress, run?.rules]);
    if (panelKey === key && !focus) return;
    panelKey = key;
    focusAfter(target, () => {
      if (proposal) {
        const describe = (ids: RecipeId[]) => ids.map((id) => progress.discovered.includes(id) ? recipeFor(id).name : '미발견 조합').join(', ');
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>조합 변경 확인</h2>${actionButton('cancel-auto', '취소', 'class="dungeon-tool"')}</div>
          ${proposal.gained.length ? `<p>활성화 · ${describe(proposal.gained)}</p>` : ''}
          <p>해제 · ${describe(proposal.lost)}</p>${actionButton('confirm-auto', '배치 적용', 'class="dungeon-primary"')}`;
      } else if (panel === 'book') {
        const crew = run ? '' : `<div class="dungeon-nav" role="group" aria-label="스킬북의 선원">${crewIds.map((id) =>
          actionButton(`crew-${id}`, sailorFor(id).name, `class="dungeon-tool" aria-pressed="${selected === id}"`)).join('')}</div>`;
        target.innerHTML = crew + bookMarkup(progress, selected, finishedIfRun() ? undefined : fighter, run);
      } else if (panel === 'presets' && fighter) {
        target.innerHTML = presetsMarkup(progress, fighter);
      } else if (panel === 'favorites' && fighter && run) {
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>즐겨찾기</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          <div class="dungeon-quick-list">${quickMarkup(run, fighter, progress)}</div>
          ${actionButton('presets', '프리셋', 'class="dungeon-tool"')}`;
      } else if (panel === 'formation' && run && fighter) {
        const slots = Array.from({ length: formationSlots }, (_, slot) => {
          const occupant = run!.party.find((member) => member.slot === slot);
          const row = rowAt(slot) === 'front' ? '전열' : '후열';
          return actionButton(`move-slot-${slot}`, `${row} ${slot % slotsPerRow + 1}<br>${occupant ? sailorFor(occupant.crew).name : '빈 자리'}`,
            `class="dungeon-tool" aria-pressed="${fighter.slot === slot}"`);
        }).join('');
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>진형 재배치</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          <div class="dungeon-nav">${run.party.map((member) => actionButton(`select-${member.crew}`, sailorFor(member.crew).name,
          `class="dungeon-tool" aria-pressed="${member.crew === selected}"`)).join('')}</div><div class="dungeon-formation-slots">${slots}</div>`;
      } else if (panel === 'map') {
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>던전 지도</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          <ol class="dungeon-map">${rooms.map((room, index) => `<li ${index === run?.room ? 'aria-current="step"' : ''}><b>${index + 1}</b>${room.name}</li>`).join('')}</ol>`;
      } else if (panel === 'settings') {
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>전투 설정</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          ${actionButton('effects', effects ? '효과 켜짐' : '효과 꺼짐', `class="dungeon-tool" aria-pressed="${effects}"`)}
          ${run ? actionButton('board-policy', run.rules.allowCombatEdits ? '전투 중 보드 변경 허용' : '재정비 때만 보드 변경', `class="dungeon-tool" aria-pressed="${run.rules.allowCombatEdits}"`) : ''}`;
      }
    }, focus);
  }

  function closeOverlay(keepPanel = false) {
    const wasBoard = Boolean(run && !get('workbench').hidden);
    proposal = undefined;
    if (!keepPanel) panel = undefined;
    if (wasBoard && !keepPanel) overlay = false;
    if (run) {
      renderPlay();
      (isOverlayOpen() ? get(panel ? 'close-panel' : 'compose-close') : get(overlayTrigger) ?? get('enter'))?.focus({ preventScroll: true });
      schedule();
    } else {
      renderPanel();
      get('book')?.focus({ preventScroll: true });
    }
  }

  function finishedIfRun() { return Boolean(run && finished(run)); }

  function updateBoard(board: Board, focus?: string) {
    const fighter = currentFighter();
    if (!run || !fighter) return;
    if (!mayEditBoard(run, fighter)) {
      notice = fighter.hp ? '보드 변경이 다시 가능해질 때까지 기다리세요.' : '쓰러진 선원의 보드는 전투 중 바꿀 수 없습니다.';
    } else if (changeBoard(run, fighter, board)) {
      selectedMove = undefined;
      selectedCard = undefined;
      proposal = undefined;
      comboCrew.delete(selected);
      notice = '';
    }
    renderPlay(focus);
  }

  function pickCell(index: number) {
    const fighter = currentFighter();
    if (!fighter) return;
    selectedCell = index;
    const board = [...fighter.board];
    if (selectedCard) {
      if (availableCards(fighter, selectedCard) <= 0) return;
      board[index] = selectedCard;
      updateBoard(board, `dungeon-cell-${index}`);
    } else if (selectedMove !== undefined && selectedMove !== index) {
      [board[selectedMove], board[index]] = [board[index], board[selectedMove]];
      updateBoard(board, `dungeon-cell-${index}`);
    } else {
      selectedMove = board[index] && selectedMove !== index ? index : undefined;
      renderEditor(`dungeon-cell-${index}`);
    }
  }

  function tryAuto(id: RecipeId) {
    const fighter = currentFighter();
    if (!run || !fighter || !progress.discovered.includes(id) || !mayEditBoard(run, fighter)) return;
    const result = placeRecipe(id, fighter.board, fighter.stock, rowAt(fighter.slot));
    if (!result) return;
    if (result.lost.length) {
      proposal = { fighter, ...result };
      renderPlay('dungeon-cancel-auto');
    } else updateBoard(result.board);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousFrame = 0;
    accumulator = 0;
  }

  function schedule() {
    if (frame || !run || run.phase !== 'fighting' || paused || root.hidden || document.hidden || portraitTouch.matches
      || (run.rules.pauseOnOverlay && isOverlayOpen())) return;
    frame = requestAnimationFrame(stepFrame);
  }

  function stepFrame(now: number) {
    frame = 0;
    const active = run;
    if (!active || active.phase !== 'fighting' || paused || root.hidden || document.hidden || portraitTouch.matches
      || (active.rules.pauseOnOverlay && isOverlayOpen())) {
      stop();
      return;
    }
    accumulator += previousFrame ? Math.min(.2, (now - previousFrame) / 1000) * speed : 0;
    previousFrame = now;
    if (accumulator < dungeonStepSeconds) {
      schedule();
      return;
    }
    const events: DungeonRun['events'] = [];
    let phase: DungeonRun['phase'] = active.phase;
    while (accumulator >= dungeonStepSeconds && phase === 'fighting') {
      accumulator -= dungeonStepSeconds;
      phase = dungeonTick(active);
      events.push(...active.events);
    }
    active.events = events;
    const found = events.filter(({ kind }) => kind === 'discovery');
    if (found.length) {
      unseenDiscovery = true;
      get('discovery').textContent = `새 스킬 · ${found.map(({ label }) => label).join(' / ')}`;
      announcementUntil = active.tick + ticksFor(3.8);
    }
    if (found.length || phase === 'cleared') {
      void updateDungeonProgress((latest) => {
        latest.discovered = [...new Set([...latest.discovered, ...active.discoveries])];
        latest.cleared ||= active.phase === 'cleared';
      }).then((updated) => {
        progress = updated;
        if (!root.hidden && run === active) renderPlay();
      });
    }
    if (soundEnabled()) {
      playEnemyHits(events.filter(({ kind }) => kind === 'damage').length);
      if (found.length) playCue('level');
      else if (phase === 'cleared') playCue('clear');
      else if (phase === 'defeat') playCue('defeat');
    }
    if (finished(active)) {
      panel = undefined;
      overlay = false;
      proposal = undefined;
    }
    renderPlay();
    if (phase !== 'fighting') stop();
    else schedule();
  }

  function togglePause() {
    paused = !paused;
    if (paused) stop();
    renderPlay();
    schedule();
  }

  async function editSaved(change: Parameters<typeof updateDungeonProgress>[0]) {
    progress = await updateDungeonProgress(change);
    if (root.hidden) return;
    if (run) renderPlay();
    else renderPanel();
  }

  root.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLSelectElement) || input.dataset.formation === undefined) return;
    const slot = Number(input.dataset.formation);
    const crew = crewIds.find((id) => id === input.value) ?? null;
    placeCrew(formation, slot, crew);
    renderResearch();
  });

  root.addEventListener('click', (event) => {
    if (run && event.target === get('overlay')) { closeOverlay(); return; }
    const control = (event.target as Element).closest<HTMLButtonElement>('[data-dungeon-action]');
    const action = control?.dataset.dungeonAction;
    if (!action || control.disabled) return;
    const crew = crewIds.find((id) => action === `crew-${id}` || action === `select-${id}`);
    const card = cardIds.find((id) => action === `card-${id}`);
    if (crew) {
      selected = crew;
      selectedCard = undefined;
      selectedMove = undefined;
      proposal = undefined;
      notice = '';
      if (run) renderPlay();
      else renderPanel(`dungeon-crew-${crew}`);
      return;
    }
    if (action === 'prepare' && formation.some(Boolean)) {
      if (soundEnabled()) enableSound();
      run = createDungeonRun(formation, progress.discovered);
      selected = run.party[0].crew;
      selectedCell = 0;
      selectedCard = undefined;
      selectedMove = undefined;
      proposal = undefined;
      panel = undefined;
      overlay = false;
      notice = '';
      paused = false;
      void editSaved((latest) => { latest.formation = [...formation]; });
      mountPlay();
      window.scrollTo(0, 0);
      get('enter').focus({ preventScroll: true });
      return;
    }
    if (action === 'research') {
      stop();
      run = undefined;
      paused = false;
      panel = undefined;
      renderResearch();
      get('title').focus();
      return;
    }
    if (action === 'compose' || action === 'inventory') {
      overlayTrigger = action;
      overlay = true;
      panel = undefined;
      proposal = undefined;
      unseenLoot = false;
      comboCrew.delete(selected);
      renderPlay('dungeon-compose-close');
      return;
    }
    if (action === 'book' || action === 'presets' || action === 'map' || action === 'settings' || action === 'formation' || action === 'favorites') {
      if (!isOverlayOpen()) overlayTrigger = action;
      panel = action;
      proposal = undefined;
      if (action === 'book') unseenDiscovery = false;
      if (run) renderPlay('dungeon-close-panel');
      else renderPanel('dungeon-close-panel');
      return;
    }
    if (action === 'close-panel' || action === 'cancel-auto' || action === 'compose-close') {
      closeOverlay(action === 'cancel-auto');
      return;
    }
    if (action.startsWith('favorite-')) {
      const id = recipeIds.find((candidate) => action === `favorite-${candidate}`);
      if (!id || !progress.discovered.includes(id)) return;
      const current = selected;
      void editSaved((latest) => {
        const list = latest.favorites[current] ?? [];
        latest.favorites[current] = list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id].slice(0, favoriteLimit);
      });
      return;
    }
    if (!run) return;
    const fighter = currentFighter();
    if (action === 'enter' || action === 'pass') {
      enterRoom(run, action === 'enter');
      paused = false;
      notice = '';
      renderPlay();
      schedule();
    } else if (action === 'next-wave') {
      nextWave(run);
      paused = false;
      renderPlay();
      schedule();
    } else if (action === 'auto-toggle') {
      run.auto = !run.auto;
      renderPlay();
    } else if (action === 'board-policy') {
      run.rules.allowCombatEdits = !run.rules.allowCombatEdits;
      renderPlay();
    } else if (fighter && action.startsWith('move-slot-')) {
      moveFighter(run, fighter.crew, Number(action.slice(10)));
      panelKey = '';
      renderPlay();
    } else if (action === 'next') {
      advanceRoom(run);
      paused = false;
      notice = '';
      renderPlay();
      get('enter')?.focus({ preventScroll: true });
    } else if (action === 'pause') {
      togglePause();
    } else if (action === 'speed') {
      speed = speedOptions[speed === speedOptions[0] ? 1 : 0];
      renderPlay();
      schedule();
    } else if (action === 'effects') {
      effects = !effects;
      renderPlay();
    } else if (action === 'retreat') {
      endDungeon(run);
      stop();
      panel = undefined;
      overlay = false;
      proposal = undefined;
      renderPlay();
      get('research').focus({ preventScroll: true });
    } else if (fighter && card) {
      if (availableCards(fighter, card) <= 0) return;
      selectedCard = selectedCard === card ? undefined : card;
      selectedMove = undefined;
      renderEditor();
    } else if (action.startsWith('cell-')) {
      pickCell(Number(action.slice(5)));
    } else if (fighter && action === 'remove') {
      const board = [...fighter.board];
      board[selectedCell] = null;
      updateBoard(board, `dungeon-cell-${selectedCell}`);
    } else if (action === 'reset-board') {
      updateBoard(emptyBoard(), 'dungeon-cell-0');
    } else if (action.startsWith('auto-') || action.startsWith('quick-')) {
      const id = action.startsWith('auto-') ? recipeIds.find((entry) => action === `auto-${entry}`) : progress.favorites[selected]?.[Number(action.slice(6))];
      if (id) tryAuto(id);
    } else if (action === 'confirm-auto' && proposal) {
      const next = proposal;
      proposal = undefined;
      if (next.fighter === fighter) updateBoard(next.board);
    } else if (fighter && action === 'save-preset') {
      const { crew } = fighter;
      const name = (get('preset-name') as HTMLInputElement).value.trim().slice(0, 24);
      const board = [...fighter.board];
      if (!board.some(Boolean)) return;
      void editSaved((latest) => {
        const list = latest.presets[crew] ?? [];
        if (list.length < presetLimit) latest.presets[crew] = [...list, { name: name || `배치 ${list.length + 1}`, board }];
      }).then(() => renderPanel('dungeon-close-panel'));
    } else if (fighter && action.startsWith('load-')) {
      const preset = progress.presets[selected]?.[Number(action.slice(5))];
      if (!preset) return;
      const missing = missingPreset(preset.board, fighter);
      if (missing) {
        notice = missing;
        renderPlay();
      } else {
        const known = new Set(resolveBoard(preset.board, rowAt(fighter.slot)).map(({ id }) => id));
        const lost = fighter.skills.map(({ id }) => id).filter((id) => !known.has(id));
        const gained = [...known].filter((id) => !fighter.skills.some((skill) => skill.id === id));
        if (lost.length) {
          proposal = { fighter, board: preset.board, lost, gained };
          renderPlay('dungeon-cancel-auto');
        } else updateBoard(preset.board);
      }
    } else if (action.startsWith('delete-')) {
      const crew = selected;
      const index = Number(action.slice(7));
      void editSaved((latest) => { latest.presets[crew] = (latest.presets[crew] ?? []).filter((_, slot) => slot !== index); })
        .then(() => renderPanel('dungeon-close-panel'));
    }
  });

  root.addEventListener('dragstart', (event) => {
    const control = (event.target as Element).closest<HTMLButtonElement>('button[draggable="true"]');
    if (!control || !event.dataTransfer) return;
    const action = control.dataset.dungeonAction ?? '';
    const card = cardIds.find((id) => action === `card-${id}`);
    drag = card ? { card } : action.startsWith('cell-') ? { slot: Number(action.slice(5)) } : undefined;
    if (!drag) return;
    event.dataTransfer.setData('text/plain', action);
    event.dataTransfer.effectAllowed = 'move';
  });
  root.addEventListener('dragend', () => { drag = undefined; if (run) renderEditor(); });
  root.addEventListener('dragover', (event) => {
    if (drag && (event.target as Element).closest('.dungeon-cell')) event.preventDefault();
  });
  root.addEventListener('drop', (event) => {
    const control = (event.target as Element).closest<HTMLButtonElement>('.dungeon-cell');
    const fighter = currentFighter();
    if (!control || !drag || !fighter) return;
    event.preventDefault();
    const position = Number(control.dataset.dungeonAction!.slice(5));
    const board = [...fighter.board];
    if ('card' in drag) {
      if (availableCards(fighter, drag.card) <= 0) return;
      board[position] = drag.card;
    } else [board[position], board[drag.slot]] = [board[drag.slot], board[position]];
    drag = undefined;
    selectedCell = position;
    updateBoard(board, `dungeon-cell-${position}`);
  });

  function pauseForInterruption() {
    if (root.hidden) return;
    drag = undefined;
    if (run?.phase === 'fighting' && !paused) togglePause();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseForInterruption();
  });

  return {
    pauseForInterruption,
    show() {
      progress = readDungeonProgress();
      formation = [...progress.formation];
      panel = undefined;
      renderResearch();
      void loadDungeonArt().then(() => {
        if (root.hidden) return;
        if (run) renderPlay();
        else renderResearch();
      });
    },
    hide() {
      stop();
      arenaResize.disconnect();
      heroAnimator.clear();
      run = undefined;
      proposal = undefined;
      drag = undefined;
      field.clear();
      overlay = false;
    },
    handleKey(event: KeyboardEvent) {
      if (event.key === 'Tab' && run && isOverlayOpen()) {
        const dialog = get('overlay');
        const controls = menuControls(dialog);
        if (controls.length && (!dialog.contains(document.activeElement)
          || document.activeElement === controls[event.shiftKey ? 0 : controls.length - 1])) {
          event.preventDefault();
          controls[event.shiftKey ? controls.length - 1 : 0].focus();
          return true;
        }
      }
      if (event.target instanceof HTMLInputElement && event.key !== 'Escape') return true;
      if (!event.repeat && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(event.code) && run && !finished(run)) {
        event.preventDefault();
        const id = progress.favorites[selected]?.[Number(event.code.at(-1)) - 1];
        if (id) tryAuto(id);
        return true;
      }
      if (event.key !== 'Escape' || event.repeat) return false;
      if (isOverlayOpen()) closeOverlay(Boolean(proposal));
      else if (run?.phase === 'fighting') togglePause();
      else return false;
      event.preventDefault();
      return true;
    },
  };
}
