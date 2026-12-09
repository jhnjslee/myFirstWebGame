import { battleLayers, loadDungeonArt, sailorFor } from './dungeon-arena';
import { heroPortrait } from './dungeon-hero-art';
import { createHeroAnimator } from './dungeon-hero-motion';
import { activeDepth, crewCard, crewDetail, floorMarkup, raidButton, skillCard, skillDetail, skillIcon, type Pick } from './dungeon-raid-view';
import { dungeonSceneFor } from './dungeon-scenes';
import { createWaveView } from './dungeon-wave-view';
import { crewIds, dungeonName, rooms, type CrewId } from './game/dungeon/chapter';
import { autoFuse, availableSkill, boardIssue, claimRaidReward, createRaidBoard, fuse, fusionIds, fusionMatches, ingredientsFor, jobs,
  putCrew, putSkill, raidConfig, skillFor, skillIds, starterSkills, type RaidSkill } from './game/dungeon/raid-board';
import { readRaidProgress, saveRaidProgress } from './game/dungeon/raid-progress';
import { advanceRoom, createRaidRun, dungeonTick, dungeonStepSeconds, endDungeon, enterRoom, mayReorganize,
  moveRaidFighter, nextWave, statusLabels, type DungeonRun } from './game/dungeon/run';
import { playCue, playEnemyHits } from './game/sound';
import { menuControls } from './menu-input';
import './dungeon.css';

type Drawer = 'pack' | 'book' | 'favorites' | 'map' | 'shop' | 'audio';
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
  fromTray: boolean;
  active: boolean;
  target?: HTMLElement;
}
const finished = (run: DungeonRun) => run.phase === 'cleared' || run.phase === 'defeat' || run.phase === 'retreated';

