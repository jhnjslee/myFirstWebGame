import { drawChain, drawPrisonActor } from './dungeon-prison';
import { enemyArtUrl } from './dungeon-arena';
import { paintDungeonEffects } from './dungeon-field-effects';
import { statusLabels, type CombatEvent, type ExpeditionRun, type ExpeditionEnemy } from './game/dungeon/expedition-state';
import { floorSpriteScale, type DungeonScene } from './dungeon-scenes';
import type { DungeonVfxSettings } from './dungeon-vfx-settings';
import type { createVfxParticles } from './dungeon-vfx';
import { dungeonPointStyle, projectDungeonPoint, type DungeonProjection } from './dungeon-projection';
import { chapterClip, drawChapterSprite, frameAt, warmChapterActor } from './dungeon-chapter-sprites';
import { harborCaptainPhase } from './game/dungeon/expedition-combat';
import { expeditionBalance } from './game/dungeon/expedition-balance';

interface EnemyView {
  stride?: number;
  lastTick?: number;
  node: HTMLElement;
  image: HTMLImageElement;
  sprite: HTMLCanvasElement;
  attack: number;
  attackAt: number;
  hitAt: number;
  lastHit: number;
  position?: { x: number; y: number };
  meter: HTMLProgressElement;
  label: HTMLElement;
  status: HTMLElement;
  kind?: ExpeditionEnemy['kind'];
}

function enemyView(): EnemyView {
  const node = document.createElement('div');
  node.className = 'dungeon-unit dungeon-wave-enemy';
  node.dataset.side = 'enemy';
  node.innerHTML = '<img class="dungeon-wave-sprite" alt="" draggable="false"><canvas class="exp-guard-sprite" width="112" height="104" hidden></canvas><div class="dungeon-enemy-vitals"><strong></strong><progress></progress><small></small></div>';
  return {
    node, image: node.querySelector('img')!, sprite: node.querySelector('canvas')!, meter: node.querySelector('progress')!,
    attack: 0, attackAt: -Infinity, hitAt: -Infinity, lastHit: 0,
    label: node.querySelector('strong')!, status: node.querySelector('small')!,
  };
}

