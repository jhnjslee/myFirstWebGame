import type { Sailor } from './characters';
import { drawCaptainPortrait } from './captain-art';
import type { EnemyKind } from './enemies';

type Context = CanvasRenderingContext2D;

function block(ctx: Context, color: string, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function disk(ctx: Context, color: string, x: number, y: number, radius: number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function shadow(ctx: Context, x: number, y: number, width: number, height: number) {
  ctx.fillStyle = '#05070bb0';
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
  ctx.fill();
}

function sailorSprite(ctx: Context, sailor: Sailor, x: number, y: number, scale: number, facing: number, step: number) {
  const giant = sailor.id === 'giant';
  const wide = giant ? 2 : 0;
  const coat = sailor.color;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale * facing, scale);

  block(ctx, '#11111e', -6 - wide, -1, 12 + wide * 2, 9);
  block(ctx, '#1c1526', -5 - wide, 6 - step, 5, 6);
  block(ctx, '#1c1526', 0 + wide, 6 + step, 5, 6);
  block(ctx, '#9e826d', -5 - wide, 10 - step, 5, 2);
  block(ctx, '#9e826d', wide, 10 + step, 5, 2);
  block(ctx, coat, -7 - wide, -2, 14 + wide * 2, 8);
  block(ctx, '#342438', -7 - wide, 4, 14 + wide * 2, 3);
  block(ctx, '#e6be83', -2, 4, 4, 2);
  block(ctx, '#edb58e', -8 - wide, 2, 3, 3);
  block(ctx, '#edb58e', 5 + wide, 2, 3, 3);
  block(ctx, '#362339', -6, -10, 12, 8);
  block(ctx, '#edb58e', -5, -9, 10, 7);
  block(ctx, '#ffd1a5', -4, -8, 8, 4);
  block(ctx, '#221828', -3, -7, 2, 2);
  block(ctx, '#221828', 2, -7, 2, 2);

  if (sailor.id === 'captain') {
    block(ctx, '#23182b', -8, -14, 16, 5);
    block(ctx, '#352540', -5, -17, 10, 6);
    block(ctx, '#deaa70', -8, -10, 16, 1);
    block(ctx, '#ed686c', 2, -15, 4, 4);
    block(ctx, '#fa9390', 3, -14, 2, 2);
  } else if (sailor.id === 'wanderer') {
    block(ctx, '#332622', -8, -11, 16, 3);
    block(ctx, '#604637', -5, -15, 10, 6);
    block(ctx, coat, -6, -11, 12, 2);
    block(ctx, '#a0eed3', -7, -16, 3, 4);
  } else if (sailor.id === 'diva') {
    block(ctx, '#52304f', -6, -15, 12, 5);
    block(ctx, '#653956', -8, -13, 3, 12);
    block(ctx, '#653956', 5, -13, 3, 12);
    block(ctx, '#dcb173', -5, -12, 10, 2);
    block(ctx, '#f7d6a0', 3, -16, 2, 4);
  } else {
    block(ctx, '#1d294a', -7, -14, 14, 5);
    block(ctx, '#415581', -6, -16, 12, 4);
    block(ctx, coat, -7, -11, 14, 2);
    block(ctx, '#714938', -4, -4, 8, 3);
  }
  ctx.restore();
}

function paintPortraitBackground(ctx: Context, color: string) {
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.13;
  ctx.fillRect(0, 0, 64, 64);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#f4dca63d';
  ctx.beginPath();
  ctx.moveTo(4, 18);
  ctx.lineTo(4, 5);
  ctx.lineTo(17, 5);
  ctx.moveTo(47, 59);
  ctx.lineTo(59, 59);
  ctx.lineTo(59, 46);
  ctx.stroke();
}

export function drawPortrait(canvas: HTMLCanvasElement, sailor: Sailor) {
  const ctx = canvas.getContext('2d')!;
  canvas.dataset.sailor = sailor.id;
  paintPortraitBackground(ctx, sailor.color);
  shadow(ctx, 32, 55, 19, 4);
  sailorSprite(ctx, sailor, 32, 33, 1.8, 1, 0);
  if (sailor.id === 'captain') drawCaptainPortrait(canvas, () => paintPortraitBackground(ctx, sailor.color));
}

function textureCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d')! };
}

