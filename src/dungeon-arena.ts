import jailerSheet from './assets/guard-captain/motion.png';
import { sailors } from './game/characters';
import { createEnemySheet, enemyFrame } from './game/pixel-art';
import { navyIdlePortrait } from './game/navy-art';
import { enemyFor, type CrewId, type EnemyId } from './game/dungeon/chapter';
import { rowAt, statusLabels, type DungeonRun } from './game/dungeon/run';
import type { DungeonScene } from './dungeon-scenes';

const art = new Map<string, string>();
let assets: Promise<void> | undefined;

export const sailorFor = (id: CrewId) => sailors.find((sailor) => sailor.id === id)!;

function crop(image: CanvasImageSource, x: number, y: number, width: number, height: number, flip = false, stripShadow = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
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
    art.set('jailer', crop(source, 104, 365, 100, 112, true));
  };
  const navyArt = (['conscript', 'recruit'] as const).map(async (kind) => {
    const frame = await navyIdlePortrait(kind);
    art.set(kind, crop(frame, 0, 0, frame.width, frame.height));
  });
  assets = Promise.allSettled([jailerArt(), ...navyArt]).then(() => {});
  return assets;
}

export function enemyArtUrl(id: EnemyId) {
  const source = id === 'jailer' || id === 'elite' ? 'jailer' : id === 'rifle' || id === 'conscript' ? 'conscript' : 'recruit';
  let url = art.get(source);
  if (!url) {
    const sheet = createEnemySheet(enemyFor(source).art);
    url = crop(sheet, 0, 0, enemyFrame.width, enemyFrame.height, true, true);
    art.set(source, url);
  }
  return url;
}

export interface SceneHero { crew: CrewId; placement: string }

export function battleLayers(run: DungeonRun, scene: DungeonScene) {
  const layers = { shadows: '', feedback: '' };
  const heroes: SceneHero[] = [];
  for (const unit of run.party) {
    const size = scene.heroSize * (.74 + (unit.y - .5) * 1.16);
    const placement = `class="dungeon-unit" data-side="party" data-crew="${unit.crew}" data-row="${rowAt(unit.slot)}" data-slot="${unit.slot}" data-defeated="${!unit.hp}"
      style="--x:${unit.x * 100}%;--y:${unit.y * 100}%;--depth:${Math.round(unit.y * 1000)};--scale:${size}"`;
    heroes.push({ crew: unit.crew, placement });
    layers.shadows += `<div ${placement}><span class="dungeon-foot-shadow"></span></div>`;
    const labels = statusLabels(unit);
    if (labels.length) layers.feedback += `<div ${placement}><span class="dungeon-field-status">${labels.join(' · ')}</span></div>`;
  }
  return { layers, heroes };
}
