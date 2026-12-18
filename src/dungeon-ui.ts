import './dungeon-cinema.css';
import { paintSkillLights } from './dungeon-cinematic';
import { preparePirateSliders } from './pirate-ui';
import { battleLayers, dungeonFieldMarkup, loadDungeonArt } from './dungeon-arena';
import { boxCenter, createCardEffects } from './dungeon-card-view';
import { createCombatFeedback } from './dungeon-combat-feedback';
import { contextMarkup, growthMarkup, iconButton, rosterMarkup, routeMarkup, slotKey, updateVitals, utilityMarkup,
  type ExpeditionSelection } from './dungeon-expedition-view';
import { dungeonFeel, readDungeonFeel, saveDungeonFeel } from './dungeon-feel';
import { createHeroAnimator } from './dungeon-hero-motion';
import { pixelIcon } from './dungeon-icons';
import { stagingX, dungeonPointStyle, dungeonProjection, followDungeonParty, projectDungeonPoint, setDungeonProjection, zoomDungeonProjection } from './dungeon-projection';
import { raidButton } from './dungeon-raid-view';
import { dungeonSceneFor } from './dungeon-scenes';
import { createChapterField, easePassage, passageMs } from './dungeon-chapter-field';
import { createDungeonSound, type DungeonCue } from './dungeon-sound';
import { defaultDungeonVfx, vfxRanges, vfxValue } from './dungeon-vfx-settings';
import { createWaveView } from './dungeon-wave-view';
import { crewIds, dungeonName, rooms, type CrewId } from './game/dungeon/chapter';
import { equippedCard, equipIssue, type LoadoutSlot } from './game/dungeon/expedition-build';
import { nextSpawnTick } from './game/dungeon/expedition-combat';
import { cardFor, isExpeditionCard, type CardId } from './game/dungeon/expedition-cards';
import { readExpeditionGrowth, writeExpeditionGrowth } from './game/dungeon/expedition-growth';
import { advanceExpedition, buyExpeditionCard, canOrganize, claimExpeditionCard, createExpedition, done, drawExpeditionCard,
  enterExpeditionRoom, equipExpeditionCard, expeditionStep, growCrew, nextExpeditionWave, rallyPoint, readyExpedition,
  reinforceExpeditionCard, restoreExpedition, roomWaves, setCrew, tickExpedition } from './game/dungeon/expedition';
import { readExpeditionProfile, recordVoyage, registerBuild, writeExpeditionProfile } from './game/dungeon/expedition-profile';
import './dungeon.css';

interface DungeonAudio {
  sync(): void;
  exit(): void;
  sound(): boolean;
  volume(): number;
  setSound(value: boolean): void;
  bgmEnabled(): boolean;
  setBgmEnabled(enabled: boolean): void;
  previewVolume(value: number): void;
  saveVolume(): void;
}
const stepMs = expeditionStep * 1000;
const phaseNames = { launch: '출항 준비', prepare: '정비', fighting: '교전', 'between-waves': '웨이브 정비',
  'won-room': '구역 돌파', cleared: '던전 완료', defeat: '전투 패배', retreated: '철수' };
