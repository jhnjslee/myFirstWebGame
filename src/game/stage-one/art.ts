import type Phaser from 'phaser';
import { groundKinds, type GroundKind } from './auto-tile';
import { biomes, regionIds, terrainNoise, worldHash } from './biomes';
import { bankPitch, bankStride, shadeSamples, tileKind, tileVariant, type StageOneChunk } from './chunk-generator';
import { stageOneChunk, stageOneChunkTiles, stageOneTile } from './layout';
import { legacyProps, propAtlas } from './props';

const assets = import.meta.glob<string>([
  '../../assets/stages/meadow/world/objects/*.png',
  '../../assets/stages/meadow/world/tiles/{grass,dirt,stone,water}.png',
  '../../assets/stages/meadow/{01_terrain,04_paths,07_plants_flowers,11_pirate_camp,12_buildings,13_fences_walls_gates,15_docks,18_environment_decor}.png',
], { eager: true, query: '?url', import: 'default' });
const prefix = '../../assets/stages/meadow/';
export const worldPropAtlas = 'stage-one-props';
export const worldGlow = 'stage-one-glow';
export const worldFog = 'stage-one-fog';
export const worldShadow = 'stage-one-shadow';

function canvas(width: number, height = width) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  const context = image.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingEnabled = false;
  return { image, context };
}

async function decode(path: string) {
  const image = new Image();
  image.src = assets[prefix + path];
  await image.decode();
  return image;
}

function removeMatte(context: CanvasRenderingContext2D, width: number, height: number, matte: Uint8ClampedArray) {
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;
  const pending: number[] = [];
  const clear = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const index = (y * width + x) * 4;
    if (!data[index + 3]) return;
    if (Math.abs(data[index] - matte[0]) + Math.abs(data[index + 1] - matte[1]) + Math.abs(data[index + 2] - matte[2]) > 34) return;
    data[index + 3] = 0;
    pending.push(index / 4);
  };
  for (let x = 0; x < width; x++) { clear(x, 0); clear(x, height - 1); }
  for (let y = 0; y < height; y++) { clear(0, y); clear(width - 1, y); }
  while (pending.length) {
    const index = pending.pop()!;
    const x = index % width;
    const y = Math.floor(index / width);
    clear(x - 1, y); clear(x + 1, y); clear(x, y - 1); clear(x, y + 1);
  }
  context.putImageData(pixels, 0, 0);
}

function removeFragments(context: CanvasRenderingContext2D, width: number, height: number) {
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;
  const seen = new Uint8Array(width * height);
  let largest: number[] = [];
  for (let seed = 0; seed < seen.length; seed++) {
    if (seen[seed] || data[seed * 4 + 3] < 44) continue;
    const component = [seed];
    seen[seed] = 1;
    for (let cursor = 0; cursor < component.length; cursor++) {
      const n = component[cursor];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = n % width + dx;
        const y = Math.floor(n / width) + dy;
        const j = y * width + x;
        if (x < 0 || y < 0 || x >= width || y >= height || seen[j] || data[j * 4 + 3] < 44) continue;
        seen[j] = 1;
        component.push(j);
      }
    }
    if (component.length > largest.length) largest = component;
  }
  const keep = new Uint8Array(seen.length);
  for (const index of largest) keep[index] = 1;
  for (let index = 0; index < keep.length; index++) if (!keep[index]) data[index * 4 + 3] = 0;
  context.putImageData(pixels, 0, 0);
}

async function propImages() {
  const paths = [...new Set(Object.values(legacyProps).map(([name]) => name))];
  const [objects, categories] = await Promise.all([
    Promise.all(Object.entries(propAtlas).map(async ([name, spec]) => [name, await decode(`world/objects/${name}.png`), spec.width, spec.height] as const)),
    Promise.all(paths.map(async (name) => [name, await decode(name)] as const)).then((images) => new Map(images)),
  ]);
  const prepared = objects.map(([name, image, width, height]) => {
    const prop = canvas(width, height);
    prop.context.drawImage(image, 0, 0);
    if (['oak_large', 'oak_small', 'pine_a', 'pine_b', 'dead_tree', 'navy_flag_small', 'watchtower'].includes(name)) {
      removeFragments(prop.context, width, height);
    }
    return [name, prop.image] as const;
  });
  for (const [name, [sheet, x, y, width, height]] of Object.entries(legacyProps)) {
    const image = categories.get(sheet)!;
    const prop = canvas(width, height);
    const sample = canvas(1);
    sample.context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
    prop.context.drawImage(image, x, y, width, height, 0, 0, width, height);
    removeMatte(prop.context, width, height, sample.context.getImageData(0, 0, 1, 1).data);
    prepared.push([name, prop.image]);
  }
  return prepared;
}

