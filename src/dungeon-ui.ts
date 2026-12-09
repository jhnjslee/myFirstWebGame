import { battleLayers, loadDungeonArt } from './dungeon-arena';
import { heroPortrait } from './dungeon-hero-art';
import { createHeroAnimator } from './dungeon-hero-motion';
import { hudButton, partyHudMarkup, rewardCards, updatePartyHud } from './dungeon-hud-view';
import { activeDepth, crewCard, crewDetail, floorMarkup, jobMark, previewSkillSP, raidButton, skillCard, skillDetail, skillHint, skillIcon, type Pick } from './dungeon-raid-view';
import { dungeonProjection, setDungeonProjection } from './dungeon-projection';
import { dungeonSceneFor } from './dungeon-scenes';
import { createWaveView } from './dungeon-wave-view';
import { crewIds, dungeonName, rooms, type CrewId } from './game/dungeon/chapter';
import { autoFuse, autoPlaceSkills, availableSkill, boardIssue, claimRaidReward, createRaidBoard, crewInRow, depthOf, fuse, fusionIds, fusionMatches, ingredientsFor, jobs,
  putCrew, putSkill, raidConfig, rowSP, skillFor, skillIds, slotIssue, starterSkills, type RaidSkill } from './game/dungeon/raid-board';
import { readRaidProgress, saveRaidProgress } from './game/dungeon/raid-progress';
import { advanceRoom, createRaidRun, dungeonTick, dungeonStepSeconds, endDungeon, enterRoom, mayReorganize,
  moveRaidFighter, nextWave, type DungeonRun } from './game/dungeon/run';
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
const skillDrawer = (drawer: Drawer | undefined) => drawer === 'pack' || drawer === 'book' || drawer === 'favorites';

