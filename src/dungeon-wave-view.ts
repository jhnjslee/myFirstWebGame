import { enemyArtUrl } from './dungeon-arena';
import { elementIcon, heroEffect } from './dungeon-hero-art';
import { elements, type Element } from './game/dungeon/elements';
import { statusLabels, type SceneEffect, type ExpeditionRun, type ExpeditionEnemy, type FieldPoint } from './game/dungeon/expedition-state';
import { floorSpriteScale, type DungeonScene } from './dungeon-scenes';
import { dungeonPointStyle, projectDungeonPoint, type DungeonProjection } from './dungeon-projection';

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

const images = new Map<string, HTMLImageElement>();
function effectImage(url: string) {
  let image = images.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    images.set(url, image);
  }
  return image.complete && image.naturalWidth ? image : undefined;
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

    const basis = projection.spriteWidth;
    const intensity = quality / 100;
    const triggered = quality > 0;
    const project = (point: FieldPoint) => projectDungeonPoint({ x: point.x - camera, y: point.y }, projection);
    const draw = (point: FieldPoint, element: Element, size: number, alpha: number, rotation = 0) => {
      const icon = effectImage(elementIcon(element));
      if (!icon) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const screen = project(point);
      ctx.translate(Math.round(screen.x), Math.round(screen.y));
      ctx.rotate(rotation);
      const iconHeight = size * icon.naturalHeight / icon.naturalWidth;
      ctx.drawImage(icon, -size / 2, -iconHeight / 2, size, iconHeight);
      ctx.restore();
    };
    const center = (effect: SceneEffect, t: number): FieldPoint => ({
      x: effect.from.x + (effect.to.x - effect.from.x) * t,
      y: effect.from.y + (effect.to.y - effect.from.y) * t,
    });
    for (const shot of run.projectiles.slice(-44)) {
      if (shot.skill.weapon === 'gun' || shot.skill.weapon === 'cannon') {
        const point = project(shot);
        const length = shot.skill.weapon === 'cannon' ? 11 : 6;
        ctx.strokeStyle = shot.skill.weapon === 'cannon' ? '#b78c67' : '#ffe1a3';
        ctx.globalAlpha = .4 + intensity * .5;
        ctx.beginPath(); ctx.moveTo(point.x - shot.dx * length, point.y - shot.dy * length); ctx.lineTo(point.x, point.y); ctx.stroke();
        ctx.fillStyle = shot.skill.weapon === 'cannon' ? '#67493e' : '#fff1c3';
        ctx.fillRect(Math.round(point.x), Math.round(point.y), shot.skill.weapon === 'cannon' ? 5 : 3, 2);
        ctx.globalAlpha = 1;
      } else {
        if (quality > 25) draw({ x: shot.x - shot.dx * .017, y: shot.y - shot.dy * .017 }, shot.element, Math.max(5, basis * .01), .35 * intensity);
        draw(shot, shot.element, Math.max(8, basis * .016), .93);
      }
    }
    for (const zone of run.zones) {
      draw(zone, zone.element, Math.max(24, basis * zone.radius * .44), .57);
      if (triggered) {
        const count = quality >= 55 ? 7 : 3;
        for (let index = 0; index < count; index++) {
          const angle = index * Math.PI * 2 / count + run.tick * .15;
          draw({ x: zone.x + Math.cos(angle) * zone.radius * .74, y: zone.y + Math.sin(angle) * zone.radius * .58 },
            zone.element, Math.max(13, basis * .016), .33);
        }
      }
    }
    for (const effect of run.effects.slice(-32)) {
      const alpha = Math.min(1, (effect.until - run.tick) / 5);
      if (!effect.element) {
        const url = effect.crew && heroEffect(effect.crew, effect.kind === 'field' ? 'cast' : 'attack');
        const image = url && triggered ? effectImage(url) : undefined;
        if (image) {
          const size = Math.max(28, Math.min(70, basis * .058));
          const origin = project(center(effect, .24));
          ctx.globalAlpha = alpha;
          ctx.drawImage(image, origin.x - size / 2, origin.y - size * .65, size, size * image.naturalHeight / image.naturalWidth);
          ctx.globalAlpha = 1;
        }
        continue;
      }
      if (effect.kind === 'drop') {
        draw({ x: effect.from.x, y: effect.from.y - .043 }, effect.element, Math.max(19, basis * .022), alpha);
      } else if (triggered && effect.kind === 'chain') {
        const angle = Math.atan2((effect.to.y - effect.from.y) * projection.height, (effect.to.x - effect.from.x) * projection.width);
        for (let i = 0; i < 4; i++) draw(center(effect, (i + 1) / 4), effect.element, Math.max(20, basis * .027), alpha * .88, angle);
      } else if (triggered && (effect.kind === 'boss' || effect.kind === 'field' || effect.kind === 'slash')) {
        const point = project(effect.to);
        const main = effect.kind === 'boss' ? Math.max(10, basis * effect.radius * .45) : Math.max(8, basis * effect.radius * .6);
        ctx.globalAlpha = alpha * intensity * .64;
        ctx.strokeStyle = elements[effect.element].color;
        ctx.lineWidth = effect.kind === 'boss' ? 2 : 1;
        ctx.beginPath();
        ctx.ellipse(point.x, point.y - (effect.kind === 'field' ? main : 0), main, main * (effect.kind === 'field' ? 1.25 : .42), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        draw(effect.to, effect.element, Math.max(15, Math.min(70, basis * effect.radius * .53)), alpha * .53 * intensity);
      } else if (triggered) {
        draw(effect.to, effect.element, Math.max(26, Math.min(108, basis * effect.radius * .7)), alpha * .76);
      }
    }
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
