import Phaser from 'phaser';
import type { BattleView, Point } from '../stages';
import { worldFog, worldGlow, worldPropAtlas, worldShadow, type StageOneArt } from './art';
import { biomes } from './biomes';
import { chunkKey, type StageOneChunk } from './chunk-generator';
import { chunksIn } from './chunk-manager';
import { stageOneChunk, stageOneRenderMargin } from './layout';
import { patchProps, propTint } from './props';
import type { WorldManager } from './world-manager';

type Image = Phaser.GameObjects.Image;
interface CachedChunk { image: Image; texture: string; used: number }
const maxRasterChunks = 9;
export const worldDepth = (y: number) => 1.1 + y / 65536;

export class ChunkRenderer {
  private readonly cache = new Map<string, CachedChunk>();
  private readonly objects: Image[] = [];
  private readonly shadows: Image[] = [];
  private readonly lights: Image[] = [];
  private readonly fog: Image;
  private frame = 0;
  private lastBounds = '';
  private propCount = 0;
  private glowCount = 0;
  private renderMs = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly art: StageOneArt) {
    this.fog = scene.add.image(0, 0, worldFog).setOrigin(0).setScrollFactor(0).setDepth(8).setVisible(false);
  }

  private paint(chunk: StageOneChunk) {
    const started = performance.now();
    const texture = `stage-one-chunk-${chunk.key}`;
    this.scene.textures.addCanvas(texture, this.art.render(chunk));
    const image = this.scene.add.image(chunk.x, chunk.y, texture).setOrigin(0).setDepth(-20);
    this.renderMs = performance.now() - started;
    const entry = { image, texture, used: this.frame };
    this.cache.set(chunk.key, entry);
    return entry;
  }

  private evict(key: string) {
    const chunk = this.cache.get(key);
    if (!chunk) return;
    chunk.image.destroy();
    this.scene.textures.remove(chunk.texture);
    this.cache.delete(key);
  }

  private sprite(list: Image[], index: number, texture: string) {
    const image = list[index] ?? this.scene.add.image(0, 0, texture);
    list[index] = image;
    return image.setVisible(true);
  }

  update(world: WorldManager, view: BattleView, player: Point, elapsed: number, reduced: boolean, prime = false) {
    this.frame++;
    const visible = new Set(chunksIn(view).map(({ x, y }) => chunkKey(x, y)));
    const cx = view.x + view.width / 2;
    const cy = view.y + view.height / 2;
    const desired = chunksIn(view, stageOneRenderMargin).map(({ x, y }) => chunkKey(x, y))
      .map((key) => world.chunks.loaded.get(key)).filter((chunk): chunk is StageOneChunk => Boolean(chunk));
    desired.sort((a, b) => Number(visible.has(b.key)) - Number(visible.has(a.key))
      || Math.hypot(a.x + stageOneChunk / 2 - cx, a.y + stageOneChunk / 2 - cy) - Math.hypot(b.x + stageOneChunk / 2 - cx, b.y + stageOneChunk / 2 - cy));
    const cacheLimit = view.width <= 600 ? 6 : maxRasterChunks;
    const ready = desired.slice(0, cacheLimit);
    const keys = new Set(ready.map(({ key }) => key));
    for (const [key, entry] of this.cache) {
      if (!world.chunks.wanted.has(key)) this.evict(key);
      else entry.image.setVisible(visible.has(key));
    }
    const spare = () => [...this.cache.entries()].filter(([key]) => !keys.has(key))
      .sort((a, b) => a[1].used - b[1].used)[0];
    while (this.cache.size > cacheLimit) {
      const entry = spare();
      if (!entry) break;
      this.evict(entry[0]);
    }
    let budget = prime ? cacheLimit : 1;
    for (const chunk of ready) {
      let entry = this.cache.get(chunk.key);
      if (!entry && budget > 0) {
        if (this.cache.size >= cacheLimit) {
          const entry = spare();
          if (entry) this.evict(entry[0]);
        }
        if (this.cache.size < cacheLimit) {
          entry = this.paint(chunk);
          budget--;
        }
      }
      if (entry) {
        entry.used = this.frame;
        entry.image.setVisible(visible.has(chunk.key));
      }
    }

    const signature = `${world.chunks.revision}:${world.state.destroyed.size}:${Math.floor(view.x / 18)},${Math.floor(view.y / 18)}:${view.width},${view.height}`;
    const bounds = { left: view.x - 190, right: view.x + view.width + 190, top: view.y - 75, bottom: view.y + view.height + 190 };
    if (signature !== this.lastBounds) {
      this.lastBounds = signature;
      let props = 0, shadows = 0, lights = 0;
      for (const chunk of desired) for (const prop of chunk.props) {
        if (world.state.destroyed.has(prop.id) || prop.x < bounds.left || prop.x > bounds.right || prop.y < bounds.top || prop.y > bounds.bottom) continue;
        const floor = patchProps.has(prop.art) || prop.art === 'bridge';
        const object = this.sprite(this.objects, props++, worldPropAtlas).setFrame(prop.art)
          .setPosition(prop.x, prop.y).setOrigin(.5, 1).setScale(floor && prop.art !== 'bridge' ? prop.scale * .54 : prop.scale);
        object.setTint(propTint[prop.art] ?? 0xffffff);
        if (prop.art === 'bridge') object.setDisplaySize(object.displayWidth, 51);
        object.setDepth(floor ? -16 : worldDepth(prop.y));
        if (!floor) {
          this.sprite(this.shadows, shadows++, worldShadow).setPosition(prop.x, prop.y - 3)
            .setDisplaySize(Math.max(12, object.displayWidth * .87), Math.max(7, object.displayWidth * .27)).setDepth(-12);
        }
        if (prop.art === 'campfire' || prop.art === 'torch') {
          this.sprite(this.lights, lights++, worldGlow).setPosition(prop.x, prop.y - (prop.art === 'torch' ? 32 : 14))
            .setBlendMode(Phaser.BlendModes.ADD).setScale(prop.art === 'torch' ? 1 : 1.34).setDepth(7.5);
        }
      }
      for (let i = props; i < this.objects.length; i++) this.objects[i].setVisible(false);
      for (let i = shadows; i < this.shadows.length; i++) this.shadows[i].setVisible(false);
      for (let i = lights; i < this.lights.length; i++) this.lights[i].setVisible(false);
      this.propCount = props;
      this.glowCount = lights;
    }
    for (let i = 0; i < this.propCount; i++) {
      const object = this.objects[i];
      const overPlayer = object.depth > worldDepth(player.y) && Math.abs(object.x - player.x) < object.displayWidth * .43
        && player.y > object.y - object.displayHeight + 3;
      object.setAlpha(overPlayer ? .49 : 1);
    }
    for (let i = 0; i < this.glowCount; i++) this.lights[i].setAlpha(reduced ? .57 : .66 + Math.sin(elapsed * 5 + i * 2) * .12);
    const camera = this.scene.cameras.main;
    this.fog.setVisible(true).setDisplaySize(view.width, view.height)
      .setPosition((camera.width - view.width) / 2, (camera.height - view.height) / 2)
      .setTint(Number(`0x${biomes[world.region].fog.slice(1)}`)).setAlpha(world.region === 'forest' || world.region === 'lake' ? .62 : .34);
  }

  stats() {
    return { raster: this.cache.size, visible: [...this.cache.values()].filter(({ image }) => image.visible).length,
      props: this.propCount, rasterMs: this.renderMs, textureMiB: this.cache.size * stageOneChunk ** 2 * 4 / 2 ** 20 };
  }

  clear() {
    for (const key of this.cache.keys()) this.evict(key);
    for (const image of [...this.objects, ...this.shadows, ...this.lights]) image.setVisible(false);
    this.propCount = 0;
    this.glowCount = 0;
    this.lastBounds = '';
    this.fog.setVisible(false);
  }
}
