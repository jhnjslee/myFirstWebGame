import { chapterClip, warmChapterActor } from './dungeon-chapter-sprites';
import jailerSheet from './assets/guard-captain/motion.png';
import { sailors } from './game/characters';
import { createEnemySheet, enemyFrame } from './game/pixel-art';
import { navySidePortrait } from './game/navy-art';
import { enemyFor, type CrewId, type EnemyId } from './game/dungeon/chapter';
import { conditionNames, type Condition, type ExpeditionRun } from './game/dungeon/expedition-state';
import { floorSpriteScale, type DungeonScene } from './dungeon-scenes';
import { stagingX, dungeonPointStyle } from './dungeon-projection';

const art = new Map<string, string>();
let assets: Promise<void> | undefined;

export const sailorFor = (id: CrewId) => sailors.find((sailor) => sailor.id === id)!;

function crop(image: CanvasImageSource, x: number, y: number, width: number, height: number, stripShadow = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = (y * width + x) * 4 + 3;
      if (stripShadow && pixels.data[alpha] < 255) pixels.data[alpha] = 0;
      if (!pixels.data[alpha]) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left) return canvas.toDataURL();
  const trimmed = document.createElement('canvas');
  trimmed.width = right - left + 1;
  trimmed.height = bottom - top + 1;
  trimmed.getContext('2d')!.putImageData(pixels, -left, -top);
  return trimmed.toDataURL();
}

export function loadDungeonArt() {
  if (assets) return assets;
  const jailerArt = async () => {
    const source = new Image();
    source.src = jailerSheet;
    await source.decode();
    art.set('jailer', crop(source, 113, 246, 93, 118));
  };
  const navyArt = (['conscript', 'recruit'] as const).map(async (kind) => {
    const frame = await navySidePortrait(kind);
    art.set(kind, crop(frame, 0, 0, frame.width, frame.height));
  });
  const guardArt = warmChapterActor('harborGuard').then(() => {
    const idle = chapterClip('harborGuard', 'idle');
    if (idle?.cells.length) art.set('navy', crop(idle.image, idle.cells[0].x, idle.cells[0].y, idle.motion.width, idle.motion.height));
  });
  assets = Promise.allSettled([guardArt, jailerArt(), ...navyArt]).then(() => {});
  return assets;
}

export function enemyArtUrl(id: EnemyId) {
  if ((id === 'navy' || id === 'recruit') && art.has('navy')) return art.get('navy')!;
  const source = id === 'jailer' || id === 'elite' || id === 'chapterMidboss' ? 'jailer'
    : id === 'rifle' || id === 'bounty' || id === 'conscript' ? 'conscript' : 'recruit';
  let url = art.get(source);
  if (!url) {
    const sheet = createEnemySheet(enemyFor(source).art);
    url = crop(sheet, 0, 0, enemyFrame.width, enemyFrame.height, true);
    art.set(source, url);
  }
  return url;
}

export function dungeonFieldMarkup(scene: DungeonScene) {
  return `<div class="raid-stage"><div id="dungeon-arena" class="dungeon-arena" role="region" aria-label="던전 전장"
    style="--shadow-width:${scene.shadow.width};--shadow-height:${scene.shadow.height}">
    <div id="dungeon-lights" class="dungeon-layer" aria-hidden="true"></div>
    <div id="dungeon-backdrop" class="dungeon-layer" aria-hidden="true"></div>
    <div id="dungeon-shadows" class="dungeon-layer" aria-hidden="true"></div>
    <div id="dungeon-units" class="dungeon-layer" aria-hidden="true"><div id="dungeon-enemies" class="dungeon-enemy-actors"></div></div>
    <canvas id="dungeon-spells" class="dungeon-layer" aria-hidden="true"></canvas>
    <div id="dungeon-feedback" class="dungeon-layer" aria-hidden="true"></div>
    <div id="dungeon-impacts" class="dungeon-layer" aria-hidden="true"></div>
  </div></div>`;
}
export interface SceneHero { crew: CrewId; slot: number; position: string; walking: boolean; facing: 'left' | 'right' }

export function battleLayers(run: ExpeditionRun, scene: DungeonScene, camera: number, actorScale: number, passing = false) {
  const layers = { shadows: '', feedback: '' };
  const heroes: SceneHero[] = [];
  for (const unit of run.party) {
    const size = scene.heroSize * actorScale * floorSpriteScale(unit.y) * (unit.crew === 'captain' ? 1.09 : 1);
    const position = `${dungeonPointStyle({ x: stagingX(run, unit) - camera, y: unit.y })};--depth:${Math.round(unit.y * 1000)};--scale:${size}`;
    const placement = `class="dungeon-unit" data-side="party" data-crew="${unit.crew}" data-defeated="${!unit.hp}" style="${position}"`;
    heroes.push({ crew: unit.crew, slot: unit.slot, position, walking: !!unit.hp && (passing || run.phase === 'fighting' && unit.walking),
      facing: passing ? 'right' : unit.facing });
    layers.shadows += `<div ${placement}><span class="dungeon-foot-shadow"></span></div>`;
    const labels = Object.keys(unit.statuses).map((key) => conditionNames[key as Condition]);
    if (labels.length) layers.feedback += `<div ${placement}><span class="dungeon-field-status">${labels.join(' · ')}</span></div>`;
  }
  return { layers, heroes };
}
