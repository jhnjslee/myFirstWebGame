import { battleLayers, loadDungeonArt, paintDungeonBackdrop, sailorFor } from './dungeon-arena';
import { actionButton, boardMarkup, bookMarkup, cardIcon, escapeMarkup, missingPreset, presetsMarkup } from './dungeon-board-ui';
import { heroPortrait } from './dungeon-hero-art';
import { createHeroAnimator } from './dungeon-hero-motion';
import { dungeonSceneFor } from './dungeon-scenes';
import { cardIds, cards, emptyBoard, placeRecipe, recipeFor, recipeIds, resolveBoard, type Board, type CardId, type RecipeId } from './game/dungeon/cards';
import { crewIds, crewStats, dungeonName, rooms, type CrewId, type Formation } from './game/dungeon/chapter';
import { favoriteLimit, presetLimit, readDungeonProgress, updateDungeonProgress } from './game/dungeon/progress';
import { advanceRoom, availableCards, changeBoard, createDungeonRun, dungeonTick, endDungeon, enterRoom, mayEditBoard, rowAt, statusLabels, type DungeonRun, type Fighter } from './game/dungeon/run';
import { enableSound, playCue, playEnemyHits } from './game/sound';
import './dungeon.css';

const turnMs = 840;
const speedOptions = [1, 2] as const;
type Panel = 'book' | 'presets' | 'map' | 'settings';
type DragSource = { card: CardId } | { slot: number };
type Proposal = { fighter: Fighter; board: Board; lost: RecipeId[]; gained: RecipeId[] };

function finished(run: DungeonRun) {
  return run.phase === 'cleared' || run.phase === 'defeat' || run.phase === 'retreated';
}