export function createWaveView() {
  const active = new Map<number, EnemyView>();
  const pooled: EnemyView[] = [];
  let host: HTMLElement | undefined;
  const bodies = new Map<number, { view: EnemyView; x: number; y: number; started: number; animated: boolean }>();
  let bodyFrame = 0;
  const guard = (kind?: ExpeditionEnemy['kind']) => kind === 'navy' || kind === 'recruit' || kind === 'conscript' || kind === 'elite';
  void warmChapterActor('harborGuard');

  function drawGuard(view: EnemyView, key: string, time: number) {
    if (view.kind === 'conscript' || view.kind === 'elite') {
      if (!drawPrisonActor(view.sprite, view.kind, key, time, view.node.dataset.facing === 'right')) return false;
      view.node.dataset.animation = key;
      view.sprite.hidden = false;
      view.image.hidden = true;
      return true;
    }
    const clip = chapterClip('harborGuard', key);
    if (!clip) return false;
    const frame = frameAt(clip, time);
    const pose = key + ':' + frame.cell + ':' + view.node.dataset.facing;
    if (!view.sprite.hidden && view.sprite.dataset.pose === pose) return true;
    view.sprite.dataset.pose = pose;
    const ctx = view.sprite.getContext('2d')!;
    ctx.clearRect(0, 0, view.sprite.width, view.sprite.height);
    drawChapterSprite(ctx, clip, frame, 56, 101, 1, view.node.dataset.facing === 'right' ? 'right' : 'left');
    view.node.dataset.animation = key;
    view.sprite.hidden = false;
    view.image.hidden = true;
    return true;
  }

  function animateBodies(now: number) {
    bodyFrame = 0;
    const clip = chapterClip('harborGuard', 'death');
    for (const [id, { view, started, animated }] of bodies) {
      const age = (now - started) / 1000;
      const duration = animated && clip ? clip.cells.length / clip.motion.fps + .5 : .33;
      if (age >= duration) {
        view.node.remove();
        view.node.style.opacity = '';
        pooled.push(view);
        bodies.delete(id);
        continue;
      }
      view.node.style.opacity = String(Math.min(1, (duration - age) / .2));
      if (animated) drawGuard(view, 'death', age);
    }
    if (bodies.size) bodyFrame = requestAnimationFrame(animateBodies);
  }

  function release(id: number, view: EnemyView) {
    active.delete(id);
    view.node.remove();
    pooled.push(view);
  }

  function renderEnemies(container: HTMLElement, run: ExpeditionRun, scene: DungeonScene, camera: number, actorScale: number, projection: DungeonProjection, width: number, events: readonly CombatEvent[]) {
    if (container !== host) {
      for (const [id, view] of active) release(id, view);
      host = container;
    }
    const margin = projection.spriteWidth * scene.enemySize * actorScale * 2;
    const onScreen = run.enemies.filter(enemy => {
      const x = projection.left + (enemy.x - camera) * projection.width;
      return x >= -margin && x <= width + margin;
    });
    const visible = new Set(onScreen.map(({ slot }) => slot));
    for (const [id, view] of active) {
      if (visible.has(id)) continue;
      const event = events.find(entry => entry.side === 'enemy' && entry.slot === id && entry.defeated);
      const point = event?.point ?? view.position;
      if (event && point && (run.phase === 'fighting' || run.phase === 'between-waves' || run.phase === 'won-room')) {
        active.delete(id);
        view.node.dataset.dead = 'true';
        view.node.dataset.walking = 'false';
        delete view.node.dataset.hurt;
        for (const sprite of [view.image, view.sprite]) {
          for (const animation of sprite.getAnimations()) animation.cancel();
        }
        const animated = guard(view.kind) && drawGuard(view, 'death', 0);
        bodies.set(id, { view, x: point.x, y: point.y, animated, started: performance.now() });
        if (!bodyFrame) bodyFrame = requestAnimationFrame(animateBodies);
      } else release(id, view);
    }
    for (const { view, x, y } of bodies.values()) {
      const position = projectDungeonPoint({ x: x - camera, y }, projection);
      view.node.style.setProperty('--x', `${position.x}px`);
      view.node.style.setProperty('--y', `${position.y}px`);
      view.node.style.setProperty('--depth', String(Math.round(y * 1000)));
    }
    for (const enemy of onScreen) {
      let view = active.get(enemy.slot);
      if (!view) {
        view = pooled.pop() ?? enemyView();
        active.set(enemy.slot, view);
        container.append(view.node);
        view.kind = undefined;
        view.stride = 0;
        view.lastTick = undefined;
        view.attack = view.lastHit = 0;
        view.attackAt = view.hitAt = -Infinity;
        delete view.node.dataset.dead;
        delete view.node.dataset.hitStopUntil;
        delete view.node.dataset.vfxPhase;
      }
      const notable = enemy.stats.behavior === 'boss' || enemy.stats.behavior === 'elite';
      if (view.kind !== enemy.kind) {
        view.kind = enemy.kind;
        view.node.dataset.enemy = enemy.kind;
        view.node.dataset.rank = enemy.stats.behavior;
        view.label.textContent = notable ? enemy.stats.name : '';
        view.meter.setAttribute('aria-label', `${enemy.stats.name} 체력`);
        view.meter.max = enemy.maxHp;
      }
      const scale = scene.enemySize * actorScale * floorSpriteScale(enemy.y) * (enemy.kind === 'elite' ? 1.73 : enemy.stats.behavior === 'boss' ? 1.58 : notable ? 1.17 : 1);
      const distance = view.position && view.lastTick !== undefined && run.tick > view.lastTick
        ? Math.hypot(enemy.x - view.position.x, enemy.y - view.position.y) : 0;
      view.lastTick = run.tick;
      view.position = { x: enemy.x, y: enemy.y };
      view.node.style.cssText = `${dungeonPointStyle({ x: enemy.x - camera, y: enemy.y })};--depth:${Math.round(enemy.y * 1000)};--scale:${scale}`;
      if (view.node.dataset.slot !== String(enemy.slot)) view.node.dataset.slot = String(enemy.slot);
      if (view.node.dataset.facing !== enemy.facing) view.node.dataset.facing = enemy.facing;
      const pace = Math.hypot(enemy.velocity.x, enemy.velocity.y);
      if (view.node.dataset.walking !== String(pace > .027)) view.node.dataset.walking = String(pace > .027);
      if (pace > .027) view.stride = (view.stride ?? 0) + (scene.cinema ? Math.min(.04, distance) : pace * expeditionBalance.step) / .08;
      if (view.node.dataset.hurt !== String(enemy.hitUntil > run.tick)) view.node.dataset.hurt = String(enemy.hitUntil > run.tick);
      const now = run.tick * expeditionBalance.step;
      if (view.attack !== enemy.attackCount) { view.attack = enemy.attackCount; view.attackAt = now; }
      if (view.lastHit !== enemy.hitUntil) { view.lastHit = enemy.hitUntil; view.hitAt = now; }
      const attacking = enemy.kind === 'elite' ? !!enemy.chainAttack : now - view.attackAt < .60;
      const hit = !enemy.chainAttack && now - view.hitAt < .37;
      const walking = view.node.dataset.walking === 'true';
      const held = Number(view.node.dataset.hitStopUntil) > performance.now();
      const animated = guard(enemy.kind) && (held && !view.sprite.hidden || drawGuard(view, hit ? 'hurt' : attacking ? 'slash' : walking ? 'walk' : 'idle',
        hit ? now - view.hitAt : attacking ? now - view.attackAt : walking ? view.stride ?? 0 : now));
      if (!animated) {
        view.sprite.hidden = true;
        view.image.hidden = false;
        const url = enemyArtUrl(enemy.kind);
        if (view.image.getAttribute('src') !== url) view.image.src = url;
      }
      if (enemy.kind === 'jailer') view.label.textContent = `${enemy.stats.name} · ${harborCaptainPhase(enemy)}페이즈`;
      if (view.meter.value !== enemy.hp) view.meter.value = enemy.hp;
      const hideMeter = !notable && (enemy.hp === enemy.maxHp || enemy.hitUntil <= run.tick);
      if (view.meter.hidden !== hideMeter) view.meter.hidden = hideMeter;
      const status = notable ? statusLabels(enemy).join(' · ') : '';
      if (view.status.textContent !== status) view.status.textContent = status;
    }
  }

  function paintEffects(canvas: HTMLCanvasElement, run: ExpeditionRun, projection: DungeonProjection, quality: number, camera: number, settings: DungeonVfxSettings, particles: ReturnType<typeof createVfxParticles>, fraction = 0) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(1.5, devicePixelRatio || 1);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    if (run.phase === 'fighting') {
      paintDungeonEffects(ctx, run, projection, quality / 100, camera, settings, fraction);
      for (const enemy of run.enemies) {
        if (enemy.kind !== 'elite') continue;
        const project = (p: {x:number; y:number}) => projectDungeonPoint({x:p.x-camera,y:p.y},projection);
        const foot = project(enemy);
        const size = projection.spriteWidth * .066 * settings.actorScale * floorSpriteScale(enemy.y) * 1.73 / 180;
        const attack = enemy.chainAttack;
        const time = attack ? (run.tick + fraction - attack.started) * expeditionBalance.step : 0;
        const extended = time >= .5 && time < 1;
        const hand = { x: foot.x + (enemy.facing === 'left' ? -1 : 1) * (extended ? 71 : 62) * size,
          y: foot.y - (extended ? 101 : 70) * size };
        const radius = attack?.radius ?? 0;
        drawChain(ctx, hand, attack ? project(attack.goal) : foot, time, !!attack?.slam, size,
          radius * projection.width, radius * projection.height / expeditionBalance.depthWeight, foot);
      }
      if (quality > 0) particles.paint(ctx, performance.now(),
        (point) => projectDungeonPoint({ x: point.x - camera, y: point.y }, projection),
        Math.min(1.45, projection.spriteWidth / 710) * settings.effectScale);
    }

  }

  return {
    paintEffects,
    update(container: HTMLElement, canvas: HTMLCanvasElement, run: ExpeditionRun, scene: DungeonScene, projection: DungeonProjection, effects: number, camera: number, settings: DungeonVfxSettings, particles: ReturnType<typeof createVfxParticles>, events = run.events) {
      renderEnemies(container, run, scene, camera, settings.actorScale, projection, canvas.clientWidth, events);
      paintEffects(canvas, run, projection, effects, camera, settings, particles);
    },
    clear() {
      cancelAnimationFrame(bodyFrame);
      bodyFrame = 0;
      for (const { view } of bodies.values()) view.node.remove();
      bodies.clear();
      for (const [id, view] of active) release(id, view);
      host = undefined;
    },
  };
}