const timeLabel = (ticks: number) => {
  const seconds = Math.floor(ticks * expeditionStep);
  return [Math.floor(seconds / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':');
};
const parseSlot = (name: string): LoadoutSlot | undefined => {
  const [kind, value] = name.split('-');
  if ((kind === 'base' || kind === 'link' || kind === 'trait') && /^[0-2]$/.test(value)) return { kind, index: Number(value) };
};

export function mountDungeon(root: HTMLElement, audio: DungeonAudio) {
  const animator = createHeroAnimator();
  const field = createWaveView();
  const cardEffects = createCardEffects(root);
  const sound = createDungeonSound();
  const feel = readDungeonFeel();
  const cue = (event: DungeonCue) => { if (audio.sound()) sound.play(event); };
  const vfx = { ...defaultDungeonVfx, actorScale: feel.actorScale, cameraZoom: feel.cameraZoom };
  const feedback = createCombatFeedback(root, feel, vfx, cue);
  const member = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#dungeon-${id}`)!;
  const text = (id: string, value: string) => { const node = member(id); if (node.textContent !== value) node.textContent = value; };
  const dialog = () => member<HTMLDialogElement>('dialog');
  let run = createExpedition();
  let voyageId: string | undefined;
  let voyageRevision = 0;
  let selection: ExpeditionSelection = {};
  let active = false;
  let paused = false;
  let speed = 1;
  let camera = 0;
  let viewportWidth = 1, viewportHeight = 1;
  let stepOrigin: number | undefined;
  let dripAt = 0;
  let scrollExtent = 1;
  let diagnostics: ReturnType<typeof import('./dungeon-debug').createDiagnostics> | undefined;
  let frame = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let announcement = 0;
  let musicState = '';
  let dragCard: CardId | undefined;
  let projection = dungeonProjection(1, 1, 16, 9);
  let backdrop: ReturnType<typeof createChapterField>;
  let passage: { progress: number; boarding: boolean; started?: number } | undefined;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const music = () => {
    if (!active || done(run)) return { track: 'menu' as const, paused: false };
    return { track: run.enemies.some(({ kind }) => kind === 'jailer') ? 'guardCaptain' as const : 'battle' as const, paused };
  };

  function syncMusic() {
    const value = music();
    const next = `${value.track}:${value.paused}`;
    if (musicState !== next) { musicState = next; audio.sync(); }
  }

  const scene = () => dungeonSceneFor(run.room);

  function resizeField() {
    const arena = member('arena');
    if (!arena.clientWidth || !arena.clientHeight) return;
    const { width, height } = scene().backdrop;
    viewportWidth = arena.clientWidth;
    viewportHeight = arena.clientHeight;
    scrollExtent = Math.max(1, arena.clientHeight * width / height - viewportWidth);
    projection = zoomDungeonProjection(dungeonProjection(arena.clientWidth, arena.clientHeight, width, height, scene().floor), vfx.cameraZoom);
    arena.style.setProperty('--map-zoom', String(Math.max(1, vfx.cameraZoom)));
    setDungeonProjection(arena, projection);
  }

  const resize = new ResizeObserver(() => { if (active) { resizeField(); paintField(); } });

  function shell() {
    root.innerHTML = `<div class="raid-shell expedition-shell">
      ${dungeonFieldMarkup(scene())}
      <header class="exp-hud">
        <div class="exp-title">${pixelIcon('wheel')}<div><small id="dungeon-mode"></small><h1 id="dungeon-title" tabindex="-1">${dungeonName}</h1></div></div>
        <div class="exp-progress"><strong id="dungeon-room"></strong><div id="dungeon-route"></div></div>
        <div class="exp-hud-tools">
          <span class="exp-chip" id="dungeon-wave-chip">${pixelIcon('sword')}<b id="dungeon-wave"></b></span>
          <span class="exp-chip exp-clock" aria-label="플레이 시간">${pixelIcon('rest')}<b id="dungeon-time"></b></span>
          <span class="exp-chip" aria-label="금화">${pixelIcon('gold')}<b id="dungeon-gold"></b></span>
          ${raidButton('speed', '×1', 'class="exp-icon" id="dungeon-speed" aria-label="전투 속도" hidden')}
          ${iconButton('pause', '일시정지', 'pause', 'id="dungeon-pause" hidden')}
          ${iconButton('settings', '설정', 'menu', 'aria-haspopup="dialog"')}
        </div>
      </header>
      <aside id="dungeon-roster" class="exp-roster" aria-label="출전 선원"></aside>
      <aside id="dungeon-context" class="exp-context" aria-label="선원 편성" hidden></aside>
      <aside id="dungeon-utility" class="exp-utility" aria-label="던전 정보" hidden></aside>
      <p id="dungeon-notice" class="exp-notice" role="status"></p>
      <footer id="dungeon-actions" class="exp-actions"></footer>
      <dialog id="dungeon-dialog" class="exp-dialog" aria-label="던전 메뉴"></dialog>
    </div>`;
    dialog().addEventListener('close', () => { if (active && dialog().dataset.mode === 'settings') audio.saveVolume(); });
    backdrop = createChapterField(member('backdrop'));
    resize.observe(member('arena'));
    resizeField();
  }

  function notice(value: string) {
    window.clearTimeout(announcement);
    text('notice', value);
    announcement = window.setTimeout(() => text('notice', ''), 2600);
  }

  const combat = () => run.phase === 'fighting';
  const available = () => run.party.some(({ hp }) => hp > 0);
  const lastLivingX = () => Math.max(rallyPoint.x, ...run.party.filter(({ hp }) => hp > 0).map(({ x }) => x));

  function cameraTarget() {
    if (combat()) return followDungeonParty(run.party.filter(({ hp }) => hp > 0), camera, projection, viewportWidth);
    const context = member('context');
    const dock = context.hidden ? member('roster') : context;
    const dockEnd = (dock.offsetLeft + dock.offsetWidth - projection.left) / Math.max(1, projection.width);
    const living = run.party.filter(({ hp }) => hp > 0);
    const start = Math.min(lastLivingX(), ...living.map(({ x }) => x));
    const utility = member('utility');
    const rightLimit = utility.hidden ? 1 : (utility.offsetLeft - projection.left) / projection.width - .08;
    const span = lastLivingX() - start;
    const clearance = Math.min(.70, Math.max(dockEnd + .07, Math.min(context.hidden ? .41 : .54, rightLimit - span)));
    return start - clearance;
  }

  function paintField(combatStep = false, events = run.events, steps = 1) {
    if (!passage) {
      const target = cameraTarget();
      if (combat() && combatStep) camera += (target - camera) * (1 - .68 ** (scene().cinema ? steps : speed));
      else if (!combat() || !run.tick) camera = target;
    }
    const arena = member('arena');
    const pan = Math.max(0, Math.min(100, (camera - rallyPoint.x + .35) * projection.width / Math.max(1, vfx.cameraZoom) / scrollExtent * 100));
    const progress = passage ? easePassage(passage.progress) : 0;
    const cinema = scene().cinema;
    const torches = backdrop.paint(run.room, passage ? pan + (100 - pan) * progress : pan, passage, {
      width: viewportWidth, height: viewportHeight, zoom: Math.max(1, vfx.cameraZoom),
      floorY: projection.top + projection.height * .865, travel: (camera + .36) * projection.width,
    });
    if (!cinema && arena.dataset.ambient) {
      delete arena.dataset.ambient;
      delete arena.dataset.lights;
      member('lights').replaceChildren();
    }
    if (cinema) {
      const quality = reduceMotion.matches ? 0 : feel.effects;
      const flashes = paintSkillLights(member('lights'), run, projection, camera, viewportWidth, quality);
      arena.dataset.lights = String((quality ? torches : 0) + flashes);
      arena.dataset.ambient = quality >= 65 ? 'full' : quality ? 'still' : 'off';
      if (combatStep) {
        const lead = run.party.find(hero => hero.crew === 'captain' && hero.hp && hero.walking);
        if (lead && stepOrigin !== undefined && Math.abs(lead.x - stepOrigin) >= .034) {
          cue('footstep');
          stepOrigin = lead.x;
        } else if (!lead || stepOrigin === undefined) stepOrigin = lead?.x;
        if (run.combatTicks >= dripAt) {
          cue('drip');
          dripAt = run.combatTicks + 83 + run.combatTicks % 57;
        }
      }
    }
    arena.style.setProperty('--stride-time', `${stepMs / speed}ms`);
    arena.dataset.selected = selection.crew ?? '';
    arena.dataset.follow = String(combat() && (combatStep || arena.dataset.follow === 'true'));
    const trail = passage ? passage.boarding ? progress * .85 : Math.sin(Math.PI * progress) * .23 : 0;
    const visual = battleLayers(run, scene(), camera - trail, vfx.actorScale, Boolean(passage));
    animator.update(member('units'), run, visual.heroes, 260 / speed, paused, feel.effects > 0, events);
    const shadows = member('shadows');
    if (shadows.dataset.roster !== run.party.map(hero => hero.crew).join()) {
      shadows.innerHTML = visual.layers.shadows;
      shadows.dataset.roster = run.party.map(hero => hero.crew).join();
    } else {
      visual.heroes.forEach((hero, i) => {
        const shadow = shadows.children[i] as HTMLElement;
        shadow.style.cssText = hero.position;
        shadow.dataset.defeated = String(!run.party[i].hp);
      });
    }
    const labels = member('feedback');
    if (labels.childElementCount || visual.layers.feedback) labels.innerHTML = visual.layers.feedback;
    if (combatStep) feedback.play(run, events, camera);
    field.update(member('enemies'), member<HTMLCanvasElement>('spells'), run, scene(), projection, feel.effects, camera, vfx, feedback.particles, events);
  }

  function hud() {
    const room = rooms[run.room];
    const waves = roomWaves(run.room);
    text('mode', passage ? passage.boarding ? '해적선 탑승' : '다음 구역 이동' : phaseNames[run.phase]);
    text('room', room.name);
    text('time', timeLabel(run.combatTicks));
    text('gold', String(run.gold));
    const wave = waves[run.wave];
    const secondsUntilArrival = wave && run.queue[run.spawned] ? Math.ceil((nextSpawnTick(run, wave) - run.tick) * expeditionStep) : 0;
    const waveStatus = run.spawned > 0 && !run.enemies.length && secondsUntilArrival > 0 ? `증원 ${secondsUntilArrival}초` : `남은 적 ${run.queue.length - run.defeated}`;
    text('wave', combat() ? `${run.wave + 1}/${waves.length} · ${waveStatus}` : waves.length ? `${run.wave + 1} / ${waves.length} 웨이브` : `${run.room + 1} / ${rooms.length}`);
    const waveTitle = waves.length ? `${run.wave + 1} / ${waves.length} 웨이브` : room.name;
    const chip = member('wave-chip');
    if (chip.title !== waveTitle) chip.title = waveTitle;
    const pause = member<HTMLButtonElement>('pause');
    if (pause.hidden !== !combat()) pause.hidden = member('speed').hidden = !combat();
    if (pause.dataset.paused !== String(paused)) {
      pause.dataset.paused = String(paused);
      pause.title = paused ? '계속' : '일시정지';
      pause.setAttribute('aria-label', pause.title);
      pause.innerHTML = pixelIcon(paused ? 'play' : 'pause');
    }
    text('speed', `×${speed}`);
  }

  function actions() {
    if (passage) { member('actions').replaceChildren(); return; }
    const disabled = available() ? '' : 'disabled';
    const progress = (id: string, label: string, attrs = '') =>
      raidButton(id, `${pixelIcon('arrow')} ${label}`, `class="raid-primary" ${attrs}`);
    let controls = '';
    if (run.phase === 'launch') controls = progress('ready', '준비 완료', disabled);
    else if (run.phase === 'prepare') {
      const room = rooms[run.room];
      const labels = { combat: '전투 시작', rest: '휴식', event: '조사', treasure: '상자 열기' };
      controls = (room.kind === 'event' ? raidButton('skip-event', '지나가기') : '') + progress('start', labels[room.kind], disabled);
    } else if (run.phase === 'between-waves') controls = progress('next-wave', '다음 웨이브', disabled);
    else if (run.phase === 'won-room') {
      controls = run.rewardPicks ? progress('view-reward', '보상 선택') :
        iconButton('shop', '보급 상점', 'bag') + progress('advance', run.room === rooms.length - 1 ? '해적선 탑승' : '다음 구역');
    } else if (done(run)) {
      controls = raidButton('exit', '갑판으로') + progress('restart', '다시 출항');
    } else if (paused) controls = progress('pause', '전투 계속');
    member('actions').innerHTML = (canOrganize(run) ? iconButton('route', '던전 항로', 'map') + iconButton('pack', '보유 카드', 'book') : '') + controls;
  }

  function panel(reveal = false) {
    const context = member('context');
    const utility = member('utility');
    const focus = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.dataset.raid : undefined;
    const slotsScroll = context.querySelector('.exp-build-slots')?.scrollTop ?? 0;
    const choicesScroll = context.querySelector('.exp-choice-body')?.scrollTop ?? 0;
    const utilityScroll = utility.querySelector('.raid-deck')?.scrollLeft ?? 0;
    const utilityBodyScroll = utility.querySelector('.exp-shop-body')?.scrollTop ?? 0;
    utility.hidden = !selection.utility || combat();
    utility.dataset.panel = selection.utility ?? '';
    const showContext = canOrganize(run) && utility.hidden && Boolean(selection.crew || selection.recruit !== undefined);
    context.hidden = !showContext;
    context.dataset.layout = selection.crew && selection.recruit === undefined ? 'build' : 'crew';
    context.innerHTML = showContext ? contextMarkup(run, selection, reveal) : '';
    const slots = context.querySelector('.exp-build-slots');
    const choices = context.querySelector('.exp-choice-body');
    if (slots) slots.scrollTop = slotsScroll;
    if (choices && !reveal) choices.scrollTop = choicesScroll;
    utility.innerHTML = utility.hidden ? '' : utilityMarkup(run, selection);
    const utilityDeck = utility.querySelector('.raid-deck');
    if (utilityDeck) utilityDeck.scrollLeft = utilityScroll;
    const utilityBody = utility.querySelector('.exp-shop-body');
    if (utilityBody) utilityBody.scrollTop = utilityBodyScroll;
    if (focus && document.activeElement === document.body) {
      const fallback = selection.slot && focus.startsWith('card-') && context.querySelector<HTMLElement>(`[data-build-slot="${slotKey(selection.slot)}"]`);
      (root.querySelector<HTMLElement>(`[data-raid="${focus}"]`) || fallback || undefined)?.focus({ preventScroll: true });
    }
  }

  function saveVoyage(discovered?: CrewId) {
    if (!voyageId || combat()) return;
    const profile = readExpeditionProfile();
    if (discovered) registerBuild(profile, run.builds[discovered], run.inventory, run.growth);
    if (!recordVoyage(profile, voyageId, voyageRevision, run)) {
      voyageId = undefined;
      notice('다른 탭의 최신 원정 기록이 유지됩니다.');
      return;
    }
    voyageRevision++;
    if (run.soulstoneDrop && run.rewardRevealed.length === 1) writeExpeditionGrowth(run.growth);
    if (!writeExpeditionProfile(profile)) notice('저장 공간 부족 · 현재 탭에서만 진행이 유지됩니다.');
    if (done(run)) voyageId = undefined;
  }

  function paint(reveal = false, persist = true, events = run.events) {
    root.dataset.theme = scene().cinema?.theme ?? '';
    root.dataset.phase = run.phase;
    member('roster').innerHTML = rosterMarkup(run, selection);
    member('route').innerHTML = routeMarkup(run.room);
    panel(reveal);
    hud();
    actions();
    paintField(false, events);
    syncMusic();
    if (persist) saveVoyage();
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = lastFrame = elapsed = 0;
  }

  function simulate(time: number) {
    frame = 0;
    if (!active || !combat() || paused) return;
    diagnostics?.update(run, projection, camera, feedback.particles.size(), time);
    elapsed += lastFrame ? Math.min(100, time - lastFrame) * speed : 0;
    lastFrame = time;
    const events: typeof run.events = [];
    let stepped = 0;
    while (combat() && elapsed >= stepMs) {
      const phase = tickExpedition(run);
      events.push(...run.events);
      stepped++;
      elapsed -= stepMs;
      if (phase !== 'fighting') break;
    }
    if (combat()) {
      if (stepped) {
        paintField(true, events, stepped);
        updateVitals(root, run);
        hud();
        syncMusic();
      }
      if (!stepped && (run.projectiles.length || run.zones.length || run.effects.length || feedback.particles.size())) {
        field.paintEffects(member<HTMLCanvasElement>('spells'), run, projection, feel.effects, camera, vfx, feedback.particles, elapsed / stepMs);
      }
      frame = requestAnimationFrame(simulate);
      return;
    }
    if (events.length) feedback.play(run, events, camera);
    stop();
    if (scene().cinema && run.phase !== 'defeat' && !reduceMotion.matches && feel.effects) {
      const banner = document.createElement('div');
      banner.className = 'cinema-intro';
      banner.textContent = run.phase === 'won-room' ? '구역 돌파' : '웨이브 완료';
      root.append(banner);
      banner.animate([{ opacity: 1 }, { opacity: 0 }], 850).onfinish = () => banner.remove();
    }
    if (run.phase === 'won-room') {
      writeExpeditionGrowth(run.growth);
      selection.utility = run.rewardPicks ? 'reward' : undefined;
      cue('treasure');
    } else cue(run.phase === 'defeat' ? 'loss' : 'waveEnd');
    paint(false, true, events);
  }

  function pause() {
    if (!combat()) return;
    paused = !paused;
    if (paused) { cancelAnimationFrame(frame); frame = lastFrame = 0; }
    else frame = requestAnimationFrame(simulate);
    hud();
    actions();
    paintField();
    syncMusic();
  }

  function begin(action: 'start' | 'skip-event' | 'next-wave') {
    const entered = action === 'next-wave' ? nextExpeditionWave(run) : enterExpeditionRoom(run, Math.random, action !== 'skip-event');
    if (!entered) return;
    selection = { utility: run.rewardPicks ? 'reward' : undefined };
    paused = false;
    feedback.reset();
    if (combat()) camera = cameraTarget();
    stepOrigin = undefined;
    paint();
    if (combat()) {
      cue('wave');
      frame = requestAnimationFrame(simulate);
    } else {
      writeExpeditionGrowth(run.growth);
      cue('treasure');
    }
  }

  function advanceChapter() {
    if (passage || run.phase !== 'won-room' || run.rewardPicks) return;
    selection = {};
    feedback.reset();
    const boarding = run.room === rooms.length - 1;
    passage = { progress: 0, boarding };
    panel();
    hud();
    actions();
    const move = (time: number) => {
      if (!active || !passage) return;
      passage.started ??= time;
      passage.progress = reduceMotion.matches ? 1 : Math.min(1, (time - passage.started) / passageMs);
      paintField();
      if (passage.progress < 1) { frame = requestAnimationFrame(move); return; }
      passage = undefined;
      frame = 0;
      if (!advanceExpedition(run)) { paint(); return; }
      resizeField();
      if (boarding) {
        paint();
        notice('자유항구를 떠나 해적선에 올랐습니다.');
      } else begin('start');
    };
    frame = requestAnimationFrame(move);
  }

  function reset(mode: 'new' | 'resume' = 'new') {
    stop();
    passage = undefined;
    animator.clear();
    field.clear();
    feedback.reset();
    cardEffects.skip();
    const growth = readExpeditionGrowth();
    const profile = readExpeditionProfile();
    if (mode === 'resume' && profile.active) {
      voyageId = profile.active.id;
      voyageRevision = profile.active.revision;
      run = restoreExpedition(profile.active.checkpoint, growth);
    } else {
      voyageId = crypto.randomUUID();
      voyageRevision = 0;
      run = createExpedition(growth, profile);
      // Replace the old checkpoint in a single write, including the new party.
      profile.active = undefined;
      if (recordVoyage(profile, voyageId, 0, run)) {
        voyageRevision = 1;
        if (!writeExpeditionProfile(profile)) notice('저장 실패 · 현재 탭에서만 진행이 유지됩니다.');
      }
    }
    selection = { utility: run.rewardPicks ? 'reward' : undefined };
    paused = false;
    speed = 1;
    camera = 0;
    stepOrigin = undefined;
    dripAt = run.combatTicks + 43;
    resizeField();
    dragCard = undefined;
    if (dialog().open) dialog().close();
    paint(false, false);
    if (scene().cinema && !reduceMotion.matches && feel.effects) {
      const intro = document.createElement('div');
      intro.className = 'cinema-intro';
      intro.textContent = rooms[run.room].name;
      root.append(intro);
      intro.animate([{ opacity: 0 }, { opacity: 1, offset: .18 }, { opacity: 1, offset: .64 }, { opacity: 0 }], 1250)
        .onfinish = () => intro.remove();
      member('arena').animate([{ opacity: .3 }, { opacity: 1 }], 420);
    }
    member('title').focus({ preventScroll: true });
  }

  function land(crew: CrewId) {
    const hero = run.party.find((entry) => entry.crew === crew);
    if (!hero) return;
    const project = (x: number, y: number) => projectDungeonPoint({ x: x - camera, y }, projection);
    const landingX = stagingX(run, hero);
    if (scene().cinema && !reduceMotion.matches && feel.effects) {
      member('shadows').querySelector(`[data-crew="${crew}"] .dungeon-foot-shadow`)?.animate([
        { opacity: .22, scale: '.5' }, { opacity: 1, scale: '1', offset: .86 }, { scale: '1' },
      ], 410);
    }
    animator.land(crew, project(run.waveStartX, rallyPoint.y), project(landingX, hero.y), () => {
      const dust = document.createElement('i');
      dust.className = 'exp-dust';
      dust.style.cssText = dungeonPointStyle({ x: landingX - camera, y: hero.y });
      member('impacts').append(dust);
      const animation = dust.animate([{ opacity: .7, scale: '.36 1' }, { opacity: 0, scale: '1.65 .52' }], { duration: 240 });
      void animation.finished.then(() => dust.remove(), () => dust.remove());
      cue('land');
    });
  }

  function changeCard(crew: CrewId, slot: LoadoutSlot, card: CardId | null, source?: Element | null) {
    const before = run.party.find((hero) => hero.crew === crew)?.skills[slot.index]?.base;
    const previous = equippedCard(run.builds[crew], slot);
    const origin = boxCenter(source);
    const issue = equipExpeditionCard(run, crew, slot, card);
    if (issue) { notice(issue); cue('fail'); cardEffects.flash(source, 'reject'); return; }
    saveVoyage(crew);
    selection.slot = slot;
    selection.result = undefined;
    panel();
    const destination = member('context').querySelector(`[data-build-slot="${slotKey(slot)}"]`);
    if (card) {
      cardEffects.flight(card, origin, boxCenter(destination), 'equip');
      cardEffects.flash(destination, 'equip');
      cue('equip');
    } else if (previous) {
      cardEffects.flight(previous, origin, boxCenter(member('context').querySelector('.exp-card-gallery')), 'return', dungeonFeel.returnMs);
      cue('undo');
    }
    const result = member('context').querySelector(`[data-result="${slot.index}"]`);
    const resolved = run.party.find((hero) => hero.crew === crew)?.skills[slot.index];
    if (slot.kind === 'link' && card && resolved && previous !== card) cue('fuse');
    if (slot.kind !== 'trait' && (before || resolved) && previous !== card) cardEffects.flash(result, 'result', dungeonFeel.resultMs);
  }

  function settings() {
    if (combat() && !paused) pause();
    const labels = { ui: 'UI 효과음', combat: '전투 효과음', ambient: '환경음', effects: '이펙트 강도' };
    dialog().dataset.mode = 'settings';
    dialog().innerHTML = `<header><h2>던전 설정</h2>${iconButton('close-growth', '닫기', 'cross')}</header>
      <section class="exp-settings"><label>배경음악 재생<input data-feel="bgmEnabled" type="checkbox" ${audio.bgmEnabled() ? 'checked' : ''}></label>
        <label>배경음악 음량<input data-feel="bgm" type="range" min="0" max="100" value="${audio.volume()}"></label>
        ${(['ui', 'combat', 'ambient', 'effects'] as const).map((name) => `<label>${labels[name]}<input data-feel="${name}" type="range" min="0" max="100" value="${feel[name]}"></label>`).join('')}
        ${(['actorScale', 'cameraZoom'] as const).map((key) => {
          const range = vfxRanges[key];
          return `<label>${range.label}<input data-feel="${key}" type="range" min="${range.min}" max="${range.max}" step="${range.step}" value="${feel[key]}"></label>`;
        }).join('')}
        ${import.meta.env.DEV ? '<a class="dungeon-studio-link" href="/dev/vfx-studio/" target="_blank" rel="noopener">VFX Studio</a>' : ''}
        <label>효과음<input data-feel="sound" type="checkbox" ${audio.sound() ? 'checked' : ''}></label>
        <label>화면 흔들림<input data-feel="shake" type="checkbox" ${feel.shake ? 'checked' : ''}></label>
        ${raidButton('exit', '갑판으로')}</section>`;
    preparePirateSliders(dialog());
    dialog().showModal();
  }

  const closeContext = (persist = false) => { selection.crew = undefined; selection.recruit = undefined; selection.slot = undefined; selection.result = undefined; paint(false, persist); };
  const selectUtility = (utility: ExpeditionSelection['utility']) => {
    selection.utility = selection.utility === utility ? undefined : utility;
    selection.offer = undefined;
    selection.flippedReward = undefined;
    panel();
    paintField();
  };

  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-raid]');
    if (!button || !active || button.disabled) return;
    const action = button.dataset.raid!;
    if (passage && action !== 'exit') return;
    const { crew, slot, offer } = selection;
    if (action === 'pause') pause();
    else if (action === 'speed') { speed = speed % 3 + 1; hud(); }
    else if (action === 'settings') settings();
    else if (action === 'exit') {
      if (dialog().open) dialog().close();
      audio.exit();
    }
    else if (action === 'restart') reset();
    else if (action === 'close-growth') dialog().close();
    else if (!canOrganize(run)) return;
    else if (action === 'close-context') closeContext();
    else if (action === 'close-utility') selectUtility(selection.utility);
    else if (action === 'route' || action === 'shop' || action === 'pack') selectUtility(action);
    else if (action === 'view-reward') { selection.utility = 'reward'; panel(); }
    else if (action === 'ready' && readyExpedition(run)) { cue('ready'); paint(); }
    else if (action === 'start' || action === 'skip-event' || action === 'next-wave') begin(action);
    else if (action === 'advance') advanceChapter();
    else if (action.startsWith('crew-')) {
      const index = Number(action.slice(5));
      const selected = run.roster[index];
      if (selected && crew === selected && selection.recruit === undefined) closeContext();
      else {
        selection = selected ? { crew: selected } : { recruit: index };
        cue('tap');
        paint(false, false);
      }
    } else if (action.startsWith('recruit-') && selection.recruit !== undefined) {
      const selected = crewIds.find((id) => action === `recruit-${id}`);
      if (selected && setCrew(run, selection.recruit, selected)) { cue('tap'); selection = { crew: selected }; paint(); land(selected); }
    } else if ((action === 'remove' || action === 'replace') && crew) {
      const index = run.roster.indexOf(crew);
      if (action === 'replace') { selection = { recruit: index }; paint(false, false); }
      else if (setCrew(run, index, null)) { cue('undo'); closeContext(true); }
    } else if (action === 'growth' && crew) {
      dialog().dataset.mode = 'growth';
      dialog().innerHTML = growthMarkup(run, crew, 'vitality');
      dialog().showModal();
      const map = dialog().querySelector('.exp-growth-map')!;
      map.scrollTo((map.scrollWidth-map.clientWidth)/2,(map.scrollHeight-map.clientHeight)/2);
    } else if (action.startsWith('node-') && crew && dialog().dataset.mode === 'growth') {
      const id = action.slice(5);
      const {scrollLeft,scrollTop} = dialog().querySelector('.exp-growth-map')!;
      dialog().innerHTML = growthMarkup(run, crew, id);
      dialog().querySelector('.exp-growth-map')?.scrollTo(scrollLeft,scrollTop);
      dialog().querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      cue('tap');
    } else if (action.startsWith('unlock-') && crew && growCrew(run, crew, action.slice(7))) {
      writeExpeditionGrowth(run.growth);
      const {scrollLeft,scrollTop} = dialog().querySelector('.exp-growth-map')!;
      dialog().innerHTML = growthMarkup(run, crew, action.slice(7));
      dialog().querySelector('.exp-growth-map')?.scrollTo(scrollLeft,scrollTop);
      cardEffects.flash(dialog().querySelector('[aria-pressed="true"]'), 'result');
      cue('growth');
      paint();
    } else if (action.startsWith('slot-') && crew) {
      const chosen = parseSlot(action.slice(5));
      if (chosen) {
        selection.slot = chosen;
        selection.result = undefined;
        cue('deck');
        panel(true);
      }
    } else if (action.startsWith('result-') && crew) {
      selection.result = Number(action.slice(7));
      selection.slot = undefined;
      panel(true);
    } else if (action.startsWith('card-') && crew && slot) {
      const id = action.slice(5);
      if (isExpeditionCard(id)) changeCard(crew, slot, id, button);
    } else if (action === 'unequip' && crew && slot) {
      changeCard(crew, slot, null, member('context').querySelector(`[data-build-slot="${slotKey(slot)}"]`));
    } else if (action.startsWith('offer-') && isExpeditionCard(action.slice(6))) {
      selection.offer = action.slice(6) as CardId;
      cue('tap');
      panel();
    } else if (action.startsWith('reward-')) {
      const index = Number(action.slice(7));
      const picked = claimExpeditionCard(run, index);
      if (picked) {
        selection.flippedReward = index;
        paint();
        if (document.activeElement === document.body) {
          root.querySelector<HTMLElement>(run.rewardPicks ? '.exp-reward-back:not(:disabled)' : '[data-raid="advance"]')?.focus({ preventScroll: true });
        }
        cue('reveal');
        notice(`${cardFor(picked).name} 획득${run.soulstoneDrop && run.rewardRevealed.length === 1 ? ' · 영혼석 +1' : ''}`);
      }
    } else if (action === 'buy' && offer && buyExpeditionCard(run, offer)) {
      selection.offer = undefined; cue('treasure'); notice(`${cardFor(offer).name} 구매`); paint();
    } else if (action === 'draw') {
      const result = drawExpeditionCard(run);
      if (result) { cue('reveal'); notice(`${cardFor(result).name} 획득`); paint(); }
    } else if (action === 'upgrade' && offer && reinforceExpeditionCard(run, offer)) {
      cue('reveal'); notice(`${cardFor(offer).name} 강화 +${run.inventory.upgrades[offer]}`); paint();
    }
  });

  root.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    const key = input.dataset.feel;
    if (key === 'bgm') audio.previewVolume(input.valueAsNumber);
    else if (key === 'bgmEnabled') audio.setBgmEnabled(input.checked);
    else if (key === 'actorScale' || key === 'cameraZoom') {
      feel[key] = vfx[key] = vfxValue(key, input.valueAsNumber);
      saveDungeonFeel(feel);
      resizeField();
      paintField();
    } else if (key === 'sound') {
      audio.setSound(input.checked);
      sound.environment(input.checked);
    } else if (key === 'shake' || key === 'ui' || key === 'combat' || key === 'ambient' || key === 'effects') {
      if (key === 'shake') feel.shake = input.checked;
      else feel[key] = input.valueAsNumber;
      sound.update(feel);
      saveDungeonFeel(feel);
      if (key === 'effects') paintField();
    }
  });

  const clearDrag = () => { dragCard = undefined; root.querySelectorAll('[data-drop-ready]').forEach((el) => el.removeAttribute('data-drop-ready')); };
  root.addEventListener('dragstart', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLButtonElement>('.exp-card-gallery [data-raid^="card-"]');
    const id = target?.dataset.raid?.slice(5);
    if (!id || !isExpeditionCard(id) || !selection.crew || !event.dataTransfer) return;
    dragCard = id;
    event.dataTransfer.setData('text/plain', id);
    event.dataTransfer.effectAllowed = 'move';
    for (const cell of root.querySelectorAll<HTMLElement>('[data-build-slot]')) {
      const slot = parseSlot(cell.dataset.buildSlot!);
      if (slot && !equipIssue(run.builds, run.inventory, selection.crew, slot, id)) cell.dataset.dropReady = 'true';
    }
    cue('grab');
  });
  root.addEventListener('dragover', (event) => { if (dragCard && (event.target as HTMLElement).closest('[data-build-slot]')) event.preventDefault(); });
  root.addEventListener('drop', (event) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-build-slot]');
    const slot = cell && parseSlot(cell.dataset.buildSlot!);
    if (!slot || !dragCard || !selection.crew) return;
    event.preventDefault();
    const source = member('context').querySelector(`[data-raid="card-${dragCard}"]`);
    changeCard(selection.crew, slot, dragCard, source);
    clearDrag();
  });
  root.addEventListener('dragend', clearDrag);
  document.addEventListener('visibilitychange', () => { if (active && document.hidden && combat() && !paused) pause(); });

  return {
    music,
    show(mode: 'new' | 'resume' = 'resume') {
      active = true;
      Object.assign(feel, readDungeonFeel());
      Object.assign(vfx, { actorScale: feel.actorScale, cameraZoom: feel.cameraZoom });
      sound.update(feel);
      shell();
      reset(mode);
      sound.environment(audio.sound());
      void loadDungeonArt().then(() => { if (active) paintField(); });
      if (run.phase === 'launch' && run.roster.includes('captain')) land('captain');
    },
    hide() {
      diagnostics?.clear();
      diagnostics = undefined;
      active = false;
      passage = undefined;
      if (dialog()?.open) { audio.saveVolume(); dialog().close(); }
      stop();
      window.clearTimeout(announcement);
      resize.disconnect();
      animator.clear();
      field.clear();
      clearDrag();
      cardEffects.skip();
      feedback.reset();
      sound.environment(false);
    },
    handleKey(event: KeyboardEvent) {
      if (import.meta.env.DEV && event.key === 'F9' && !event.repeat && active) {
        event.preventDefault();
        if (diagnostics) { diagnostics.clear(); diagnostics = undefined; }
        else void import('./dungeon-debug').then(({ createDiagnostics }) => {
          if (active && !diagnostics) diagnostics = createDiagnostics(root);
        });
        return true;
      }
      if (event.key !== 'Escape' || event.repeat || !active || dialog().open) return false;
      if (combat()) pause();
      else if (selection.utility) selectUtility(selection.utility);
      else if (selection.crew || selection.recruit !== undefined) closeContext();
      else settings();
      event.preventDefault();
      return true;
    },
  };
}