export const sailorFrame = { width: 32, height: 40 };
export const enemyFrame = { width: 32, height: 32 };

export function createSailorSheet(sailor: Sailor) {
  const { width, height } = sailorFrame;
  const { canvas, ctx } = textureCanvas(width * 3, height);
  [0, -1, 1].forEach((step, index) => {
    const x = width * (index + 0.5);
    shadow(ctx, x, 30, 14, 5);
    sailorSprite(ctx, sailor, x, 18, 1, 1, step);
  });
  return canvas;
}

export function createEnemySheet(kind: EnemyKind) {
  const { width, height } = enemyFrame;
  const frames = kind === 'jester' ? 12 : 4;
  const { canvas, ctx } = textureCanvas(width * frames, height * 2);
  for (let frame = 0; frame < frames; frame += 1) {
    const detached = frame >= 8 ? 'boots' : frame >= 4 ? 'gloves' : undefined;
    drawEnemy(ctx, width * (frame + 0.5), height / 2, frame % 2, frame % 4 >= 2, kind, detached);
  }
  const silhouette = ctx.getImageData(0, 0, canvas.width, height);
  for (let index = 0; index < silhouette.data.length; index += 4) {
    if (silhouette.data[index + 3] === 255) silhouette.data.fill(255, index, index + 3);
    else silhouette.data[index + 3] = 0;
  }
  ctx.putImageData(silhouette, 0, height);
  return canvas;
}

export function createPickupTexture(kind: 'coin' | 'gem' | 'equipment' | 'treasure' | 'ration' | 'compass' | 'powder') {
  const size = kind === 'treasure' ? 32 : 24;
  const { canvas, ctx } = textureCanvas(size, size);
  if (kind === 'coin') drawCoin(ctx, 12, 12);
  else if (kind === 'gem') drawGem(ctx, 12, 12);
  else if (kind === 'equipment') drawEquipmentChest(ctx);
  else if (kind === 'treasure') {
    shadow(ctx, 16, 25, 13, 4);
    block(ctx, '#261824', 2, 10, 28, 15);
    block(ctx, '#bc7748', 5, 7, 22, 16);
    block(ctx, '#fbd184', 5, 8, 22, 3);
    block(ctx, '#763840', 6, 12, 20, 9);
    block(ctx, '#df9f58', 7, 11, 3, 13);
    block(ctx, '#df9f58', 22, 11, 3, 13);
    block(ctx, '#ffe29a', 13, 13, 6, 6);
    block(ctx, '#372221', 15, 15, 2, 2);
  }
  else {
    shadow(ctx, 12, 20, 9, 3);
    if (kind === 'ration') {
      block(ctx, '#44292b', 3, 9, 18, 11);
      block(ctx, '#f6c37d', 6, 6, 12, 4);
      block(ctx, '#ce804b', 5, 9, 14, 8);
      block(ctx, '#fae2a0', 6, 10, 12, 3);
      block(ctx, '#fff0ba', 10, 7, 4, 2);
    } else if (kind === 'compass') {
      disk(ctx, '#322a2c', 12, 12, 9);
      disk(ctx, '#d9ad6b', 12, 12, 8);
      disk(ctx, '#24454b', 12, 12, 6);
      block(ctx, '#92f4f0', 11, 7, 2, 9);
      block(ctx, '#ed786c', 10, 12, 4, 4);
    } else {
      block(ctx, '#3a2828', 5, 7, 14, 13);
      block(ctx, '#ad6847', 7, 7, 10, 12);
      block(ctx, '#ffc078', 9, 8, 3, 10);
      block(ctx, '#474351', 5, 10, 14, 2);
      block(ctx, '#474351', 5, 16, 14, 2);
      block(ctx, '#efa94b', 13, 4, 6, 3);
      block(ctx, '#ffe8a1', 18, 3, 3, 3);
    }
  }
  return canvas;
}

