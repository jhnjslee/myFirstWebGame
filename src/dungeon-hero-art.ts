import manifest from './assets/dungeon-rpg/characters/manifest.json';
import type { Element } from './game/dungeon/cards';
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
  const hero = manifest.heroes[heroAssetId[crew]];
  load(asset(hero.battle));
  for (const { sheet, reviewRequired } of Object.values(hero.animations)) {
    if (!reviewRequired && asset(sheet)) load(asset(sheet));
  }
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
  if (image) {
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
  return Boolean(image);
}