function registerProps(textures: Phaser.Textures.TextureManager, props: readonly (readonly [string, HTMLCanvasElement])[]) {
  const pitch = 140;
  const atlas = canvas(pitch * 7, pitch * Math.ceil(props.length / 7));
  const frames = props.map(([name, image], index) => {
    const left = index % 7 * pitch;
    const top = Math.floor(index / 7) * pitch;
    atlas.context.drawImage(image, left, top);
    return { name, left, top, width: image.width, height: image.height };
  });
  const texture = textures.addCanvas(worldPropAtlas, atlas.image)!;
  for (const { name, left, top, width, height } of frames) texture.add(name, 0, left, top, width, height);
  return new Map(props);
}

function atmosphere(textures: Phaser.Textures.TextureManager) {
  const glow = canvas(96);
  const light = glow.context.createRadialGradient(48, 48, 1, 48, 48, 47);
  light.addColorStop(0, '#ffc16d83');
  light.addColorStop(.42, '#ffa95735');
  light.addColorStop(1, '#f38b4300');
  glow.context.fillStyle = light;
  glow.context.fillRect(0, 0, 96, 96);
  textures.addCanvas(worldGlow, glow.image);
  const mist = canvas(128);
  const haze = mist.context.createRadialGradient(64, 64, 26, 64, 64, 89);
  haze.addColorStop(0, '#ffffff00');
  haze.addColorStop(.67, '#ffffff18');
  haze.addColorStop(1, '#ffffffa0');
  mist.context.fillStyle = haze;
  mist.context.fillRect(0, 0, 128, 128);
  textures.addCanvas(worldFog, mist.image);
  const shadow = canvas(48, 24);
  shadow.context.save();
  shadow.context.scale(1, .5);
  const shade = shadow.context.createRadialGradient(24, 24, 1, 24, 24, 24);
  shade.addColorStop(0, '#0a100c87');
  shade.addColorStop(1, '#0a100c00');
  shadow.context.fillStyle = shade;
  shadow.context.fillRect(0, 0, 48, 48);
  shadow.context.restore();
  textures.addCanvas(worldShadow, shadow.image);
}

export class StageOneArt {
  private readonly pixels: Uint8ClampedArray[];
  private readonly detailPixels: Uint8ClampedArray[][];
  private readonly shade = canvas(shadeSamples);
  private readonly shadeFrame = this.shade.context.createImageData(shadeSamples, shadeSamples);
  private readonly colors = regionIds.map((id) => Number(`0x${biomes[id].tint.slice(1)}`));

  constructor(private readonly ground: HTMLImageElement[], private readonly props: Map<string, HTMLCanvasElement>,
    private readonly details: HTMLCanvasElement[][]) {
    this.pixels = ground.map((image) => {
      const strip = canvas(image.width, stageOneTile);
      strip.context.drawImage(image, 0, 0);
      return strip.context.getImageData(0, 0, image.width, stageOneTile).data;
    });
    this.detailPixels = details.map((group) => group.map((image) => image.getContext('2d')!.getImageData(0, 0, stageOneTile, stageOneTile).data));
  }

  private paintBank(bank: Uint8Array, variant: number, image: ImageData, accent: number) {
    const stripWidth = this.ground[0].width;
    const material = accent & 3;
    const detail = this.detailPixels[material - 1]?.[variant % 3];
    const amount = (accent >>> 2) / 63 * .36;
    for (let y = 0; y < stageOneTile; y++) for (let x = 0; x < stageOneTile; x++) {
      const cell = (1 + Math.floor(y / bankPitch)) * bankStride + 1 + Math.floor(x / bankPitch);
      const noise = worldHash(x, y, variant + 721);
      const hx = x % bankPitch === 0 ? -1 : x % bankPitch === bankPitch - 1 ? 1 : 0;
      const hy = y % bankPitch === 0 ? -bankStride : y % bankPitch === bankPitch - 1 ? bankStride : 0;
      const kind = bank[cell + ((noise & 3) === 0 ? hx : (noise & 3) === 1 ? hy : 0)];
      const source = (y * stripWidth + variant * stageOneTile + x) * 4;
      const output = (y * stageOneTile + x) * 4;
      const color = this.pixels[kind];
      const shore = kind === 3 && (bank[cell - 1] !== 3 || bank[cell + 1] !== 3 || bank[cell - bankStride] !== 3 || bank[cell + bankStride] !== 3)
        && (noise & 3) !== 0;
      const ripple = shore ? (noise & 7) - 3 : 0;
      const mix = detail && kind === (material === 3 ? 2 : 1) ? amount : 0;
      image.data[output] = shore ? 56 + ripple : color[source] * (1 - mix) + (detail?.[output] ?? 0) * mix;
      image.data[output + 1] = shore ? 69 + ripple * 2 : color[source + 1] * (1 - mix) + (detail?.[output + 1] ?? 0) * mix;
      image.data[output + 2] = shore ? 55 + ripple : color[source + 2] * (1 - mix) + (detail?.[output + 2] ?? 0) * mix;
      image.data[output + 3] = 255;
    }
  }