function drawEquipmentChest(ctx: Context) {
  shadow(ctx, 12, 20, 10, 3);
  block(ctx, '#251722', 2, 7, 20, 13);
  block(ctx, '#ad7450', 4, 5, 16, 14);
  block(ctx, '#e2b171', 4, 6, 16, 2);
  block(ctx, '#68394a', 5, 9, 14, 8);
  block(ctx, '#3b2634', 5, 12, 14, 2);
  block(ctx, '#ebca78', 10, 10, 4, 6);
  block(ctx, '#fff0aa', 11, 11, 2, 2);
}

const groundColors = {
  meadow: ['#344b35', '#3f573980', '#263d2b', '#496145', '#607350', '#ae9c6e'],
  shore: ['#554637', '#8f78544e', '#423a31', '#766450', '#957a57', '#c3a97e'],
  woods: ['#232e2a', '#405c4780', '#1d2825', '#355240', '#4a6749', '#a88f72'],
  fen: ['#293b37', '#5b655360', '#23312d', '#405c4a', '#657757', '#99ab74'],
  ruins: ['#414048', '#63606c66', '#313139', '#595965', '#77727b', '#b19683'],
} as const;

export function createGroundTile(terrain: keyof typeof groundColors | 'vault', meadowArt?: { ground: HTMLImageElement; details?: HTMLImageElement }) {
  const tile = document.createElement('canvas');
  const imported = terrain === 'meadow' ? meadowArt : undefined;
  tile.width = imported?.ground.width ?? 340;
  tile.height = imported?.ground.height ?? 340;
  const grass = tile.getContext('2d')!;
  if (terrain === 'vault') {
    block(grass, '#221f2d', 0, 0, tile.width, tile.height);
    for (let row = 0; row < 8; row++) {
      for (let column = -1; column < 5; column++) {
        const x = column * 85 + (row % 2) * 42;
        const y = Math.floor(row * 42.5);
        block(grass, (row + column + 3) % 3 === 0 ? '#322d3c' : '#2b2836', x + 1, y + 1, 82, 40);
        block(grass, '#403747', x + 1, y + 1, 82, 1);
      }
    }
    return tile;
  }
  const [base, streak, shadowColor, grassColor, tip, flower] = groundColors[terrain];
  block(grass, base, 0, 0, tile.width, tile.height);
  let seed = 16;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  grass.globalAlpha = imported ? .60 : 1;
  const density = Math.round(230 * tile.width * tile.height / (340 * 340));
  for (let i = 0; i < density; i += 1) {
    const x = Math.floor(random() * tile.width);
    const y = Math.floor(random() * tile.height);
    if (i % 4 === 0) {
      block(grass, streak, x, y, 8 + random() * 16, 2);
      continue;
    }
    block(grass, shadowColor, x, y, 6, 2);
    block(grass, grassColor, x + 1, y - 4, 2, 4);
    block(grass, tip, x + 4, y - 6, 2, 5);
    if (i % 11 === 0) block(grass, flower, x + 4, y - 7, 2, 2);
  }
  if (imported) {
    grass.imageSmoothingEnabled = false;
    grass.globalAlpha = .72;
    grass.drawImage(imported.ground, 0, 0);
    if (imported.details) {
      grass.globalAlpha = .50;
      grass.drawImage(imported.details, 0, 0, tile.width, tile.height);
    }
  }
  return tile;
}

export function createMarkerTexture() {
  const { canvas, ctx } = textureCanvas(46, 50);
  const x = 22;
  const y = 36;
  shadow(ctx, x + 3, y + 5, 17, 5);
  block(ctx, '#1d2926', x - 2, y - 30, 5, 36);
  block(ctx, '#bba379', x, y - 29, 2, 34);
  block(ctx, '#732f3b', x + 2, y - 28, 19, 15);
  block(ctx, '#b1545a', x + 3, y - 28, 16, 2);
  block(ctx, '#e69a86', x + 9, y - 24, 4, 5);
  block(ctx, '#e69a86', x + 7, y - 23, 8, 2);
  block(ctx, '#7c8063', x - 15, y + 2, 8, 4);
  return canvas;
}

