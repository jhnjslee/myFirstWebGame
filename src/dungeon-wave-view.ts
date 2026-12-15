import { enemyArtUrl } from './dungeon-arena';
import { paintDungeonEffects } from './dungeon-field-effects';
import { statusLabels, type ExpeditionRun, type ExpeditionEnemy } from './game/dungeon/expedition-state';
import { floorSpriteScale, type DungeonScene } from './dungeon-scenes';
import { dungeonPointStyle, type DungeonProjection } from './dungeon-projection';

interface EnemyView {
  node: HTMLElement;
  image: HTMLImageElement;
  meter: HTMLProgressElement;
  label: HTMLElement;
  status: HTMLElement;
  kind?: ExpeditionEnemy['kind'];
}

function enemyView(): EnemyView {
  const node = document.createElement('div');
  node.className = 'dungeon-unit dungeon-wave-enemy';
  node.dataset.side = 'enemy';
  node.innerHTML = '<img class="dungeon-wave-sprite" alt="" draggable="false"><div class="dungeon-enemy-vitals"><strong></strong><progress></progress><small></small></div>';
  return {
    node, image: node.querySelector('img')!, meter: node.querySelector('progress')!,
    label: node.querySelector('strong')!, status: node.querySelector('small')!,
  };
}

export function createWaveView() {
  const active = new Map<number, EnemyView>();
  const pooled: EnemyView[] = [];
  let host: HTMLElement | undefined;

  function release(id: number, view: EnemyView) {
    active.delete(id);
    view.node.remove();
    pooled.push(view);
  }

  function renderEnemies(container: HTMLElement, run: ExpeditionRun, scene: DungeonScene, camera: number) {
    if (container !== host) {
      for (const [id, view] of active) release(id, view);
      host = container;
    }
    const visible = new Set(run.enemies.map(({ slot }) => slot));
    for (const [id, view] of active) if (!visible.has(id)) release(id, view);
    for (const enemy of run.enemies) {
      let view = active.get(enemy.slot);
      if (!view) {
        view = pooled.pop() ?? enemyView();
        active.set(enemy.slot, view);
        container.append(view.node);
        view.kind = undefined;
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
      const sprite = enemyArtUrl(enemy.kind);
      if (view.image.src !== sprite) view.image.src = sprite;
      const scale = scene.enemySize * floorSpriteScale(enemy.y) * (enemy.stats.behavior === 'boss' ? 1.58 : notable ? 1.17 : 1);
      view.node.style.cssText = `${dungeonPointStyle({ x: enemy.x - camera, y: enemy.y })};--depth:${Math.round(enemy.y * 1000)};--scale:${scale}`;
      view.node.dataset.slot = String(enemy.slot);
      view.node.dataset.facing = enemy.facing;
      view.node.dataset.walking = String(Math.hypot(enemy.velocity.x, enemy.velocity.y) > .027);
      view.node.dataset.hurt = String(enemy.hitUntil > run.tick);
      view.meter.value = enemy.hp;
      view.meter.hidden = !notable && (enemy.hp === enemy.maxHp || enemy.hitUntil <= run.tick);
      view.status.textContent = notable ? statusLabels(enemy).join(' · ') : '';
    }
  }

  function paintEffects(canvas: HTMLCanvasElement, run: ExpeditionRun, projection: DungeonProjection, quality: number, camera: number) {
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
    if (run.phase === 'fighting') paintDungeonEffects(ctx, run, projection, quality / 100, camera);

  }

  return {
    paintEffects,
    update(container: HTMLElement, canvas: HTMLCanvasElement, run: ExpeditionRun, scene: DungeonScene, projection: DungeonProjection, effects: number, camera: number) {
      renderEnemies(container, run, scene, camera);
      paintEffects(canvas, run, projection, effects, camera);
    },
    clear() {
      for (const [id, view] of active) release(id, view);
      host = undefined;
    },
  };
}
