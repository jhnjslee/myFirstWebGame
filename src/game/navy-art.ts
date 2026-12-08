import type Phaser from 'phaser';
import conscriptUrl from '../assets/stages/meadow/enemies/conscript.png';
import recruitUrl from '../assets/stages/meadow/enemies/recruit.png';
import { navyPatterns, type NavyAction, type NavyKind } from './navy-enemies';

const boards = {
  conscript: { url: conscriptUrl, rows: [64, 107, 150, 194, 237, 278, 321, 365], downY: 199 },
  recruit: { url: recruitUrl, rows: [53, 96, 139, 183, 227, 270, 313, 356], downY: 194 },
};
const columns = {
  idle: [558, 629, 697, 767],
  walk: [914, 983, 1055, 1125],
  attack: [1278, 1363, 1450, 1538],
};
const frameWidth = 76;
const frameHeight = 44;
const directions = 8;
export const navyScale = .90;
export const navyFeet = 40 / frameHeight;

export function navyTexture(kind: NavyKind, flash: boolean) {
  return `navy-${kind}${flash ? '-flash' : ''}`;
}

export function navyFrame(action: NavyAction) {
  if (action.phase === 'fallen') return 'down';
  const direction = (Math.round((action.angle + Math.PI / 2) / (Math.PI / 4)) + directions) % directions;
  const { windup, attack } = navyPatterns[action.kind];
  if (action.phase === 'windup') return `attack-${direction}-${Math.min(1, Math.floor(action.age / windup * 2))}`;
  if (action.phase === 'attack') return `attack-${direction}-${2 + Math.min(1, Math.floor(action.age / attack * 2))}`;
  const moving = action.phase === 'chase';
  return `${moving ? 'walk' : 'idle'}-${direction}-${Math.floor(action.age * (moving ? 10 : 6)) % 4}`;
}

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.imageSmoothingEnabled = false;
  return { canvas, context };
}

function isolateSprite(frame: ImageData) {
  const { data, width, height } = frame;
  const size = width * height;
  const ink = new Uint8Array(size);
  for (let pixel = 0; pixel < size; pixel++) {
    const index = pixel * 4;
    const alpha = data[index + 3];
    const color = Math.max(data[index], data[index + 1], data[index + 2]);
    if (alpha >= 197 && (color >= 107 || (alpha >= 232 && color <= 44))) ink[pixel] = 1;
  }

  // Keep the connected silhouette and its one-pixel dark outline from the presentation sheet.
  const mask = new Uint8Array(size);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;
      const nearInk = ink[index] || ink[index - 1] || ink[index + 1] || ink[index - width] || ink[index + width];
      if (nearInk && data[index * 4 + 3] >= 154) mask[index] = 1;
    }
  }
  let largest: number[] = [];
  for (let pixel = 0; pixel < size; pixel++) {
    if (!mask[pixel]) continue;
    const component = [pixel];
    mask[pixel] = 0;
    for (let cursor = 0; cursor < component.length; cursor++) {
      const index = component[cursor];
      for (const nearby of [index - 1, index + 1, index - width, index + width]) {
        if (!mask[nearby]) continue;
        mask[nearby] = 0;
        component.push(nearby);
      }
    }
    if (component.length > largest.length) largest = component;
  }
  for (let index = 3; index < data.length; index += 4) data[index] = 0;
  for (const pixel of largest) data[pixel * 4 + 3] = 255;
}

export async function navySidePortrait(kind: NavyKind) {
  const board = boards[kind];
  const image = new Image();
  image.src = board.url;
  await image.decode();
  const { canvas, context } = surface(frameWidth, frameHeight);
  // Use the east profile. Several west-facing poses in the source show the back or still face east.
  context.drawImage(image, columns.idle[0] - 30, board.rows[2], 60, 42, 8, 0, 60, 42);
  const frame = context.getImageData(0, 0, frameWidth, frameHeight);
  isolateSprite(frame);
  context.putImageData(frame, 0, 0);
  return canvas;
}

async function addBoard(textures: Phaser.Textures.TextureManager, kind: NavyKind) {
  const board = boards[kind];
  const image = new Image();
  image.src = board.url;
  await image.decode();
  const atlas = surface(frameWidth * 12, frameHeight * 9);
  const scratch = surface(frameWidth, frameHeight);
  const frames: { key: string; x: number; y: number }[] = [];
  const store = (key: string, x: number, y: number) => {
    const frame = scratch.context.getImageData(0, 0, frameWidth, frameHeight);
    isolateSprite(frame);
    atlas.context.putImageData(frame, x, y);
    frames.push({ key, x, y });
  };
  for (const [group, motion] of (['idle', 'walk', 'attack'] as const).entries()) {
    for (const [direction, top] of board.rows.entries()) {
      for (const [index, center] of columns[motion].entries()) {
        scratch.context.clearRect(0, 0, frameWidth, frameHeight);
        const width = motion === 'attack' ? 70 : 60;
        scratch.context.drawImage(image, center - width / 2, top, width, 42, (frameWidth - width) / 2, 0, width, 42);
        store(`${motion}-${direction}-${index}`, (group * 4 + index) * frameWidth, direction * frameHeight);
      }
    }
  }
  scratch.context.clearRect(0, 0, frameWidth, frameHeight);
  scratch.context.drawImage(image, 1638, board.downY, 104, 55, 12, 11, 52, 28);
  store('down', 0, directions * frameHeight);
  const white = surface(atlas.canvas.width, atlas.canvas.height);
  white.context.drawImage(atlas.canvas, 0, 0);
  white.context.globalCompositeOperation = 'source-in';
  white.context.fillStyle = '#fff';
  white.context.fillRect(0, 0, white.canvas.width, white.canvas.height);
  const colorTexture = textures.addCanvas(navyTexture(kind, false), atlas.canvas)!;
  const flashTexture = textures.addCanvas(navyTexture(kind, true), white.canvas)!;
  for (const { key, x, y } of frames) {
    colorTexture.add(key, 0, x, y, frameWidth, frameHeight);
    flashTexture.add(key, 0, x, y, frameWidth, frameHeight);
  }
}

export async function loadNavyArt(textures: Phaser.Textures.TextureManager) {
  await Promise.all((['conscript', 'recruit'] as const).map((kind) => {
    if (!textures.exists(navyTexture(kind, false))) return addBoard(textures, kind);
  }));
}