export function mountDungeon(root: HTMLElement, audio: DungeonAudio) {
  const animator = createHeroAnimator();
  const field = createWaveView();
  const get = (id: string) => root.querySelector<HTMLElement>(`#dungeon-${id}`)!;
  let saved = readRaidProgress();
  let board = createRaidBoard();
  let run: DungeonRun | undefined;
  let launchPreview: DungeonRun | undefined;
  let launchFormation = '';
  let pick: Pick | undefined;
  let dragged: Drag | undefined;
  let detailCrew: CrewId = 'captain';
  let detailSkill: RaidSkill | undefined;
  let drawerSkill: RaidSkill | undefined;
  let tray: 'crew' | 'skills' = 'crew';
  let drawer: Drawer | undefined;
  let drawerTrigger: HTMLElement | undefined;
  let drawerSlot: number | undefined;
  let filter: CrewId | undefined;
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
  const resize = new ResizeObserver(() => {
    if (root.hidden) return;
    updateProjection();
    if (run?.phase === 'fighting') field.paintEffects(get('spells') as HTMLCanvasElement, run, projection, true);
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
          <div id="dungeon-floor" class="raid-floor" aria-label="진형 및 공용 스킬 보드"></div>
        </div>
      </div>
      <header class="raid-header">
        <div class="raid-heading"><small id="dungeon-mode"></small><h1 id="dungeon-title" tabindex="-1"></h1></div>
        <div id="dungeon-wave" class="raid-wave"><span id="dungeon-progress"></span>
          <progress id="dungeon-meter" aria-label="웨이브 처치 진행도"></progress><span id="dungeon-remaining"></span></div>
        <div class="raid-actions">
          <span id="dungeon-gold"></span>
          ${hudButton('speed', '전투 속도 1배', '×1', 'id="dungeon-speed" data-icon-only')}
          ${hudButton('pause', '일시정지', 'Ⅱ', 'id="dungeon-pause" aria-keyshortcuts="Escape"')}
          ${hudButton('pack', '스킬 조합', '✧', 'id="dungeon-pack" aria-haspopup="dialog"')}
          ${hudButton('map', '지도', '◇')}
          ${hudButton('book', '스킬북', '▤', 'id="dungeon-book"')}
          ${hudButton('audio', '음악', '♪', 'aria-haspopup="dialog"')}
          ${hudButton('leave', '갑판', '‹', 'id="dungeon-leave"')}<button type="button" data-page="home" hidden>갑판으로</button>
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
  const dockedDrawer = () => editable() && skillDrawer(drawer);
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
    if (!run) return raidButton('embark', '준비 완료', 'class="raid-primary"');
    if (board.reward.length) return raidButton('reward-open', '전리품 선택', 'class="raid-primary"');
    if (run.phase === 'between-waves') return raidButton('next-wave', '다음 웨이브', 'class="raid-primary"');
    if (run.phase === 'won-room') return raidButton('next-room', '다음 방', `class="raid-primary" ${board.reward.length ? 'disabled' : ''}`);
    const room = rooms[run.room];
    const label = { combat: '전투 시작', event: '감방 조사', rest: '휴식', treasure: '상자 열기' }[room.kind];
    return `${room.kind === 'event' ? raidButton('skip', '지나가기') : ''}${raidButton('enter', label, 'class="raid-primary"')}`;
  }

  const downCrew = () => run?.party.filter(({ hp }) => hp <= 0).map(({ crew }) => crew) ?? [];

  function paintFloor(highlight = pick) {
    const holder = document.createElement('template');
    const row = !highlight && drawerSlot !== undefined ? depthOf(drawerSlot, 3) : activeDepth(highlight, board);
    holder.innerHTML = floorMarkup(board, highlight, row, downCrew());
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
    const fusible = fusionMatches(board);
    const cards = tray === 'crew'
      ? crewIds.map((id) => crewCard(id, Boolean(pick && 'crew' in pick && pick.crew === id), board.formation.includes(id), Boolean(run && !board.formation.includes(id)))).join('')
      : skillIds.filter((id) => board.stock[id]).map((id) => skillCard(board, id, Boolean(pick && 'skill' in pick && pick.skill === id))).join('');
    const detail = tray === 'crew' || !detailSkill ? crewDetail(detailCrew) : skillDetail(detailSkill);
    host.innerHTML = `<div class="raid-prep">
      <div class="raid-tabs" aria-label="편성 도구">
        ${raidButton('tray-crew', '선원', `aria-pressed="${tray === 'crew'}"`)}
        ${raidButton('tray-skills', '스킬', `aria-pressed="${tray === 'skills'}"`)}
      </div>
      <div class="raid-tray" aria-label="${tray === 'crew' ? '선원 선택' : '보유 스킬'}">${cards}</div>
      <div id="dungeon-detail" class="raid-detail">${detail}<small id="dungeon-placement-preview"></small></div>
      <div class="raid-prep-actions">
        ${!run && pick && 'crew' in pick && board.formation.includes(pick.crew) ? raidButton('remove-crew', '출전 해제') : ''}
        ${pick && 'skill' in pick && pick.slot !== undefined ? raidButton('remove-skill', '제거') : ''}
        ${autoPlaceButton()}
        ${fusible.length ? raidButton('fuse', saved.discovered.includes(fusible[0].id) ? skillFor(fusible[0].id).name + ' 융합' : '융합 가능', 'class="raid-fuse"') : ''}
        ${run?.phase === 'won-room' ? raidButton('shop', '보급') : ''}
        ${board.xp >= (board.growth + 1) * raidConfig.xpPerGrowth ? raidButton('grow', '행 SP +1', 'title="선택한 행의 SP 한도를 높입니다"') : ''}
        ${prepAction()}
      </div>
    </div>`;
  }

  function paintHeader() {
    const room = run ? rooms[run.room] : undefined;
    const fighting = run?.phase === 'fighting';
    get('mode').textContent = run ? `${run.room + 1}/${rooms.length}${fighting ? ' · 교전' : finished(run) ? ' · 결과' : ' · 정비'}` : '해적선 최하층 · 출항 준비';
    get('title').textContent = room?.name ?? dungeonName;
    get('wave').hidden = !fighting;
    get('speed').hidden = !fighting;
    get('pause').hidden = !fighting;
    get('pack').hidden = !editable();
    get('book').hidden = !saved.discovered.length && !editable();
    setHudAction('speed', `전투 속도 ${speed}배`, `×${speed}`);
    setHudAction('pause', paused ? '계속' : '일시정지', paused ? '▶' : 'Ⅱ');
    get('gold').textContent = run ? `◆ ${run.gold}` : '';
    setHudAction('leave', run && !finished(run) ? '퇴각' : '갑판', '‹');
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
    button.querySelector('.raid-hud-glyph')!.textContent = glyph;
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
    if (display.phase === 'fighting') field.update(get('enemies'), spells, display, scene, projection, true);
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
    const showingFloor = editable() && !rewardOpen;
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
    paintReward(rewardOpen);
    if (dockedDrawer()) renderDrawer();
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

  function renderDrawer(resetScroll = false) {
    if (!drawer) return;
    const host = get('drawer');
    const docked = dockedDrawer();
    const preserveScroll = !resetScroll && host.dataset.panel === drawer;
    const previousScroll = preserveScroll ? host.querySelector('.raid-drawer-body')?.scrollTop ?? 0 : 0;
    const skillScroll = preserveScroll ? host.querySelector('.raid-workbench-skills')?.scrollLeft ?? 0 : 0;
    const slot = drawerSlot;
    const equipped = slot === undefined ? null : board.skills[slot];
    const labels = { pack: slot === undefined ? '스킬 조합' : '보유 스킬', book: '스킬북', favorites: '즐겨찾기', map: '던전 지도', shop: '보급 상점', audio: '배경음악' };
    const tabs = drawer === 'map' || drawer === 'shop' || drawer === 'audio' ? '' : (['pack', 'book', 'favorites'] as const).map((id) =>
      raidButton(id, labels[id], `aria-pressed="${id === drawer}"`)).join('');
    let content = '';
    let dockControls = '';
    if (drawer === 'pack') {
      const visible = skillIds.filter((id) => board.stock[id] && (!filter || filter === skillFor(id).crew));
      const selected = drawerSkill && visible.includes(drawerSkill) ? drawerSkill : visible[0];
      const actions = selected && editable() ? skillDrawerActions(selected, slot) : undefined;
      if (actions) dockControls = `<footer class="raid-dock-controls">${actions.controls}</footer>`;
      content = `<div class="raid-workbench">
        <div>
          <div class="raid-filters" aria-label="직업 필터">${raidButton('filter-all', '전체', `aria-pressed="${!filter}"`)}
          ${crewIds.map((crew) => raidButton(`filter-${crew}`, `${jobMark(crew)} ${jobs[crew].job}`, `data-job="${crew}" aria-pressed="${filter === crew}"`)).join('')}</div>
          <div class="raid-workbench-skills">${visible.map((id) => raidButton(`inspect-${id}`,
            `${skillIcon(id)}<span><strong>${skillFor(id).name}</strong><small>${skillFor(id).sp} SP · ${availableSkill(board, id)}장</small></span>`,
            `class="raid-card" data-job="${skillFor(id).crew}" aria-pressed="${id === selected}"`)).join('')}</div>
        </div>
        <aside class="raid-workbench-detail" aria-label="선택한 스킬">
          ${selected ? `<div class="raid-workbench-preview">${skillIcon(selected)}<div>${skillDetail(selected)}</div></div>
            ${actions?.info ?? ''}`
            : '<p>이 직업의 보유 스킬이 없습니다.</p>'}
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
      content = `<div class="raid-catalog">${candidates.map((id) => `<article data-job="${skillFor(id).crew}">${skillIcon(id)}<div>${skillDetail(id)}</div>
        ${raidButton(`buy-${id}`, `◆ ${raidConfig.shopPrice}`, (run?.gold ?? 0) < raidConfig.shopPrice ? 'disabled' : '')}</article>`).join('')}</div>`;
    } else {
      const visible = drawer === 'book' ? saved.discovered : saved.favorites;
      content = visible.length ? `<div class="raid-catalog">${visible.map((id) => {
        const fusion = fusionIds.find((entry) => entry === id);
        const recipe = fusion ? '<small>' + ingredientsFor(fusion).map((entry) => skillFor(entry).name).join(' + ') + ' · 같은 행 인접</small>' : '';
        const controls = fusion ? `${raidButton(`favorite-${id}`, saved.favorites.includes(fusion) ? '★' : '☆', `aria-label="${skillFor(id).name} 즐겨찾기" aria-pressed="${saved.favorites.includes(fusion)}"`)}
          ${editable() ? raidButton(`auto-${id}`, '자동 융합') : ''}` : '';
        return `<article data-job="${skillFor(id).crew}">${skillIcon(id)}<div>${skillDetail(id)}${recipe}</div>${controls}</article>`;
      }).join('')}</div>` : `<p>${drawer === 'book' ? '전투에서 스킬을 쓰거나 융합하면 스킬북에 기록됩니다.' : '스킬북의 융합 기록을 즐겨찾기에 등록할 수 있습니다.'}</p>`;
    }
    host.dataset.panel = drawer;
    host.dataset.docked = String(docked);
    const slotSummary = slot === undefined ? '' : `<div class="raid-slot-summary">
      <strong>${depthOf(slot, 3) + 1}행 · ${slot % 3 + 1}번 칸</strong>
      <span>${equipped ? `${skillIcon(equipped)} ${skillFor(equipped).name} 장착 중` : '빈 스킬 칸'}</span>
      <small>행 SP ${rowSP(board, depthOf(slot, 3))}/${board.rowLimits[depthOf(slot, 3)]}</small></div>`;
    const title = slot === undefined ? labels[drawer] : '스킬 편성';
    host.innerHTML = `<div class="raid-drawer-inner"><header><h2 id="dungeon-drawer-title">${title}</h2>
      <div class="raid-actions">${tabs}${raidButton('close', docked ? '×' : '닫기', 'aria-label="닫기"')}</div></header>
      ${slotSummary}<p id="dungeon-drawer-notice" class="raid-drawer-notice" role="status"></p><div class="raid-drawer-body">${content}</div>${dockControls}</div>`;
    host.querySelector('.raid-drawer-body')!.scrollTop = previousScroll;
    const list = host.querySelector('.raid-workbench-skills');
    if (list) list.scrollLeft = skillScroll;
  }

  function skillDrawerActions(id: RaidSkill, slot: number | undefined) {
    const enabled = availableSkill(board, id) > 0;
    if (slot === undefined) return { info: '', controls: raidButton(`skill-${id}`, '보드에 배치', `class="raid-primary" ${enabled ? '' : 'disabled'}`) };
    const row = depthOf(slot, 3);
    const usesSkill = crewInRow(board, skillFor(id).crew, row);
    const userHint = usesSkill ? '' : '<small class="raid-slot-warning">이 행에 사용할 선원이 없습니다.</small>';
    if (board.skills[slot] === id) return { info: userHint, controls: `<div class="raid-slot-controls">
      ${raidButton('move-equipped', '다른 칸으로 이동')}${raidButton('remove-skill', '장착 해제')}
    </div>` };
    const blocked = !enabled ? '남은 카드가 없습니다.' : slotIssue(board, id, slot);
    const nextSP = previewSkillSP(board, id, slot)[row];
    const label = board.skills[slot] ? '이 스킬로 교체' : '이 칸에 장착';
    return {
      info: `<small class="raid-slot-budget">행 SP ${rowSP(board, row)} → ${nextSP}/${board.rowLimits[row]}</small>
        ${blocked ? `<small class="raid-slot-warning">${blocked}</small>` : userHint}`,
      controls: raidButton(`equip-${id}`, label, `class="raid-primary" ${blocked ? 'disabled' : ''}`),
    };
  }

  function openDrawer(next: Drawer, trigger: HTMLElement, slot?: number) {
    const dialog = get('drawer') as HTMLDialogElement;
    const fromTab = dialog.contains(trigger);
    const hadSlot = drawerSlot !== undefined;
    if (!fromTab) {
      drawerTrigger = trigger;
      drawerSlot = slot;
    }
    if (slot !== undefined) {
      const available = skillIds.filter((id) => availableSkill(board, id) > 0 && !slotIssue(board, id, slot));
      drawerSkill = board.skills[slot]
        ?? available.find((id) => crewInRow(board, skillFor(id).crew, depthOf(slot, 3)))
        ?? available[0];
      filter = undefined;
    }
    drawer = next;
    const docked = dockedDrawer();
    if (dialog.open && dialog.matches(':modal') === docked) dialog.close();
    renderDrawer(!fromTab);
    if (!dialog.open) {
      if (docked) dialog.show();
      else dialog.showModal();
    }
    if ((docked || hadSlot) && !get('floor').hidden) paintFloor();
    dialog.querySelector<HTMLButtonElement>(`[data-raid="${fromTab ? next : 'close'}"]`)?.focus({ preventScroll: true });
  }

  function closeDrawer() {
    const triggerAction = drawerTrigger?.dataset.raid;
    const highlightRow = drawerSlot !== undefined;
    drawer = undefined;
    drawerSlot = undefined;
    (get('drawer') as HTMLDialogElement).close();
    drawerTrigger = undefined;
    if (highlightRow && editable() && !get('floor').hidden) paintFloor();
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
      if (found) notify(`스킬 발견 · ${found}`, 'discovery');
    }
    if (audio.sound()) {
      playEnemyHits(hits);
      if (phase === 'cleared') playCue('clear');
      else if (phase === 'defeat') playCue('defeat');
      else if (phase !== 'fighting') playCue('wave');
      else if (found) playCue('discovery');
    }
    if (phase !== 'fighting') {
      if (phase === 'between-waves') notify('웨이브 격퇴 · 정비', 'wave');
      paint();
      stop();
      return;
    }
    paintScene();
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
      if (issue) {
        if (drawerSlot === slot) get('drawer-notice').textContent = issue;
        else notify(issue);
        return;
      }
      if (drawerSlot === slot) {
        closeDrawer();
        tray = 'skills';
      }
      detailSkill = selection.skill;
      notify(crewInRow(board, skillFor(selection.skill).crew, depthOf(slot, 3))
        ? '' : '같은 행에 사용자가 없어 이 스킬은 발동하지 않습니다.');
    } else return;
    pick = undefined;
    paint();
    root.querySelector<HTMLButtonElement>(`[data-raid="${action}"]`)?.focus({ preventScroll: true });
  }

  function reset() {
    cancelDrag();
    stop();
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
    const equip = drawerSlot === undefined ? undefined : skillIds.find((id) => action === `equip-${id}`);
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
    } else if (equip && drawerSlot !== undefined && drawer === 'pack' && editable()) {
      place({ skill: equip }, `skill-slot-${drawerSlot}`);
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
      const current = board.formation[Number(action.slice(10))];
      if (current) {
        pick = { crew: current };
        detailCrew = current;
        tray = 'crew';
      }
      paint();
    } else if (action === 'remove-crew' && !run && pick && 'crew' in pick) {
      board.formation[board.formation.indexOf(pick.crew)] = null;
      pick = undefined;
      paint();
    } else if (action === 'move-equipped' && editable() && drawerSlot !== undefined) {
      const slot = drawerSlot;
      const id = board.skills[slot];
      if (!id) return;
      closeDrawer();
      tray = 'skills';
      pick = { skill: id, slot };
      detailSkill = id;
      paint();
    } else if (action === 'remove-skill' && editable()) {
      const slot = drawerSlot ?? (pick && 'skill' in pick ? pick.slot : undefined);
      if (slot === undefined) return;
      if (drawerSlot !== undefined) closeDrawer();
      board.skills[slot] = null;
      pick = undefined;
      paint();
    } else if (action === 'auto-place' && editable()) {
      const placed = autoPlaceSkills(board, downCrew());
      if (!placed.length) {
        const message = boardIssue(board) || '빈 칸에 배치할 수 있는 스킬이 없습니다.';
        if (drawer) get('drawer-notice').textContent = message;
        else notify(message);
        return;
      }
      if (drawer) closeDrawer();
      pick = undefined;
      tray = 'skills';
      detailSkill = placed[0];
      notify(`스킬 ${placed.length}개 자동 배치`);
      paint();
    } else if (action === 'tray-crew' || action === 'tray-skills') {
      tray = action === 'tray-crew' ? 'crew' : 'skills';
      pick = undefined;
      paint();
    } else if (action === 'pack' || action === 'book' || action === 'favorites' || action === 'map' || action === 'shop' || action === 'audio') {
      openDrawer(action, button);
    } else if (action === 'close') {
      closeDrawer();
    } else if (action === 'reward-later') {
      deferReward();
    } else if (action === 'reward-open' && board.reward.length) {
      rewardDeferred = false;
      paint();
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
      get('drawer').querySelector<HTMLElement>(`[data-raid="${action}"]`)?.focus();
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
      if (drawer) closeDrawer();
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
      if (drawer) closeDrawer();
      advanceRoom(run);
      rewardDeferred = false;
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
        detailSkill = match.id;
        tray = 'skills';
        notify(`융합 성공 · ${skillFor(match.id).name}`, 'fusion');
        if (audio.sound()) playCue('fusion');
        paint();
      }
    } else {
      const result = skillIds.find((id) => action === `reward-${id}`);
      const purchase = starterSkills.find((id) => action === `buy-${id}`);
      const favorite = fusionIds.find((id) => action === `favorite-${id}`);
      const auto = fusionIds.find((id) => action === `auto-${id}`);
      if (result && claimRaidReward(board, result)) {
        rewardDeferred = false;
        notify(`${skillFor(result).name} 획득`, 'reward');
        if (audio.sound()) playCue('reward');
        paint();
        root.querySelector<HTMLButtonElement>('[data-raid="next-room"], [data-raid="restart"]')?.focus();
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
          detailSkill = auto;
          tray = 'skills';
          notify(`융합 성공 · ${skillFor(auto).name}`, 'fusion');
          if (audio.sound()) playCue('fusion');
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

  function showPlacementHint(target: Element | null) {
    const hint = get('placement-preview');
    if (hint) hint.textContent = target?.closest<HTMLElement>('.raid-slot')?.dataset.preview ?? '';
  }
  for (const type of ['pointerover', 'focusin'] as const) {
    root.addEventListener(type, (event) => showPlacementHint(event.target as Element));
  }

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
      paintFloor(selection);
    }
    ghost.style.left = `${event.clientX}px`;
    ghost.style.top = `${event.clientY}px`;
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
      void loadDungeonArt().then(() => { if (run && !root.hidden && run.phase === 'fighting') paintScene(); });
    },
    hide() {
      stop();
      window.clearTimeout(noticeTimer);
      cancelDrag();
      resize.disconnect();
      field.clear();
      animator.clear();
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
      if (reward.open) deferReward();
      else if (drawer) closeDrawer();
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