export function mountDungeon(root: HTMLElement, soundEnabled: () => boolean) {
  const heroAnimator = createHeroAnimator();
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
  let timer = 0;
  let notice = '';
  let backdropRoom = -1;
  let editorKey = '';
  let roomActionsKey = '';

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
    const next = document.getElementById(focusId ?? old);
    if (next && !next.matches(':disabled')) next.focus({ preventScroll: !focusId });
    else if (old) get('editor')?.focus({ preventScroll: true });
  }

  function researchMarkup() {
    const slots = formation.map((assigned, index) => `<label class="dungeon-position">
      <span>${index < 2 ? '전열' : '후열'} ${index % 2 + 1}</span>
      ${assigned ? heroPortrait(assigned, false) : '<span class="dungeon-empty-position" aria-hidden="true">◌</span>'}
      <select id="dungeon-formation-${index}" data-formation="${index}" aria-label="${index < 2 ? '전열' : '후열'} ${index % 2 + 1}">
        <option value="">빈 자리</option>
        ${crewIds.map((crew) => `<option value="${crew}" ${assigned === crew ? 'selected' : ''}>${sailorFor(crew).name}</option>`).join('')}
      </select></label>`).join('');
    return `<header class="dungeon-heading"><div><p>해적선 최하층</p><h1 id="dungeon-title" tabindex="-1">원소 연구실</h1></div>
      <div class="dungeon-nav"><button type="button" class="dungeon-tool" data-page="home" data-menu-back>‹ 갑판</button></div></header>
      <div class="dungeon-research">
        <section class="dungeon-entry" aria-label="던전 선택">
          <div class="dungeon-entry-art" aria-hidden="true"><canvas width="576" height="286"></canvas><span></span></div>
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
    heroAnimator.clear();
    root.dataset.mode = 'research';
    delete root.dataset.illustrated;
    focusAfter(root, () => { root.innerHTML = researchMarkup(); });
    paintDungeonBackdrop(root.querySelector('canvas')!, 0);
    renderPanel();
  }

  function mountPlay() {
    root.dataset.mode = 'play';
    root.innerHTML = `<header class="dungeon-heading dungeon-combat-header">
      <div><p>${dungeonName}</p><h1 id="dungeon-title" tabindex="-1"></h1><p id="dungeon-progress"></p></div>
      <div class="dungeon-nav">
        <span id="dungeon-gold" class="dungeon-gold" aria-label="세션 금화"></span>
        ${actionButton('speed', '속도 ×1', 'class="dungeon-tool"')}
        ${actionButton('map', '지도', 'class="dungeon-tool"')}
        ${actionButton('settings', '설정', 'class="dungeon-tool"')}
      </div>
    </header>
    <div id="dungeon-arena" class="dungeon-arena" role="region" aria-label="던전 전투 공간">
      <div id="dungeon-backdrop" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-environment" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-shadows" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-units" class="dungeon-layer" aria-hidden="true"><div id="dungeon-enemies" class="dungeon-enemy-actors"></div></div>
      <div id="dungeon-spells" class="dungeon-layer" aria-hidden="true"></div>
      <div id="dungeon-feedback" class="dungeon-layer"></div>
      <div id="dungeon-foreground" class="dungeon-layer" aria-hidden="true"></div>
      <div class="dungeon-stage-hud"><p id="dungeon-discovery" class="dungeon-discovery" role="status" aria-live="polite"></p></div>
    </div>
    <div id="dungeon-room-actions" class="dungeon-room-actions"></div>
    <div id="dungeon-party" class="dungeon-party" role="group" aria-label="선원 보드 선택"></div>
    <div id="dungeon-notice" class="dungeon-notice" role="status" aria-live="polite"></div>
    <div id="dungeon-panel" class="dungeon-panel" hidden></div>
    <div id="dungeon-editor" class="dungeon-editor" tabindex="-1"></div>`;
    backdropRoom = -1;
    editorKey = '';
    roomActionsKey = '';
    renderPlay();
  }

  function renderPlay(focus?: string) {
    if (!run) return;
    const active = run;
    const room = rooms[active.room];
    const scene = dungeonSceneFor(room.scene);
    const arena = get('arena');
    if (backdropRoom !== active.room) {
      const picture = scene.backdrop;
      root.dataset.illustrated = String(Boolean(picture));
      arena.style.setProperty('--shadow-width', String(scene.shadow.width));
      arena.style.setProperty('--shadow-height', String(scene.shadow.height));
      if (picture) {
        root.style.setProperty('--scene-ratio', String(picture.width / picture.height));
        get('backdrop').innerHTML = `<img src="${picture.url}" width="${picture.width}" height="${picture.height}" alt="" />`;
        get('environment').replaceChildren();
      } else {
        get('backdrop').innerHTML = '<canvas width="576" height="286"></canvas>';
        paintDungeonBackdrop(get('backdrop').querySelector('canvas')!, active.room);
        get('environment').innerHTML = '<div class="dungeon-fog"></div>';
      }
      backdropRoom = active.room;
    }
    get('title').textContent = room.name;
    get('progress').textContent = `방 ${active.room + 1} / ${rooms.length}${active.phase === 'fighting' ? ` · ${active.combatTicks}턴${paused ? ' · 일시정지' : ''}` : ''}`;
    get('gold').textContent = `◉ ${active.gold}`;
    get('speed').textContent = `속도 ×${speed}`;
    arena.dataset.effects = String(effects);
    const { layers, heroes } = battleLayers(active, scene);
    for (const [layer, markup] of Object.entries(layers)) get(layer).innerHTML = markup;
    heroAnimator.update(get('units'), active, heroes, turnMs / speed, paused, effects);
    const discoveries = active.events.filter(({ kind }) => kind === 'discovery');
    if (discoveries.length) get('discovery').textContent = `✦ 새 스킬 발견 · ${discoveries.map(({ label }) => label).join(' / ')}`;
    if (!discoveries.length && (active.phase !== 'fighting' || active.combatTicks % 4 === 0)) get('discovery').textContent = '';
    get('notice').textContent = notice;
    const nextRoomActions = `${active.room}/${active.phase}/${paused}`;
    if (roomActionsKey !== nextRoomActions) {
      roomActionsKey = nextRoomActions;
      focusAfter(get('room-actions'), () => { get('room-actions').innerHTML = roomActions(active); });
    }
    const battleLog = get('combat-log');
    if (battleLog) battleLog.textContent = active.log[0] ?? '';
    focusAfter(get('party'), () => {
      get('party').innerHTML = active.party.map((fighter) => actionButton(`crew-${fighter.crew}`,
        `${heroPortrait(fighter.crew, true)}<span><strong>${sailorFor(fighter.crew).name}</strong>
          <small>${rowAt(fighter.slot) === 'front' ? '전열' : '후열'} · ♥ ${fighter.hp}/${fighter.maxHp}</small>
          <small>${fighter.hp ? statusLabels(fighter).join(' · ') || `활성 스킬 ${fighter.skills.length}` : '쓰러짐'}</small></span>`,
        `class="dungeon-crew" aria-pressed="${selected === fighter.crew}"`)).join('');
    });
    if (!drag) renderEditor(focus);
    if (!drag) renderPanel();
  }

  function roomActions(active: DungeonRun) {
    const room = rooms[active.room];
    if (finished(active)) {
      const label = active.phase === 'cleared' ? '간수장 격파 · 던전 돌파' : active.phase === 'defeat' ? '파티 전멸' : '탐험 종료';
      return `<div><strong>${label}</strong><p>발견 기록, 즐겨찾기와 프리셋을 보존했습니다.</p></div>
        <div class="dungeon-nav">${actionButton('research', '원소 연구실', 'class="dungeon-primary" data-menu-back')}
        <button type="button" class="dungeon-tool" data-page="home">갑판 귀환</button></div>`;
    }
    if (active.phase === 'prepare') {
      const label = { combat: '전투 시작', treasure: '상자 열기', rest: '휴식', event: '감방 조사' }[room.kind];
      return `<div><strong>${room.name}</strong><p>${room.brief}</p></div><div class="dungeon-nav">
      ${actionButton('enter', label, 'class="dungeon-primary"')}${room.kind === 'event' ? actionButton('pass', '그대로 지나가기', 'class="dungeon-tool"') : ''}
      ${actionButton('retreat', '귀환', 'class="dungeon-tool"')}</div>`;
    }
    if (active.phase === 'won-room') {
      const drops = active.drops.map(({ crew, card }) => `<span>${cardIcon(card)} ${sailorFor(crew).name} · ${cards[card].name}</span>`).join('');
      return `<div><strong>${room.kind === 'combat' || active.enemies.length ? '전투 승리' : '방 탐험 완료'}</strong>
        <div class="dungeon-drops">${drops || '<span>새 카드 없음</span>'}</div></div>
        <div class="dungeon-nav">${actionButton('next', '다음 방', 'class="dungeon-primary"')}${actionButton('retreat', '귀환', 'class="dungeon-tool"')}</div>`;
    }
    return `<div><strong>${paused ? '일시정지' : '자동 전투'}</strong><p id="dungeon-combat-log"></p></div>
      <div class="dungeon-nav">${actionButton('pause', paused ? '전투 계속' : '일시정지', 'class="dungeon-tool" aria-keyshortcuts="Escape"')}
      ${actionButton('retreat', '퇴각', 'class="dungeon-tool"')}</div>`;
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
      progress.discovered, progress.favorites[selected], run.phase, mayEditBoard(run, fighter)]);
    if (editorKey === key && !focus) {
      if (run.phase === 'fighting') {
        const remaining = Math.max(0, fighter.boardReady - run.tick);
        editor.querySelector('[data-board-timer]')!.textContent = remaining ? `변경 대기 ${remaining}턴` : '변경 가능';
        for (const { id } of fighter.skills) {
          const timer = editor.querySelector(`[data-skill-timer="${id}"]`);
          const ticks = Math.max(0, (fighter.ready[id] ?? run.tick) - run.tick);
          if (timer) timer.textContent = ticks ? `${ticks}턴` : '준비';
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
      } else if (panel === 'map') {
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>던전 지도</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          <ol class="dungeon-map">${rooms.map((room, index) => `<li ${index === run?.room ? 'aria-current="step"' : ''}><b>${index + 1}</b>${room.name}</li>`).join('')}</ol>`;
      } else if (panel === 'settings') {
        target.innerHTML = `<div class="dungeon-panel-heading"><h2>전투 설정</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
          ${actionButton('effects', effects ? '효과 · 켜짐' : '효과 · 꺼짐', `class="dungeon-tool" aria-pressed="${effects}"`)}`;
      }
    }, focus);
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
      renderPanel('dungeon-cancel-auto');
    } else updateBoard(result.board);
  }

  function stop() {
    window.clearTimeout(timer);
    timer = 0;
  }

  function schedule() {
    stop();
    if (!run || run.phase !== 'fighting' || paused || root.hidden || document.hidden) return;
    timer = window.setTimeout(() => {
      if (!run || paused || root.hidden || document.hidden) return;
      dungeonTick(run);
      const active = run;
      const found = active.events.filter(({ kind }) => kind === 'discovery').length > 0;
      if (found || active.phase === 'cleared') {
        void updateDungeonProgress((latest) => {
          latest.discovered = [...new Set([...latest.discovered, ...active.discoveries])];
          latest.cleared ||= active.phase === 'cleared';
        }).then((updated) => {
          progress = updated;
          if (!root.hidden && run === active) renderPlay();
        });
      }
      if (soundEnabled()) {
        playEnemyHits(active.events.filter(({ kind }) => kind === 'damage').length);
        if (found) playCue('level');
        else if (active.phase === 'cleared') playCue('clear');
        else if (active.phase === 'defeat') playCue('defeat');
      }
      if (finished(active)) {
        panel = undefined;
        proposal = undefined;
      }
      renderPlay();
      schedule();
    }, turnMs / speed);
  }

  function togglePause() {
    paused = !paused;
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
    const previousSlot = crew ? formation.indexOf(crew) : -1;
    if (previousSlot >= 0) formation[previousSlot] = formation[slot];
    formation[slot] = crew;
    renderResearch();
  });

  root.addEventListener('click', (event) => {
    const control = (event.target as Element).closest<HTMLButtonElement>('[data-dungeon-action]');
    const action = control?.dataset.dungeonAction;
    if (!action || control.disabled) return;
    const crew = crewIds.find((id) => action === `crew-${id}`);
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
    if (action === 'book' || action === 'presets' || action === 'map' || action === 'settings') {
      panel = action;
      proposal = undefined;
      renderPanel('dungeon-close-panel');
      return;
    }
    if (action === 'close-panel' || action === 'cancel-auto') {
      proposal = undefined;
      if (action === 'close-panel') panel = undefined;
      renderPanel();
      (get(panel ? 'close-panel' : 'book') ?? get('enter') ?? get('map'))?.focus();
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
          renderPanel('dungeon-cancel-auto');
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

  document.addEventListener('visibilitychange', () => {
    if (!root.hidden && document.hidden && run?.phase === 'fighting' && !paused) togglePause();
  });

  return {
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
      heroAnimator.clear();
      run = undefined;
      proposal = undefined;
      drag = undefined;
    },
    handleKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement && event.key !== 'Escape') return true;
      if (!event.repeat && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(event.code) && run && !finished(run)) {
        event.preventDefault();
        get(`quick-${Number(event.code.at(-1)) - 1}`)?.click();
        return true;
      }
      if (event.key !== 'Escape' || event.repeat) return false;
      if (panel || proposal) {
        proposal = undefined;
        panel = undefined;
        renderPanel();
        (get('book') ?? get('map') ?? get('prepare'))?.focus();
      } else if (run?.phase === 'fighting') togglePause();
      else return false;
      event.preventDefault();
      return true;
    },
  };
}