export function mountDungeon(root: HTMLElement, audio: DungeonAudio) {
  const animator = createHeroAnimator();
  const field = createWaveView();
  const get = (id: string) => root.querySelector<HTMLElement>(`#dungeon-${id}`)!;
  let saved = readRaidProgress();
  let board = createRaidBoard();
  let run: DungeonRun | undefined;
  let pick: Pick | undefined;
  let dragged: Drag | undefined;
  let detailCrew: CrewId = 'captain';
  let detailSkill: RaidSkill | undefined;
  let drawerSkill: RaidSkill | undefined;
  let tray: 'crew' | 'skills' = 'crew';
  let drawer: Drawer | undefined;
  let drawerTrigger: HTMLElement | undefined;
  let filter: CrewId | undefined;
  let paused = false;
  let speed = 1;
  let frame = 0;
  let previousFrame = 0;
  let accumulator = 0;
  let flashUntil = 0;
  let musicKey = '';
  let backdropRoom = -2;
  const resize = new ResizeObserver(() => {
    if (run && !root.hidden) field.paintEffects(get('spells') as HTMLCanvasElement, run, true);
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
      <header class="raid-header">
        <div class="raid-heading"><small id="dungeon-mode"></small><h1 id="dungeon-title" tabindex="-1"></h1></div>
        <div id="dungeon-wave" class="raid-wave"><span id="dungeon-progress"></span>
          <progress id="dungeon-meter" aria-label="웨이브 처치 진행도"></progress><span id="dungeon-remaining"></span></div>
        <div class="raid-actions">
          <span id="dungeon-gold"></span>
          ${raidButton('speed', '×1', 'id="dungeon-speed" aria-label="전투 속도"')}
          ${raidButton('pause', '일시정지', 'id="dungeon-pause" aria-keyshortcuts="Escape"')}
          ${raidButton('map', '지도')}
          ${raidButton('book', '스킬북')}
          ${raidButton('audio', '음악', 'aria-haspopup="dialog"')}
          ${raidButton('leave', '‹ 갑판', 'id="dungeon-leave"')}<button type="button" data-page="home" hidden>갑판으로</button>
        </div>
      </header>
      <div id="dungeon-stage" class="raid-stage">
        <div id="dungeon-arena" class="dungeon-arena" role="region" aria-label="던전 전장">
          <div id="dungeon-backdrop" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-shadows" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-units" class="dungeon-layer" aria-hidden="true"><div id="dungeon-enemies" class="dungeon-enemy-actors"></div></div>
          <canvas id="dungeon-spells" class="dungeon-layer" aria-hidden="true"></canvas>
          <div id="dungeon-feedback" class="dungeon-layer" aria-hidden="true"></div>
          <div id="dungeon-floor" class="raid-floor" aria-label="진형 및 공용 스킬 보드"></div>
        </div>
        <p id="dungeon-notice" class="raid-notice" role="status"></p>
        <div id="dungeon-end" class="raid-end" hidden></div>
      </div>
      <footer id="dungeon-toolbar" class="raid-toolbar"></footer>
      <span id="dungeon-drag" class="raid-drag" aria-hidden="true" hidden></span>
      <dialog id="dungeon-drawer" class="raid-drawer" aria-labelledby="dungeon-drawer-title"></dialog>
    </div>`;
    const modal = get('drawer') as HTMLDialogElement;
    modal.addEventListener('cancel', (event) => { event.preventDefault(); closeDrawer(); });
    modal.addEventListener('click', (event) => { if (event.target === modal) closeDrawer(); });
    resize.disconnect();
    resize.observe(get('arena'));
    get('title').focus({ preventScroll: true });
  }

  const editable = () => !run || mayReorganize(run);

  function updateBackdrop() {
    const room = run?.room ?? -1;
    if (room === backdropRoom) return;
    backdropRoom = room;
    const scene = dungeonSceneFor(rooms[room]?.scene);
    const { url, width, height } = scene.backdrop;
    get('backdrop').innerHTML = `<img src="${url}" width="${width}" height="${height}" alt="" draggable="false">`;
    get('arena').style.setProperty('--shadow-width', String(scene.shadow.width));
    get('arena').style.setProperty('--shadow-height', String(scene.shadow.height));
  }

  function prepAction() {
    if (!run) return raidButton('embark', '던전 입장', 'class="raid-primary"');
    if (run.phase === 'between-waves') return raidButton('next-wave', '다음 웨이브', 'class="raid-primary"');
    if (run.phase === 'won-room') return raidButton('next-room', '다음 방', `class="raid-primary" ${board.reward.length ? 'disabled' : ''}`);
    const room = rooms[run.room];
    const label = { combat: '전투 시작', event: '감방 조사', rest: '휴식', treasure: '상자 열기' }[room.kind];
    return `${room.kind === 'event' ? raidButton('skip', '지나가기') : ''}${raidButton('enter', label, 'class="raid-primary"')}`;
  }

  function paintFloor(highlight = pick) {
    const down = run?.party.filter(({ hp }) => hp <= 0).map(({ crew }) => crew) ?? [];
    get('floor').innerHTML = floorMarkup(board, highlight, activeDepth(highlight, board), down);
  }

  function paintToolbar() {
    const host = get('toolbar');
    if (run?.phase === 'fighting') {
      host.innerHTML = `<div class="raid-vitals">${run.party.map((fighter) =>
        `<div class="raid-vital" id="raid-vital-${fighter.crew}">${heroPortrait(fighter.crew, true)}
          <div><strong>${sailorFor(fighter.crew).name}</strong><progress aria-label="체력" max="${fighter.maxHp}" value="${fighter.hp}"></progress><small></small></div>
        </div>`).join('')}</div>`;
      paintVitals();
      return;
    }
    if (run && finished(run)) {
      host.replaceChildren();
      return;
    }
    const reward = board.reward.length ? `<div class="raid-tray"><strong>보상 선택</strong>${board.reward.map((id) =>
      raidButton(`reward-${id}`, `${skillIcon(id)}${skillFor(id).name}`, 'class="raid-card"')).join('')}</div>` : '';
    const fusible = fusionMatches(board);
    const cards = tray === 'crew'
      ? crewIds.map((id) => crewCard(id, Boolean(pick && 'crew' in pick && pick.crew === id), board.formation.includes(id), Boolean(run && !board.formation.includes(id)))).join('')
      : skillIds.filter((id) => board.stock[id]).map((id) => skillCard(board, id, Boolean(pick && 'skill' in pick && pick.skill === id))).join('');
    const detail = tray === 'crew' || !detailSkill ? crewDetail(detailCrew) : skillDetail(detailSkill);
    host.innerHTML = `<div class="raid-prep">
      <div class="raid-tabs" aria-label="편성 도구">
        ${raidButton('tray-crew', '선원', `aria-pressed="${tray === 'crew'}"`)}
        ${raidButton('tray-skills', '스킬', `aria-pressed="${tray === 'skills'}"`)}
        ${raidButton('pack', '스킬 조합', 'aria-haspopup="dialog"')}
      </div>
      ${reward || `<div class="raid-tray" aria-label="${tray === 'crew' ? '선원 선택' : '보유 스킬'}">${cards}</div>`}
      <div id="dungeon-detail" class="raid-detail">${detail}</div>
      <div class="raid-prep-actions">
        ${!run && pick && 'crew' in pick && board.formation.includes(pick.crew) ? raidButton('remove-crew', '출전 해제') : ''}
        ${pick && 'skill' in pick && pick.slot !== undefined ? raidButton('remove-skill', '제거') : ''}
        ${fusible.length ? raidButton('fuse', saved.discovered.includes(fusible[0].id) ? skillFor(fusible[0].id).name + ' 융합' : '융합 가능', 'class="raid-fuse"') : ''}
        ${run?.phase === 'won-room' ? raidButton('shop', '보급') : ''}
        ${board.xp >= (board.growth + 1) * raidConfig.xpPerGrowth ? raidButton('grow', '행 SP +1', 'title="선택한 행의 SP 한도를 높입니다"') : ''}
        ${prepAction()}
      </div>
    </div>`;
  }

  function paintVitals() {
    for (const fighter of run?.party ?? []) {
      const card = root.querySelector<HTMLElement>(`#raid-vital-${fighter.crew}`);
      if (!card) continue;
      const meter = card.querySelector('progress')!;
      meter.max = fighter.maxHp;
      meter.value = fighter.hp;
      meter.setAttribute('aria-label', `체력 ${fighter.hp} / ${fighter.maxHp}`);
      card.querySelector('small')!.textContent = fighter.hp <= 0 ? '쓰러짐' : statusLabels(fighter).join(' · ');
      card.dataset.down = String(fighter.hp <= 0);
    }
  }

  function paintHeader() {
    const room = run ? rooms[run.room] : undefined;
    const fighting = run?.phase === 'fighting';
    get('mode').textContent = run ? `${dungeonName} · ${run.room + 1}/${rooms.length}` : '해적선 최하층 · 출항 준비';
    get('title').textContent = room?.name ?? dungeonName;
    get('wave').hidden = !fighting;
    get('speed').hidden = !fighting;
    get('pause').hidden = !fighting;
    get('speed').textContent = `×${speed}`;
    get('pause').textContent = paused ? '계속' : '일시정지';
    get('gold').textContent = run ? `◆ ${run.gold}` : '';
    get('leave').textContent = run && !finished(run) ? '퇴각' : '‹ 갑판';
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

  function paintBattle() {
    if (!run) return;
    const scene = dungeonSceneFor(rooms[run.room].scene);
    const { heroes, layers } = battleLayers(run, scene);
    for (const [name, markup] of Object.entries(layers)) {
      if (get(name).innerHTML !== markup) get(name).innerHTML = markup;
    }
    field.update(get('enemies'), get('spells') as HTMLCanvasElement, run, scene, true);
    animator.update(get('units'), run, heroes, 590 / speed, paused, true);
  }

  function paint() {
    const focused = document.activeElement as HTMLElement | null;
    const action = focused && root.contains(focused) ? focused.dataset.raid : undefined;
    const phase = run?.phase ?? 'launch';
    root.dataset.mode = editable() ? 'prepare' : phase;
    root.dataset.phase = phase;
    updateBackdrop();
    paintHeader();
    get('floor').hidden = !editable();
    if (editable()) paintFloor();
    if (run && !editable()) paintBattle();
    else {
      field.clear();
      animator.clear();
      get('shadows').replaceChildren();
      get('feedback').replaceChildren();
      (get('spells') as HTMLCanvasElement).width = 0;
    }
    const end = get('end');
    end.hidden = !run || !finished(run);
    if (run && finished(run)) {
      end.innerHTML = `<strong>${{ cleared: '간수장 격파', defeat: '파티 전멸', retreated: '탐험 종료' }[run.phase as 'cleared' | 'defeat' | 'retreated']}</strong>
        ${board.reward.map((id) => raidButton(`reward-${id}`, `${skillIcon(id)}${skillFor(id).name}`, 'class="raid-card"')).join('')}
        ${raidButton('restart', '다시 편성', 'class="raid-primary"')}<button type="button" data-page="home">갑판으로</button>`;
    }
    paintToolbar();
    if (action && !drawer) root.querySelector<HTMLButtonElement>(`[data-raid="${action}"]`)?.focus({ preventScroll: true });
    updateMusic();
  }

  function notify(message = '') {
    get('notice').textContent = message;
    flashUntil = (run?.tick ?? 0) + 55;
  }

  function renderDrawer() {
    if (!drawer) return;
    const labels = { pack: '스킬 조합', book: '스킬북', favorites: '즐겨찾기', map: '던전 지도', shop: '보급 상점', audio: '배경음악' };
    const tabs = drawer === 'map' || drawer === 'shop' || drawer === 'audio' ? '' : (['pack', 'book', 'favorites'] as const).map((id) =>
      raidButton(id, labels[id], `aria-pressed="${id === drawer}"`)).join('');
    let content = '';
    if (drawer === 'pack') {
      const visible = skillIds.filter((id) => board.stock[id] && (!filter || filter === skillFor(id).crew));
      const selected = drawerSkill && visible.includes(drawerSkill) ? drawerSkill : visible[0];
      const fusion = editable() ? fusionMatches(board)[0] : undefined;
      content = `<div class="raid-workbench">
        <div>
          <div class="raid-filters" aria-label="직업 필터">${raidButton('filter-all', '전체', `aria-pressed="${!filter}"`)}
            ${crewIds.map((crew) => raidButton(`filter-${crew}`, jobs[crew].job, `aria-pressed="${filter === crew}"`)).join('')}</div>
          <div class="raid-workbench-skills">${visible.map((id) => raidButton(`inspect-${id}`,
            `${skillIcon(id)}<span><strong>${skillFor(id).name}</strong><small>${skillFor(id).sp} SP · ${availableSkill(board, id)}장</small></span>`,
            `class="raid-card" aria-pressed="${id === selected}"`)).join('')}</div>
        </div>
        <aside class="raid-workbench-detail" aria-label="선택한 스킬">
          ${selected ? `<div class="raid-workbench-preview">${skillIcon(selected)}<div>${skillDetail(selected)}</div></div>
            ${editable() ? raidButton(`skill-${selected}`, '보드에 배치', `class="raid-primary" ${availableSkill(board, selected) > 0 ? '' : 'disabled'}`) : ''}`
            : '<p>이 직업의 보유 스킬이 없습니다.</p>'}
          ${fusion ? raidButton('fuse', saved.discovered.includes(fusion.id) ? skillFor(fusion.id).name + ' 융합' : '융합 가능', 'class="raid-fuse"') : ''}
        </aside>
      </div>`;
    } else if (drawer === 'audio') {
      const volume = audio.volume();
      const enabled = audio.sound();
      content = `<div class="raid-audio">
        <label for="dungeon-volume">BGM 음량 <output id="dungeon-volume-value" for="dungeon-volume">${volume}%</output></label>
        <input type="range" id="dungeon-volume" min="0" max="100" value="${volume}">
        ${raidButton('toggle-sound', enabled ? '소리 끄기' : '소리 켜기', `aria-pressed="${enabled}"`)}
      </div>`;
    } else if (drawer === 'map') {
      content = `<ol class="raid-map">${rooms.map((room, index) =>
        `<li ${index === run?.room ? 'aria-current="step"' : ''}><span>${index + 1}</span>${room.name}</li>`).join('')}</ol>`;
    } else if (drawer === 'shop') {
      const candidates = starterSkills.filter((id) => board.formation.includes(skillFor(id).crew));
      content = `<div class="raid-catalog">${candidates.map((id) => `<article>${skillIcon(id)}<div>${skillDetail(id)}</div>
        ${raidButton(`buy-${id}`, `◆ ${raidConfig.shopPrice}`, (run?.gold ?? 0) < raidConfig.shopPrice ? 'disabled' : '')}</article>`).join('')}</div>`;
    } else {
      const visible = drawer === 'book' ? saved.discovered : saved.favorites;
      content = visible.length ? `<div class="raid-catalog">${visible.map((id) => {
        const fusion = fusionIds.find((entry) => entry === id);
        const recipe = fusion ? '<small>' + ingredientsFor(fusion).map((entry) => skillFor(entry).name).join(' + ') + ' · 같은 행 인접</small>' : '';
        const controls = fusion ? `${raidButton(`favorite-${id}`, saved.favorites.includes(fusion) ? '★' : '☆', `aria-label="${skillFor(id).name} 즐겨찾기" aria-pressed="${saved.favorites.includes(fusion)}"`)}
          ${editable() ? raidButton(`auto-${id}`, '자동 융합') : ''}` : '';
        return `<article>${skillIcon(id)}<div>${skillDetail(id)}${recipe}</div>${controls}</article>`;
      }).join('')}</div>` : `<p>${drawer === 'book' ? '전투에서 스킬을 쓰거나 융합하면 스킬북에 기록됩니다.' : '스킬북의 융합 기록을 즐겨찾기에 등록할 수 있습니다.'}</p>`;
    }
    const host = get('drawer');
    host.dataset.panel = drawer;
    host.innerHTML = `<div class="raid-drawer-inner"><header><h2 id="dungeon-drawer-title">${labels[drawer]}</h2>
      <div class="raid-actions">${tabs}${raidButton('close', '닫기')}</div></header>
      <p id="dungeon-drawer-notice" class="raid-drawer-notice" role="status"></p><div class="raid-drawer-body">${content}</div></div>`;
  }

  function openDrawer(next: Drawer, trigger: HTMLElement) {
    drawerTrigger ??= trigger;
    drawer = next;
    renderDrawer();
    const dialog = get('drawer') as HTMLDialogElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-raid="close"]')?.focus();
  }

  function closeDrawer() {
    drawer = undefined;
    (get('drawer') as HTMLDialogElement).close();
    drawerTrigger?.focus({ preventScroll: true });
    drawerTrigger = undefined;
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
    let hits = 0;
    let found = '';
    let phase: DungeonRun['phase'] = run.phase;
    while (accumulator >= dungeonStepSeconds && phase === 'fighting') {
      accumulator -= dungeonStepSeconds;
      phase = dungeonTick(run);
      hits += run.events.filter(({ kind }) => kind === 'damage').length;
      found = run.events.find(({ kind }) => kind === 'discovery')?.label ?? found;
    }
    if (found || phase === 'cleared') {
      saved = saveRaidProgress(board.revealed, phase === 'cleared');
      if (found) notify(`스킬 발견 · ${found}`);
    }
    if (audio.sound()) {
      playEnemyHits(hits);
      if (found) playCue('level');
      else if (phase === 'cleared') playCue('clear');
      else if (phase === 'defeat') playCue('defeat');
    }
    if (phase !== 'fighting') {
      paint();
      stop();
      return;
    }
    if (run.tick > flashUntil && get('notice').textContent) notify();
    paintBattle();
    paintHeader();
    paintVitals();
    updateMusic();
    schedule();
  }

  function pause() {
    if (run?.phase !== 'fighting') return;
    paused = !paused;
    if (paused) stop();
    paintHeader();
    paintBattle();
    updateMusic();
    schedule();
  }

  function place(selection: Pick, action: string) {
    if (!editable()) return;
    if ('crew' in selection && action.startsWith('crew-slot-')) {
      const cell = Number(action.slice(10));
      const placed = run ? moveRaidFighter(run, selection.crew, cell) : putCrew(board, selection.crew, cell);
      if (!placed) return;
      detailCrew = selection.crew;
      const row = activeDepth(selection, board);
      const inactive = board.skills.slice(row * 3, row * 3 + 3).some((id) => id &&
        !board.formation.slice(row * 2, row * 2 + 2).includes(skillFor(id).crew));
      notify(inactive ? '같은 행에 사용자가 없는 스킬은 발동하지 않습니다.' : '');
    } else if ('skill' in selection && action.startsWith('skill-slot-')) {
      const slot = Number(action.slice(11));
      const issue = putSkill(board, selection.skill, slot, selection.slot);
      if (issue) { notify(issue); return; }
      detailSkill = selection.skill;
      notify(board.formation.slice(Math.floor(slot / 3) * 2, Math.floor(slot / 3) * 2 + 2).includes(skillFor(selection.skill).crew)
        ? '' : '같은 행에 사용자가 없어 이 스킬은 발동하지 않습니다.');
    } else return;
    pick = undefined;
    paintFloor();
    paintToolbar();
    root.querySelector<HTMLButtonElement>(`[data-raid="${action}"]`)?.focus({ preventScroll: true });
  }

  function reset() {
    cancelDrag();
    stop();
    run = undefined;
    board = createRaidBoard();
    paused = false;
    speed = 1;
    drawer = undefined;
    drawerTrigger = undefined;
    backdropRoom = -2;
    filter = undefined;
    pick = undefined;
    dragged = undefined;
    detailCrew = 'captain';
    detailSkill = undefined;
    drawerSkill = undefined;
    tray = 'crew';
    shell();
    paint();
  }

  root.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-raid]');
    if (!button || button.disabled) return;
    const action = button.dataset.raid!;
    const crew = crewIds.find((id) => action === `crew-${id}`);
    const skill = skillIds.find((id) => action === `skill-${id}`);
    if (crew && editable()) {
      tray = 'crew';
      pick = { crew };
      detailCrew = crew;
      paint();
    } else if (skill && editable()) {
      if (drawer) closeDrawer();
      tray = 'skills';
      pick = { skill };
      detailSkill = skill;
      paint();
    } else if ((action.startsWith('crew-slot-') || action.startsWith('skill-slot-')) && editable()) {
      const type = action.startsWith('crew-slot-') ? 'crew' : 'skill';
      if (pick && (type === 'crew' ? 'crew' in pick : 'skill' in pick)) {
        place(pick, action);
        return;
      }
      if (type === 'crew') {
        const current = board.formation[Number(action.slice(10))];
        if (current) {
          pick = { crew: current };
          detailCrew = current;
          tray = 'crew';
        }
      } else {
        const slot = Number(action.slice(11));
        const id = board.skills[slot];
        if (id) {
          pick = { skill: id, slot };
          detailSkill = id;
          tray = 'skills';
        }
      }
      paint();
    } else if (action === 'remove-crew' && !run && pick && 'crew' in pick) {
      board.formation[board.formation.indexOf(pick.crew)] = null;
      pick = undefined;
      paint();
    } else if (action === 'remove-skill' && editable() && pick && 'skill' in pick && pick.slot !== undefined) {
      board.skills[pick.slot] = null;
      pick = undefined;
      paint();
    } else if (action === 'tray-crew' || action === 'tray-skills') {
      tray = action === 'tray-crew' ? 'crew' : 'skills';
      pick = undefined;
      paint();
    } else if (action === 'pack' || action === 'book' || action === 'favorites' || action === 'map' || action === 'shop' || action === 'audio') {
      openDrawer(action, button);
    } else if (action === 'close') {
      closeDrawer();
    } else if (action === 'toggle-sound') {
      audio.setSound(!audio.sound());
      renderDrawer();
      get('drawer').querySelector<HTMLElement>('[data-raid="toggle-sound"]')?.focus();
    } else if (action.startsWith('inspect-')) {
      drawerSkill = skillIds.find((id) => action === `inspect-${id}`);
      renderDrawer();
      get('drawer').querySelector<HTMLElement>(`[data-raid="${action}"]`)?.focus();
    } else if (action.startsWith('filter-')) {
      filter = crewIds.find((id) => action === `filter-${id}`);
      renderDrawer();
    } else if (action === 'pause') {
      pause();
    } else if (action === 'speed') {
      speed = speed === 1 ? 2 : 1;
      paintHeader();
    } else if (action === 'restart') {
      reset();
    } else if (action === 'leave') {
      if (run && !finished(run)) {
        endDungeon(run);
        stop();
        paint();
      } else root.querySelector<HTMLButtonElement>('[data-page="home"]')?.click();
    } else if (action === 'embark' || action === 'enter' || action === 'next-wave' || action === 'skip') {
      const issue = boardIssue(board);
      if (issue) { notify(issue); return; }
      if (action === 'embark' && !run) run = createRaidRun(board);
      else if (run && action === 'next-wave') nextWave(run);
      else if (run) enterRoom(run, action !== 'skip');
      paused = false;
      pick = undefined;
      dragged = undefined;
      notify();
      paint();
      schedule();
    } else if (action === 'next-room' && run) {
      advanceRoom(run);
      paint();
    } else if (action === 'grow' && editable()) {
      const row = activeDepth(pick, board);
      if (row < 0) { notify('성장시킬 행의 선원이나 스킬을 선택하세요.'); return; }
      board.rowLimits[row]++;
      board.growth++;
      paint();
    } else if (action === 'fuse' && editable()) {
      const match = fusionMatches(board)[0];
      if (match && fuse(board, match)) {
        if (drawer) closeDrawer();
        saved = saveRaidProgress(board.revealed);
        pick = undefined;
        notify(`융합 성공 · ${skillFor(match.id).name}`);
        if (audio.sound()) playCue('level');
        paint();
      }
    } else {
      const result = skillIds.find((id) => action === `reward-${id}`);
      const purchase = starterSkills.find((id) => action === `buy-${id}`);
      const favorite = fusionIds.find((id) => action === `favorite-${id}`);
      const auto = fusionIds.find((id) => action === `auto-${id}`);
      if (result && claimRaidReward(board, result)) {
        notify(`${skillFor(result).name} 획득`);
        paint();
      } else if (purchase && run?.phase === 'won-room' && run.gold >= raidConfig.shopPrice) {
        run.gold -= raidConfig.shopPrice;
        board.stock[purchase] = (board.stock[purchase] ?? 0) + 1;
        paint();
        renderDrawer();
        get('drawer-notice').textContent = `${skillFor(purchase).name} 구입`;
      } else if (favorite) {
        saved = saveRaidProgress(board.revealed, false, favorite);
        renderDrawer();
      } else if (auto && editable() && saved.discovered.includes(auto)) {
        if (autoFuse(board, auto)) {
          closeDrawer();
          notify(`융합 성공 · ${skillFor(auto).name}`);
          paint();
        } else get('drawer-notice').textContent = '같은 행의 인접 칸, 재료와 SP를 확인하세요.';
      }
    }
  });

  root.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.id !== 'dungeon-volume') return;
    audio.previewVolume(target.valueAsNumber);
    get('volume-value').textContent = `${target.value}%`;
  });
  root.addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement && event.target.id === 'dungeon-volume') audio.saveVolume();
  });

  function cancelDrag() {
    const active = dragged;
    if (!active) return;
    dragged = undefined;
    active.target?.removeAttribute('data-drop');
    get('drag').hidden = true;
    if (root.hasPointerCapture(active.pointerId)) root.releasePointerCapture(active.pointerId);
  }

  function dropTarget(event: PointerEvent, selection: Pick) {
    const slot = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.raid-slot');
    return slot?.dataset.raid?.startsWith('crew' in selection ? 'crew-slot-' : 'skill-slot-') ? slot : undefined;
  }

  root.addEventListener('pointerdown', (event) => {
    const source = (event.target as Element).closest<HTMLButtonElement>('button[data-drag-crew], button[data-drag-skill]');
    if (!editable() || drawer || !source || source.disabled || !event.isPrimary || event.button !== 0) return;
    const crew = crewIds.find((id) => id === source.dataset.dragCrew);
    const skill = skillIds.find((id) => id === source.dataset.dragSkill);
    const slot = source.dataset.from === undefined ? undefined : Number(source.dataset.from);
    const selection = crew ? { crew } : skill ? { skill, slot } : undefined;
    if (selection) dragged = {
      selection, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      fromTray: Boolean(source.closest('.raid-tray')), active: false,
    };
  });
  root.addEventListener('pointermove', (event) => {
    const drag = dragged;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const ghost = get('drag');
    if (!drag.active) {
      const dx = Math.abs(event.clientX - drag.startX);
      const dy = Math.abs(event.clientY - drag.startY);
      if (Math.hypot(dx, dy) < 7 || (event.pointerType === 'touch' && drag.fromTray && dx > dy)) return;
      const { selection } = drag;
      ghost.innerHTML = 'crew' in selection ? heroPortrait(selection.crew, true) : skillIcon(selection.skill);
      ghost.hidden = false;
      drag.active = true;
      root.setPointerCapture(event.pointerId);
    }
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
    const slot = dropTarget(event, drag.selection);
    if (slot !== drag.target) {
      drag.target?.removeAttribute('data-drop');
      drag.target = slot;
      slot?.setAttribute('data-drop', 'true');
    }
  });
  root.addEventListener('pointerup', (event) => {
    const gesture = dragged;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const action = gesture.active ? dropTarget(event, gesture.selection)?.dataset.raid : undefined;
    cancelDrag();
    if (action) place(gesture.selection, action);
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
      void loadDungeonArt().then(() => { if (run && !root.hidden && !editable()) paintBattle(); });
    },
    hide() {
      stop();
      cancelDrag();
      resize.disconnect();
      field.clear();
      animator.clear();
      run = undefined;
      drawer = undefined;
      drawerTrigger = undefined;
      dragged = undefined;
      pick = undefined;
    },
    handleKey(event: KeyboardEvent) {
      if (event.key === 'Tab' && drawer) {
        const dialog = get('drawer');
        const controls = menuControls(dialog);
        if (controls.length && document.activeElement === controls[event.shiftKey ? 0 : controls.length - 1]) {
          event.preventDefault();
          controls[event.shiftKey ? controls.length - 1 : 0].focus();
          return true;
        }
      }
      if (event.key !== 'Escape' || event.repeat) return false;
      if (drawer) closeDrawer();
      else if (run?.phase === 'fighting') pause();
      else if (pick) {
        pick = undefined;
        paint();
      } else {
        (get('leave') as HTMLButtonElement).click();
      }
      event.preventDefault();
      return true;
    },
  };
}
