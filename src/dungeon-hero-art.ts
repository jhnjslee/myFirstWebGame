import manifest from './assets/dungeon-rpg/characters/manifest.json';
import type { Element } from './game/dungeon/elements';
import type { CrewId } from './game/dungeon/chapter';

export const heroAssetId = {
  captain: 'junghoon', wanderer: 'byeonggeon', diva: 'chanmi', giant: 'gyeonghun',
} as const satisfies Record<CrewId, keyof typeof manifest.heroes>;

export type HeroMotion = keyof typeof manifest.heroes.junghoon.animations;
const root = './assets/dungeon-rpg/characters/';
const pngs = import.meta.glob<string>('./assets/dungeon-rpg/characters/**/*.png', { query: '?url', import: 'default', eager: true });
const asset = (file: string) => pngs[root + file];

export const heroFrame = {
  width: manifest.frameSize[0],
  height: manifest.frameSize[1],
  x: manifest.anchor[0],
  y: manifest.anchor[1],
};
const stillFrame = { x: 80, y: 160 };
const combatAtlas = asset('combat-atlas-v2.png');
type Pose = readonly [left: number, top: number, width: number, height: number, footX: number, footY: number];
// Measured alpha bounds and foot anchors in the transparent combat atlas.
const combatPoses = {
  captain: [[49, 17, 227, 250, 111, 247], [337, 38, 292, 229, 118, 226], [670, 19, 214, 249, 109, 246], [991, 43, 220, 227, 108, 224]],
  wanderer: [[71, 306, 190, 268, 79, 265], [337, 316, 283, 254, 119, 251], [699, 314, 191, 260, 91, 257], [1009, 330, 200, 244, 90, 241]],
  diva: [[59, 608, 196, 274, 103, 271], [379, 624, 196, 260, 85, 257], [680, 611, 210, 271, 103, 268], [1017, 630, 175, 254, 90, 251]],
  giant: [[46, 916, 221, 286, 115, 283], [337, 932, 268, 269, 137, 266], [665, 914, 258, 289, 121, 286], [994, 936, 212, 265, 68, 262]],
} satisfies Record<CrewId, readonly [Pose, Pose, Pose, Pose]>;
export const heroBodyPixels = 48;
const body = {
  captain: { idleTop: 31, foot: 79, stillTop: 21, downOffset: 5 },
  wanderer: { idleTop: 30, foot: 79, stillTop: 14, downOffset: 5 },
  diva: { idleTop: 32, foot: 77, stillTop: 12, downOffset: 2 },
  giant: { idleTop: 31, foot: 76, stillTop: 5, downOffset: 3 },
} satisfies Record<CrewId, { idleTop: number; foot: number; stillTop: number; downOffset: number }>;

const imageCache = new Map<string, HTMLImageElement>();
function load(url: string) {
  let image = imageCache.get(url);
  if (!image) {
    image = new Image();
    image.src = url;
    imageCache.set(url, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : undefined;
}

export function heroPortrait(crew: CrewId, compact: boolean) {
  const file = compact ? 'icon.png' : 'portrait_hud.png';
  return `<img src="${asset(`heroes/${heroAssetId[crew]}/${file}`)}" alt="" draggable="false" />`;
}

export const heroIllustration = (crew: CrewId) => asset(`heroes/${heroAssetId[crew]}/battle.png`);

export function elementIcon(element: Element) {
  return asset(`elements/${element === 'shadow' ? 'dark' : element}.png`);
}

export function heroEffect(crew: CrewId, motion: 'attack' | 'cast') {
  return asset(`heroes/${heroAssetId[crew]}/effects/${motion}.png`);
}

export function heroAnimation(crew: CrewId, motion: HeroMotion) {
  const animations = manifest.heroes[heroAssetId[crew]].animations;
  const requested = animations[motion];
  const substitutesIdle = requested.reviewRequired || !asset(requested.sheet);
  const animation = substitutesIdle ? animations.idle : requested;
  return { ...animation, url: asset(animation.sheet), substitutesIdle };
}

export function warmHeroArt(crew: CrewId) {
  load(combatAtlas);
  const hero = manifest.heroes[heroAssetId[crew]];
  load(asset(hero.battle));
  for (const { sheet, reviewRequired } of Object.values(hero.animations)) {
    if (!reviewRequired && asset(sheet)) load(asset(sheet));
  }
}

function paintCombatPose(context: CanvasRenderingContext2D, image: HTMLImageElement, crew: CrewId, motion: HeroMotion, frame: number, frames: number) {
  const poses = combatPoses[crew];
  const length = Math.max(1, frames - 1);
  const t = frame / length;
  const index = motion === 'attack' ? (t < .17 || t > .85 ? 0 : 1)
    : motion === 'cast' ? (t > .85 ? 0 : 2)
      : motion === 'victory' ? 2
        : motion === 'hit' || motion === 'defend' || motion === 'down' ? 3 : 0;
  const [left, top, width, height, footX, footY] = poses[index];
  const scale = heroBodyPixels / poses[0][5];
  const stride = motion === 'attack' ? Math.round(Math.sin(t * Math.PI) * 8) : 0;
  const recoil = motion === 'hit' ? Math.round(Math.sin(t * Math.PI) * 4) : 0;
  context.save();
  if (motion === 'down') {
    context.translate(heroFrame.x, heroFrame.y);
    context.rotate(-Math.PI / 2 * Math.min(1, t * 1.6));
  } else context.translate(heroFrame.x + stride - recoil, heroFrame.y);
  context.drawImage(image, left, top, width, height, -Math.round(footX * scale), -Math.round(footY * scale),
    Math.round(width * scale), Math.round(height * scale));
  context.restore();
}

export function paintHero(canvas: HTMLCanvasElement, crew: CrewId, motion: HeroMotion, frame: number, flash = false) {
  const context = canvas.getContext('2d')!;
  const { width, height, x, y } = heroFrame;
  const { idleTop, foot, stillTop, downOffset } = body[crew];
  const animation = heroAnimation(crew, motion);
  const image = load(animation.url);
  const scale = canvas.width / width;
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.imageSmoothingEnabled = false;
  context.clearRect(0, 0, width, height);
  if (flash) context.filter = 'brightness(1.65)';
  const atlas = load(combatAtlas);
  if (atlas) {
    canvas.dataset.art = 'combat-atlas-v2';
    paintCombatPose(context, atlas, crew, motion, frame, animation.frames);
  } else if (image) {
    const motionY = y - foot + (motion === 'down' ? downOffset : 0);
    context.drawImage(image, frame * width, 0, width, height, 0, motionY, width, height);
  } else {
    const still = load(asset(manifest.heroes[heroAssetId[crew]].battle));
    if (still) {
      const size = (foot - idleTop) / (stillFrame.y - stillTop);
      context.drawImage(still, Math.round(x - stillFrame.x * size), Math.round(y - stillFrame.y * size),
        Math.round(still.naturalWidth * size), Math.round(still.naturalHeight * size));
    }
  }
  context.filter = 'none';
  return Boolean(atlas || image && imageCache.get(combatAtlas)?.complete);
}