function drawEnemy(ctx: Context, x: number, y: number, step: number, hit: boolean, kind: EnemyKind, detached?: 'gloves' | 'boots') {
  if (kind === 'jester') {
    const cloth = '#4b3a61';
    const green = '#416856';
    const gold = '#dfb36b';
    shadow(ctx, x, y + 11, 14, 4);
    block(ctx, '#221b2d', x - 10, y - 6, 20, 18);
    block(ctx, green, x - 9, y - 1, 9, 12);
    block(ctx, cloth, x, y - 1, 9, 12);
    block(ctx, gold, x - 6, y + 2, 12, 2);
    block(ctx, gold, x - 2, y + 6, 4, 3);
    block(ctx, '#242237', x - 9, y - 10, 18, 11);
    block(ctx, hit ? '#fff2dc' : '#e0cbb5', x - 6, y - 9, 12, 9);
    block(ctx, '#322338', x - 5, y - 7, 10, 2);
    block(ctx, '#8a4a61', x - 3, y - 3, 6, 2);
    block(ctx, cloth, x - 12, y - 11, 13, 4);
    block(ctx, green, x - 1, y - 15, 10, 6);
    block(ctx, cloth, x - 12, y - 12, 5, 4);
    block(ctx, gold, x - 14, y - 8, 3, 3);
    block(ctx, gold, x + 8, y - 15, 3, 3);
    if (detached !== 'gloves') {
      block(ctx, '#e1ccb9', x - 14, y + 1, 5, 5);
      block(ctx, '#e1ccb9', x + 9, y + 1, 5, 5);
    }
    if (detached !== 'boots') {
      block(ctx, cloth, x - 8, y + 9 + step, 6, 4);
      block(ctx, green, x + 2, y + 10 - step, 6, 4);
    }
    return;
  }
  if (kind === 'guardian') {
    const armor = hit ? '#ffe8e1' : '#a4a0b8';
    shadow(ctx, x, y + 11, 15, 4);
    block(ctx, '#211626', x - 13, y - 8, 26, 21);
    block(ctx, '#582940', x - 12, y - 4, 24, 16);
    block(ctx, '#7c3b54', x - 9, y - 7, 18, 17);
    block(ctx, armor, x - 14, y - 6, 7, 6);
    block(ctx, armor, x + 7, y - 6, 7, 6);
    block(ctx, '#c28a7d', x - 9, y - 14, 3, 8);
    block(ctx, '#c28a7d', x + 6, y - 14, 3, 8);
    block(ctx, armor, x - 6, y - 10, 12, 11);
    block(ctx, '#342638', x - 5, y - 7, 10, 3);
    block(ctx, '#ff987f', x - 5, y - 6, 3, 1);
    block(ctx, '#ff987f', x + 2, y - 6, 3, 1);
    block(ctx, '#ffc59b', x - 2, y + 3, 4, 4);
    block(ctx, '#493c53', x - 8, y + 9 + step, 6, 4);
    block(ctx, '#493c53', x + 2, y + 10 - step, 6, 4);
    return;
  }
  if (kind === 'gunner' || kind === 'boss') {
    const boss = kind === 'boss';
    const coat = boss ? '#7f3844' : '#3a5276';
    const trim = boss ? '#e1a45c' : '#9b91d7';
    shadow(ctx, x, y + 10, 14, 5);
    block(ctx, '#25202b', x - 11, y - 8, 22, 19);
    block(ctx, coat, x - 9, y - 2, 18, 12);
    block(ctx, coat, x - 8, y + 8 + step, 5, 4);
    block(ctx, coat, x + 3, y + 9 - step, 5, 4);
    block(ctx, trim, x - 12, y - 11, 24, 5);
    block(ctx, trim, x - 7, y - 14, 14, 4);
    block(ctx, hit ? '#fff3dc' : '#c7b5a1', x - 6, y - 6, 12, 8);
    block(ctx, '#4e283f', x - 5, y - 4, 3, 2);
    block(ctx, '#4e283f', x + 2, y - 4, 3, 2);
    if (boss) {
      block(ctx, trim, x - 15, y - 2, 6, 7);
      block(ctx, trim, x + 9, y - 2, 6, 7);
      block(ctx, '#ffc077', x - 2, y + 3, 4, 4);
    } else {
      block(ctx, '#1d1e2b', x + 7, y, 8, 5);
      block(ctx, '#f476a7', x + 13, y, 2, 4);
    }
    return;
  }
  if (kind === 'runner') {
    shadow(ctx, x, y + 9, 10, 4);
    block(ctx, '#2a1534', x - 9, y - 7, 18, 15);
    block(ctx, '#754275', x - 7, y - 10, 14, 8);
    block(ctx, hit ? '#fff3dc' : '#bd759b', x - 5, y - 7, 10, 7);
    block(ctx, '#ffe09d', x - 4, y - 4, 3, 2);
    block(ctx, '#ffe09d', x + 2, y - 4, 3, 2);
    block(ctx, '#b05679', x - 7, y + 2, 14, 3);
    block(ctx, '#623764', x - 6, y + 7 + step, 4, 4);
    block(ctx, '#623764', x + 2, y + 8 - step, 4, 4);
    return;
  }
  if (kind === 'armored') {
    shadow(ctx, x, y + 10, 15, 5);
    block(ctx, '#292322', x - 14, y - 7, 28, 18);
    block(ctx, '#98714c', x - 12, y - 5, 24, 11);
    block(ctx, '#d3a26a', x - 14, y - 6, 6, 5);
    block(ctx, '#d3a26a', x + 8, y - 6, 6, 5);
    block(ctx, '#6a5045', x - 8, y - 12, 16, 13);
    block(ctx, hit ? '#fff3dc' : '#cbb48c', x - 6, y - 10, 12, 9);
    block(ctx, '#342829', x - 5, y - 6, 10, 3);
    block(ctx, '#fba77c', x - 4, y - 5, 2, 2);
    block(ctx, '#fba77c', x + 2, y - 5, 2, 2);
    block(ctx, '#6e4d3b', x - 9, y + 7 + step, 7, 5);
    block(ctx, '#6e4d3b', x + 2, y + 8 - step, 7, 5);
    return;
  }
  shadow(ctx, x, y + 9, 13, 5);
  block(ctx, '#10151f', x - 11, y - 10, 22, 20);
  block(ctx, '#4e6075', x - 10, y + 1, 20, 7);
  block(ctx, '#7b654e', x - 7, y + 7 + step, 5, 4);
  block(ctx, '#7b654e', x + 2, y + 8 - step, 5, 4);
  block(ctx, hit ? '#fff3dc' : '#9daeb3', x - 8, y - 9, 16, 12);
  block(ctx, '#5d7186', x - 8, y - 11, 16, 4);
  block(ctx, '#202632', x - 5, y - 5, 4, 4);
  block(ctx, '#202632', x + 1, y - 5, 4, 4);
  block(ctx, '#ef9879', x - 4, y - 5, 2, 2);
  block(ctx, '#ef9879', x + 2, y - 5, 2, 2);
  block(ctx, '#343847', x - 2, y, 4, 2);
}

function drawCoin(ctx: Context, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#3b2634';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(9, 0);
  ctx.lineTo(0, 10);
  ctx.lineTo(-9, 0);
  ctx.closePath();
  ctx.fill();
  disk(ctx, '#b6793e', 0, 0, 6.8);
  disk(ctx, '#f8cf65', -0.5, -0.75, 5.5);
  block(ctx, '#ffe5a2', -1, -4, 2, 7);
  ctx.restore();
}

function drawGem(ctx: Context, x: number, y: number) {
  shadow(ctx, x, y + 4, 7, 3);
  block(ctx, '#183b36', x - 5, y - 4, 10, 9);
  block(ctx, '#76eac5', x - 2, y - 7, 4, 14);
  block(ctx, '#3cb9a4', x - 4, y - 3, 8, 6);
  block(ctx, '#c8ffe0', x - 1, y - 5, 2, 6);
}