  private paintShade(context: CanvasRenderingContext2D, tones: Uint8Array) {
    const { shade, shadeFrame } = this;
    const data = shadeFrame.data;
    for (let index = 0; index < tones.length; index += 2) {
      const color = this.colors[tones[index]];
      const pixel = index * 2;
      data[pixel] = (color >>> 16) * .52;
      data[pixel + 1] = (color >>> 8 & 255) * .63;
      data[pixel + 2] = (color & 255) * .67;
      data[pixel + 3] = tones[index + 1];
    }
    shade.context.putImageData(shadeFrame, 0, 0);
    context.imageSmoothingEnabled = true;
    context.drawImage(shade.image, -stageOneTile / 2, -stageOneTile / 2, stageOneChunk + stageOneTile, stageOneChunk + stageOneTile);
    context.imageSmoothingEnabled = false;
  }

  render(chunk: StageOneChunk) {
    const tile = canvas(stageOneChunk);
    const ctx = tile.context;
    const border = ctx.createImageData(stageOneTile, stageOneTile);
    const size = stageOneChunkTiles;
    for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      const index = row * size + col;
      const value = chunk.ground[index];
      const variant = tileVariant(value);
      const kind = tileKind(value);
      const accent = chunk.accents[index];
      const x = col * stageOneTile;
      const y = row * stageOneTile;
      const bank = chunk.banks.get(index);
      if (bank) {
        this.paintBank(bank, variant, border, accent);
        ctx.putImageData(border, x, y);
      } else {
        ctx.drawImage(this.ground[kind], variant * 32, 0, 32, 32, x, y, 32, 32);
        if (accent) {
          ctx.globalAlpha = (accent >>> 2) / 63 * .36;
          ctx.drawImage(this.details[(accent & 3) - 1][variant % 3], x, y);
          ctx.globalAlpha = 1;
        }
      }
      const random = worldHash(chunk.x / 32 + col, chunk.y / 32 + row, 233);
      const besideTrack = Boolean(bank && bank.some((cell) => cell !== 0));
      if (kind === 0 && random % (besideTrack ? 13 : 33) === 1
        && terrainNoise(chunk.x + x, chunk.y + y, 140, 913) > .44) {
        const flower = this.props.get(['wild_white', 'wild_yellow', 'wild_purple', 'reeds'][random % 4])!;
        ctx.globalAlpha = .70;
        ctx.drawImage(flower, x + ((random >>> 7) & 15), y + ((random >>> 3) & 15), 9 + (random & 3), 9);
        ctx.globalAlpha = 1;
      }
    }
    this.paintShade(ctx, chunk.tones);
    return tile.image;
  }
}

async function loadGroundDetails() {
  const [terrain, paths] = await Promise.all([decode('01_terrain.png'), decode('04_paths.png')]);
  return [
    { image: terrain, x: 15, y: 135, stride: 60, size: 32 },
    { image: terrain, x: 195, y: 135, stride: 60, size: 32 },
    { image: paths, x: 4, y: 130, stride: 63, size: 50 },
  ].map(({ image, x, y, stride, size }) => Array.from({ length: 3 }, (_, index) => {
    const tile = canvas(stageOneTile);
    tile.context.drawImage(image, x + index * stride, y, size, size, 0, 0, stageOneTile, stageOneTile);
    return tile.image;
  }));
}

export async function loadStageOneArt(textures: Phaser.Textures.TextureManager) {
  const [ground, props, details] = await Promise.all([
    Promise.all(groundKinds.map((kind: GroundKind) => decode(`world/tiles/${kind}.png`))), propImages(), loadGroundDetails(),
  ]);
  const frames = registerProps(textures, props);
  atmosphere(textures);
  return new StageOneArt(ground, frames, details);
}
