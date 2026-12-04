import Phaser from 'phaser';
import captainSweepUrl from '../assets/pixellab/captain-sweep.png';
import enemyHitUrl from '../assets/pixellab/enemy-hit.png';
import { captainFrameSize, captainSideFrame, captainSlashFrames, captainSlashUrl, captainTurnaroundUrl, captainWalkPose, captainWalkSheets } from './captain-art';
import { sailors } from './characters';
import { enemyKinds, type EnemyKind } from './enemies';
import { fieldItemIds, fieldItems } from './field-items';
import { guardCaptainPatterns, guardDashHalfWidth, guardSweepHalfAngle } from './guard-captain';
import { guardAttacksKey, guardBodyScale, guardEffectFrame, guardFlashKey, guardMotionKey, guardPose, loadGuardCaptainArt } from './guard-captain-art';
import { volleyAngle } from './guardian';
import { gloveAngle, jesterPatterns } from './jester';
import { loadNavyArt, navyFeet, navyFrame, navyScale, navyTexture } from './navy-art';
import { conscriptChargeSpeed, navyPatterns, recruitHalfSweep, type NavyAction } from './navy-enemies';
import {
  createEnemySheet, createGroundTile, createPickupTexture, createSailorSheet, enemyFrame, sailorFrame,
} from './pixel-art';
import { loadStageOneArt } from './stage-one/art';
import { ChunkRenderer, worldDepth } from './stage-one/chunk-renderer';
import { fortArena, stageOneRegions } from './stage-one/layout';
import { specialAttacks } from './special-attacks';
import { clamp, type BattleView, type Point, type Stage } from './stages';
import { activeBoss, enemyFlashDuration, enemyHitDuration, enemyWindup, playerMaxMana, slashHalfAngle, thrustHalfWidth, updateMeadow, type Run } from './survival';

type Image = Phaser.GameObjects.Image;
type Graphics = Phaser.GameObjects.Graphics;
type Camera = Phaser.Cameras.Scene2D.Camera;
type StepRun = (run: Run, seconds: number, view: BattleView) => void;

const guardianColors = { 1: 0xffad79, 2: 0xd9a9ff, 3: 0xff758c };
const guardCaptainHealthColors = [0xffae67, 0xf26776];
const guardianHealthColors = Object.values(guardianColors);
const miniBossHealthColors = [0xf17682];
const healthPerCell = 10;
const lowHealthRatio = .30;
const enemyScales: Record<EnemyKind, number> = {
  wraith: 1, runner: 1, armored: 1, gunner: 1, conscript: 1, recruit: 1,
  boss: 2.35, jester: 2.35, 'guard-captain': 2.55, guardian: 3,
};
const inkFrame = 'ink';

export class BattleScene extends Phaser.Scene {
  private run?: Run;
  private ready = false;
  private captainArt = false;
  private guardArt?: Promise<void>;
  private navyArt?: Promise<void>;
  private stageOneArt?: Promise<ChunkRenderer>;
  private chunkRenderer?: ChunkRenderer;
  private readonly frameTimes: number[] = [];
  private readonly updateTimes: number[] = [];
  private renderActors = 0;
  private ground!: Phaser.GameObjects.TileSprite;
  private border!: Graphics;
  private terrain!: Graphics;
  private terrainRevision = -1;
  private player!: Phaser.GameObjects.Sprite;
  private playerRing!: Phaser.GameObjects.Ellipse;
  private effects!: Graphics;
  private actorMeters!: Graphics;
  private minimap!: Graphics;
  private readonly enemies: Image[] = [];
  private readonly pickups: Image[] = [];
  private readonly effectSprites: Image[] = [];

  constructor(private readonly stepRun: StepRun, private readonly reducedEffects: () => boolean, private readonly onReady: () => void) {
    super('battle');
  }

  preload() {
    this.load.image('captain-turnaround-source', captainTurnaroundUrl);
    this.load.spritesheet('captain-slash', captainSlashUrl, { frameWidth: captainFrameSize, frameHeight: captainFrameSize });
    for (const [key, url] of Object.entries(captainWalkSheets)) {
      this.load.spritesheet(key, url, { frameWidth: captainFrameSize, frameHeight: captainFrameSize });
    }
    this.load.image('captain-sweep', captainSweepUrl);
    this.load.image('enemy-impact', enemyHitUrl);
  }

  create() {
    this.addPixelArt();
    this.ground = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'ground-meadow').setOrigin(0).setScrollFactor(0).setDepth(-10);
    this.border = this.add.graphics();
    this.terrain = this.add.graphics().setDepth(-4);

    this.playerRing = this.add.ellipse(0, 0, 36, 16).setDepth(4);
    this.player = this.add.sprite(0, 0, `sailor-${sailors[0].id}`, 0).setScale(1.13).setDepth(5);
    this.effects = this.add.graphics().setDepth(3);
    this.actorMeters = this.add.graphics().setDepth(6);
    this.minimap = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncCamera, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resizeView, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.resizeView, this));
    this.ready = true;
    if (this.run) this.resetView(this.run);
    else this.scene.sleep();
    this.onReady();
  }

  setRun(run?: Run) {
    if (this.run && this.run !== run) {
      this.run.world?.stageOne?.chunks.dispose();
      this.chunkRenderer?.clear();
    }
    this.run = run;
    this.frameTimes.length = 0;
    this.updateTimes.length = 0;
    if (!this.ready) return;
    if (!run) {
      this.player.anims.stop();
      this.scene.sleep();
      return;
    }
    this.scene.wake();
    this.scale.getParentBounds();
    this.scale.refresh();
    this.resetView(run);
  }

  async prepareStage(stage: Stage) {
    if (stage.kind !== 'survival') return;
    if (stage.biome === 'meadow') {
      this.stageOneArt ??= loadStageOneArt(this.textures).then((art) => new ChunkRenderer(this, art)).catch((error: unknown) => {
        this.stageOneArt = undefined;
        throw error;
      });
      this.navyArt ??= loadNavyArt(this.textures).catch((error: unknown) => {
        this.navyArt = undefined;
        console.warn('Could not load the navy sprites.', error);
      });
    }
    if (stage.finalBoss === 'guard-captain') {
      this.guardArt ??= loadGuardCaptainArt(this.textures).catch((error: unknown) => {
        this.guardArt = undefined;
        console.warn('Could not load the guard captain art.', error);
      });
    }
    await Promise.all([
      stage.biome === 'meadow' ? this.stageOneArt?.then((renderer) => { this.chunkRenderer = renderer; }) : undefined,
      stage.biome === 'meadow' ? this.navyArt : undefined,
      stage.finalBoss === 'guard-captain' ? this.guardArt : undefined,
    ]);
  }

  worldAim(pointer: Point): Point | undefined {
    if (!this.ready) return;
    const bounds = this.game.canvas.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    const camera = this.cameras.main;
    const x = (pointer.x - bounds.left) * camera.width / bounds.width;
    const y = (pointer.y - bounds.top) * camera.height / bounds.height;
    return camera.getWorldPoint(x, y);
  }

  update(_time: number, delta: number) {
    const run = this.run;
    if (!run || run.phase !== 'playing') {
      this.player.anims.pause();
      return;
    }
    const started = run.world?.stageOne ? performance.now() : undefined;
    this.stepRun(run, delta / 1000, this.cameras.main.worldView);
    this.drawTerrain(run);
    this.syncActors(run);
    this.drawEffects(run);
    if (started !== undefined) {
      this.frameTimes.push(this.game.loop.rawDelta);
      this.updateTimes.push(performance.now() - started);
      if (this.frameTimes.length > 120) {
        this.frameTimes.shift();
        this.updateTimes.shift();
      }
    }
  }

  private resizeView() {
    const { width, height } = this.scale.baseSize;
    if (width < 1 || height < 1) return;
    const camera = this.cameras.main;
    if (camera.width !== width || camera.height !== height) camera.setSize(width, height);
    this.ground.setSize(width, height);
    if (this.run) {
      camera.setZoom(this.worldZoom(this.run));
      updateMeadow(this.run, camera);
      camera.preRender();
      this.run.world?.stageOne?.prime(camera.worldView);
      this.drawTerrain(this.run, true);
    }
    this.syncCamera(camera);
  }

  private worldZoom(run: Run) {
    const { width, height } = this.cameras.main;
    return run.world?.stageOne ? Math.max(1, width / 2000, height / 2000) : 1;
  }

  stageOneMetrics() {
    const run = this.run;
    const chunks = run?.world?.stageOne?.chunks;
    if (!run || !chunks || !this.chunkRenderer) return;
    const samples = [...this.frameTimes].sort((a, b) => a - b);
    const averageMs = samples.reduce((total, ms) => total + ms, 0) / Math.max(1, samples.length);
    const updateMs = this.updateTimes.reduce((total, ms) => total + ms, 0) / Math.max(1, this.updateTimes.length);
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: averageMs ? 1000 / averageMs : 0, averageMs, updateMs, p95Ms: samples[Math.ceil(samples.length * .95) - 1] ?? 0,
      active: chunks.active.size, loaded: chunks.loaded.size, prefetch: chunks.wanted.size,
      enemies: run.enemies.length, activeEnemies: run.enemies.filter((enemy) => run.world?.stageOne?.active(enemy)).length,
      heapMiB: heap && heap.usedJSHeapSize / 2 ** 20,
      buildMs: chunks.lastBuildMs, renderActors: this.renderActors, ...this.chunkRenderer.stats(),
    };
  }

  private resetView(run: Run) {
    this.player.anims.stop();
    this.player.setTexture(`sailor-${run.sailor.id}`, 0).setOrigin(.5).setScale(1.13).setFlipX(false);
    const camera = this.cameras.main;
    camera.setZoom(this.worldZoom(run));
    this.border.clear();
    const ground = run.stage.kind === 'boss' ? 'vault' : run.stage.biome;
    const map = run.world?.stageOne;
    const groundKey = `ground-${ground}`;
    if (!this.textures.exists(groundKey)) this.textures.addCanvas(groundKey, createGroundTile(ground));
    this.ground.setTexture(groundKey).setVisible(!map);
    if (run.stage.kind === 'survival' && !map) camera.removeBounds();
    else {
      if (!map) {
        this.border.lineStyle(34, 0x17131f).strokeRect(0, 0, run.stage.width, run.stage.height);
        this.border.lineStyle(4, 0x91616c).strokeRect(17, 17, run.stage.width - 34, run.stage.height - 34);
      }
      camera.setBounds(0, 0, run.stage.width, run.stage.height);
    }
    this.terrainRevision = -1;
    this.syncActors(run);
    camera.centerOn(run.player.x, run.player.y).startFollow(this.player, true);
    camera.preRender();
    updateMeadow(run, camera.worldView);
    map?.prime(camera.worldView);
    this.drawTerrain(run, true);
    this.drawEffects(run);
    this.syncCamera(camera);
  }

  private drawTerrain(run: Run, prime = false) {
    const world = run.world;
    if (world?.stageOne) {
      if (this.terrainRevision === -1) this.terrain.clear();
      this.terrainRevision = 0;
      this.chunkRenderer?.update(world.stageOne, this.cameras.main.worldView, run.player, run.elapsed, this.reducedEffects(), prime);
      return;
    }
    const revision = run.world?.revision ?? 0;
    if (this.terrainRevision === revision) return;
    this.terrainRevision = revision;
    const g = this.terrain.clear();
    if (run.stage.kind === 'boss') {
      const x = run.stage.width / 2;
      const y = run.stage.height / 2;
      g.lineStyle(3, 0x634c60).strokeCircle(x, y, 208).strokeCircle(x, y, 218);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const px = x + Math.cos(angle) * 208;
        const py = y + Math.sin(angle) * 208;
        g.fillStyle(0xa07079).fillCircle(px, py, 6);
      }
    }
    for (const chunk of world?.chunks.values() ?? []) {
      for (const point of chunk.flowers) {
        g.fillStyle(0x698157).fillRect(point.x, point.y, 2, 5);
        g.fillStyle(0xa9966e).fillRect(point.x - 1, point.y, 3, 2);
      }
      for (const obstacle of chunk.obstacles) {
        const { x, y } = obstacle;
        if (obstacle.kind === 'wall') {
          const { width, height } = obstacle;
          const left = x - width / 2;
          const top = y - height / 2;
          g.fillStyle(0x25322a).fillRect(left + 4, top + 5, width, height);
          g.fillStyle(0x69635a).fillRect(left, top, width, height);
          g.fillStyle(0x8c8374).fillRect(left + 3, top + 3, width - 6, height - 12);
          for (let offset = 21; offset < Math.max(width, height) - 4; offset += 22) {
            g.lineStyle(2, 0x514a45);
            if (width > height) g.lineBetween(left + offset, top + 3, left + offset, top + height - 5);
            else g.lineBetween(left + 3, top + offset, left + width - 3, top + offset);
          }
        } else if (obstacle.kind === 'lake') {
          const { radius } = obstacle;
          g.fillStyle(0x696c54).fillCircle(x, y, radius + 5);
          g.fillStyle(0x254b55).fillCircle(x, y, radius);
          g.fillStyle(0x2b5d66).fillCircle(x, y, radius - 8);
          for (let row = -1; row <= 1; row++) {
            g.lineStyle(2, 0x6fabb1, .57).lineBetween(x - radius * .42 + row * 10, y + row * 15, x + radius * .4 + row * 10, y + row * 15);
          }
        } else if (obstacle.kind === 'tree') {
          g.fillStyle(0x243b2e).fillCircle(x + 3, y + 4, obstacle.radius + 1);
          g.fillStyle(0x785740).fillRect(x - 5, y, 10, 18);
          g.fillStyle(0x416a43).fillCircle(x, y - 6, 20);
          g.fillStyle(0x5a8051).fillCircle(x - 5, y - 12, 13);
        } else {
          g.fillStyle(0x2a3630).fillCircle(x + 3, y + 3, obstacle.radius);
          g.fillStyle(0x797d70).fillCircle(x, y, obstacle.radius);
          g.fillStyle(0x939789).fillCircle(x - 3, y - 4, obstacle.radius * .65);
        }
      }
    }
  }

  private addPixelArt() {
    this.textures.addCanvas('ground-meadow', createGroundTile('meadow'));
    if (this.textures.exists('captain-sweep')) this.textures.get('captain-sweep').add(inkFrame, 0, 33, 73, 198, 103);
    if (this.textures.exists('enemy-impact')) this.textures.get('enemy-impact').add(inkFrame, 0, 105, 106, 46, 40);
    this.textures.addCanvas('coin', createPickupTexture('coin'));
    this.textures.addCanvas('gem', createPickupTexture('gem'));
    this.textures.addCanvas('equipment', createPickupTexture('equipment'));
    this.textures.addCanvas('treasure', createPickupTexture('treasure'));
    for (const id of fieldItemIds) this.textures.addCanvas(id, createPickupTexture(id));

    for (const kind of enemyKinds) {
      const sheet = createEnemySheet(kind);
      const texture = this.textures.addCanvas(`enemy-${kind}`, sheet)!;
      for (let frame = 0; frame < sheet.width / enemyFrame.width; frame += 1) {
        texture.add(frame, 0, frame * enemyFrame.width, 0, enemyFrame.width, enemyFrame.height);
        texture.add(`flash-${frame}`, 0, frame * enemyFrame.width, enemyFrame.height, enemyFrame.width, enemyFrame.height);
      }
    }
    this.captainArt = this.addCaptainSide();
    for (const sailor of sailors) {
      if (sailor.id === 'captain' && this.captainArt) continue;
      const key = `sailor-${sailor.id}`;
      const texture = this.textures.addCanvas(key, createSailorSheet(sailor))!;
      for (let frame = 0; frame < 3; frame += 1) {
        texture.add(frame, 0, frame * sailorFrame.width, 0, sailorFrame.width, sailorFrame.height);
      }
      this.anims.create({ key, frames: [0, 1, 0, 2].map((frame) => ({ key, frame })), frameRate: 10, repeat: -1 });
    }
  }

  private addCaptainSide() {
    const key = 'captain-turnaround-source';
    if (!this.textures.exists(key)) return false;

    const source = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    const size = captainFrameSize;
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.drawImage(source, captainSideFrame * size, 0, size, size, 0, 0, size, size);
    const pixels = context.getImageData(0, 0, size, size);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === 128 && data[index + 1] === 128 && data[index + 2] === 128) data[index + 3] = 0;
    }
    context.putImageData(pixels, 0, 0);

    const texture = this.textures.addCanvas('sailor-captain', canvas)!;
    texture.add(0, 0, 0, 0, size, size);
    return true;
  }

  private spriteAt(pool: Image[], index: number, key: string, depth: number) {
    const image = pool[index] ?? this.add.image(0, 0, key).setDepth(depth);
    pool[index] = image;
    if (image.texture.key !== key) image.setTexture(key);
    return image.setVisible(true);
  }

  private syncPlayer(run: Run) {
    const { player, sailor } = run;
    const map = run.world?.stageOne;
    this.player.setPosition(Math.round(player.x), Math.round(player.y)).setDepth(map ? worldDepth(player.y) : 5);
    this.playerRing.setPosition(player.x, player.y + 8).setDepth(map ? 0 : 4)
      .setStrokeStyle(2, player.hurtTime > .5 ? 0xff8389 : Number(`0x${sailor.color.slice(1)}`));
    if (sailor.id === 'captain' && this.captainArt) {
      this.syncCaptain(run);
      return;
    }
    this.player.setFlipX(player.facingLeft);
    if (!player.moving) {
      this.player.anims.stop();
      this.player.setFrame(0);
    } else if (run.phase === 'playing') {
      this.player.anims.resume();
      this.player.play(`sailor-${sailor.id}`, true);
    }
  }

  private syncCaptain(run: Run) {
    const slash = run.effects.reduce<Run['effects'][number] | undefined>((last, effect) => effect.kind === 'slash' ? effect : last, undefined);
    const swordSide = slash && Math.cos(slash.angle);
    if (!run.player.moving && slash && swordSide !== undefined && Math.abs(swordSide) >= Math.cos(Math.PI / 8) && this.textures.exists('captain-slash')) {
      const index = Math.min(captainSlashFrames.length - 1, Math.floor(slash.time / slash.duration * captainSlashFrames.length));
      this.player.setTexture('captain-slash', captainSlashFrames[index]).setFlipX(swordSide < 0);
      this.player.setOrigin(.5, 36 / captainFrameSize).setScale(1);
      return;
    }

    const pose = captainWalkPose(run.player.moveAngle, run.player.moving, run.elapsed);
    if (this.textures.exists(pose.key)) {
      this.player.setTexture(pose.key, pose.frame).setFlipX(pose.flip).setOrigin(.5, pose.foot / captainFrameSize).setScale(1);
      return;
    }

    const bounce = run.player.moving && Math.floor(run.elapsed * 12) % 2 ? 1 : 0;
    this.player.setTexture('sailor-captain', 0).setFlipX(run.player.facingLeft);
    this.player.setOrigin(.5, (36 + bounce) / captainFrameSize).setScale(1);
  }

  private syncActors(run: Run) {
    this.syncPlayer(run);
    this.drawActorMeters(run);
    const reduced = this.reducedEffects();
    const view = this.cameras.main.worldView;
    const map = run.world?.stageOne;
    const visible = (point: Point) => !map || (point.x > view.left - 144 && point.x < view.right + 144
      && point.y > view.top - 144 && point.y < view.bottom + 144);
    let index = 0;
    for (const enemy of run.enemies) {
      if (!visible(enemy)) continue;
      const depth = map ? worldDepth(enemy.y) : 2;
      const flashing = !reduced && enemy.hitTime > enemyHitDuration - enemyFlashDuration;
      if (enemy.navy && this.textures.exists(navyTexture(enemy.navy.kind, false))) {
        const { navy } = enemy;
        const frame = navyFrame(navy);
        this.spriteAt(this.enemies, index++, navyTexture(navy.kind, flashing), depth).setDepth(depth)
          .setFrame(frame).setPosition(enemy.x, enemy.y + 6)
          .setOrigin(.5, frame === 'down' ? .65 : navyFeet).setFlipX(false).setScale(navyScale);
        continue;
      }
      if (enemy.kind === 'guard-captain' && this.textures.exists(guardMotionKey)) {
        const attack = run.guardCaptain?.attack;
        const dx = run.player.x - enemy.x;
        const dy = run.player.y - enemy.y;
        const moving = Math.hypot(dx, dy) > enemy.radius + 13;
        const pose = guardPose(attack, run.elapsed, moving, Math.atan2(dy, dx));
        this.spriteAt(this.enemies, index++, flashing ? guardFlashKey : guardMotionKey, depth).setDepth(depth)
          .setFrame(pose.frame).setPosition(enemy.x, enemy.y + 13).setOrigin(pose.originX, pose.originY)
          .setFlipX(pose.flip).setScale(guardBodyScale);
        continue;
      }
      const step = Number(Math.sin(run.elapsed * 10 + enemy.id) > 0);
      const detached = enemy.kind === 'jester' && run.jester?.attack?.parts.length ? run.jester.attack.kind : undefined;
      const frame = step + (enemy.hitTime > 0 ? 2 : 0) + (detached === 'gloves' ? 4 : detached === 'boots' ? 8 : 0);
      this.spriteAt(this.enemies, index++, `enemy-${enemy.kind}`, depth).setDepth(depth)
        .setFrame(flashing ? `flash-${frame}` : frame).setPosition(enemy.x, enemy.y)
        .setOrigin(.5).setFlipX(false).setScale(enemyScales[enemy.kind]);
    }
    for (let i = index; i < this.enemies.length; i++) this.enemies[i].setVisible(false);
    this.renderActors = index + 1;
    index = 0;
    for (const pickup of run.pickups) {
      if (!visible(pickup)) continue;
      const bob = pickup.kind === 'gem' ? 0 : Math.sin(run.elapsed * 5 + pickup.x / 15) * 1.5;
      const key = pickup.kind === 'field' ? pickup.id : pickup.kind;
      const image = this.spriteAt(this.pickups, index++, key, 1);
      image.setPosition(pickup.x, pickup.y + bob);
    }
    for (let i = index; i < this.pickups.length; i++) this.pickups[i].setVisible(false);
    this.renderActors += index;
  }

  private drawActorMeters(run: Run) {
    const { player, stats } = run;
    const g = this.actorMeters.clear();
    const width = 54;
    const x = Math.round(player.x - width / 2);
    const y = Math.round(player.y + 18);
    const cells = Math.ceil(stats.maxHealth / healthPerCell);
    const pitch = width * healthPerCell / stats.maxHealth;
    const gap = Math.min(1, pitch * .28);
    const color = player.health <= stats.maxHealth * lowHealthRatio ? 0xff5368 : 0x86e2ae;
    g.fillStyle(0x121419, .95).fillRect(x - 1, y - 1, width + 2, 13);
    for (let index = 0; index < cells; index++) {
      const start = index * healthPerCell;
      const capacity = Math.min(healthPerCell, stats.maxHealth - start);
      const fraction = clamp((player.health - start) / capacity, 0, 1);
      const left = x + index * pitch;
      const span = (pitch - gap) * capacity / healthPerCell;
      g.fillStyle(0x3d4145).fillRect(left, y, span, 5);
      if (fraction > 0) g.fillStyle(color).fillRect(left, y, span * fraction, 5);
    }
    g.fillStyle(0x504332).fillRect(x, y + 7, width - gap, 3);
    g.fillStyle(0xffd464).fillRect(x, y + 7, (width - gap) * clamp(player.mana / playerMaxMana, 0, 1), 3);

    const boss = activeBoss(run);
    if (!boss) return;
    const colors = boss.kind === 'guardian' ? guardianHealthColors
      : boss.kind === 'guard-captain' ? guardCaptainHealthColors : miniBossHealthColors;
    const layerHealth = boss.maxHealth / colors.length;
    const remainingLayers = Math.min(colors.length, boss.health / layerHealth);
    const layer = colors.length - Math.ceil(remainingLayers);
    const fraction = remainingLayers - (colors.length - 1 - layer);
    const barWidth = boss.kind === 'guardian' ? 96 : 76;
    const left = Math.round(boss.x - barWidth / 2);
    const top = Math.round(boss.y - (boss.kind === 'guard-captain' || boss.kind === 'guardian' ? 72 : 48));
    g.fillStyle(0x1d1723).fillRect(left - 2, top - 2, barWidth + 4, 11);
    g.fillStyle(colors[layer + 1] ?? 0x533944).fillRect(left, top, barWidth, 7);
    g.fillStyle(colors[layer]).fillRect(left, top, barWidth * fraction, 7);
  }

  private drawEffects(run: Run) {
    const graphics = this.effects.clear();
    const reduced = this.reducedEffects();
    const sweepArt = !reduced && this.textures.exists('captain-sweep');
    const impactArt = !reduced && this.textures.exists('enemy-impact');
    let spriteCount = 0;
    for (const chest of run.pickups) {
      if (chest.kind !== 'treasure') continue;
      const pulse = reduced ? .72 : .58 + Math.sin(run.elapsed * 5) * .25;
      graphics.lineStyle(2, 0xffc979, pulse).strokeCircle(chest.x, chest.y, 19);
    }
    for (const effect of run.effects) {
      const fraction = effect.time / effect.duration;
      const alpha = 1 - fraction;
      const { x, y, radius, angle } = effect;
      if (effect.kind === 'enemy-defeat') {
        const kind = effect.enemyKind;
        if ((kind === 'conscript' || kind === 'recruit') && this.textures.exists(navyTexture(kind, false))) {
          const flash = !reduced && effect.time < enemyFlashDuration;
          this.spriteAt(this.effectSprites, spriteCount++, navyTexture(kind, flash), 4)
            .setFrame('down').setPosition(x, y + 6).setOrigin(.5, .65).setRotation(0).setScale(navyScale).setAlpha(alpha);
        } else if (!reduced) {
          if (effect.enemyKind === 'guard-captain' && this.textures.exists(guardFlashKey)) {
            const pose = guardPose(undefined, 0, false);
            this.spriteAt(this.effectSprites, spriteCount++, guardFlashKey, 4)
              .setFrame(pose.frame).setPosition(x, y + 13).setOrigin(pose.originX, pose.originY).setRotation(0).setScale(guardBodyScale).setAlpha(alpha);
          } else {
            this.spriteAt(this.effectSprites, spriteCount++, `enemy-${effect.enemyKind}`, 4)
              .setFrame('flash-0').setPosition(x, y).setOrigin(.5).setRotation(0).setScale(enemyScales[effect.enemyKind]).setAlpha(alpha);
          }
        }
        continue;
      }
      if (effect.kind === 'enemy-impact') {
        if (impactArt) {
          this.spriteAt(this.effectSprites, spriteCount++, 'enemy-impact', 4)
            .setFrame(inkFrame).setPosition(x, y - 2).setOrigin(.5).setRotation(0).setScale(radius / 42).setAlpha(alpha);
        }
        continue;
      }
      if (effect.kind === 'slash') {
        const start = angle - slashHalfAngle;
        const end = angle + slashHalfAngle;
        if (sweepArt) {
          const rotation = angle + (fraction - .5) * .68;
          this.spriteAt(this.effectSprites, spriteCount++, 'captain-sweep', 4)
            .setFrame(inkFrame).setPosition(x, y).setOrigin(.18, .5).setRotation(rotation)
            .setScale(radius / 160).setAlpha(alpha);
          graphics.lineStyle(2, 0xffd0a9, alpha * .32).beginPath().arc(x, y, radius, start, end).strokePath();
        } else {
          if (!reduced) graphics.fillStyle(0xf1928e, alpha * .14).beginPath().moveTo(x, y).arc(x, y, radius, start, end).closePath().fillPath();
          graphics.lineStyle(6 - fraction * 3, 0xffd0a9, alpha).beginPath().arc(x, y, radius, start, end).strokePath();
        }
        continue;
      }
      if (effect.kind === 'thrust') {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const tip = radius * Math.min(1, .68 + fraction * 1.8);
        const startX = x + dx * 17;
        const startY = y + dy * 17;
        if (!reduced) {
          graphics.fillStyle(0xa5dffc, alpha * .56).fillTriangle(
            startX - dy * thrustHalfWidth, startY + dx * thrustHalfWidth,
            startX + dy * thrustHalfWidth, startY - dx * thrustHalfWidth,
            x + dx * tip, y + dy * tip,
          );
        }
        graphics.lineStyle(3, 0xe1f7ff, alpha).lineBetween(startX, startY, x + dx * tip, y + dy * tip);
        continue;
      }
      if (effect.kind === 'muzzle') {
        graphics.fillStyle(0xffd88c, alpha).fillCircle(x, y, radius * (.4 + fraction * .6));
        continue;
      }
      const color = {
        wave: 0xe3acf5, anchor: 0xa8c9ff, coin: 0xfbe3a2, gem: 0x90f4d4, equipment: 0xeab394, treasure: 0xffd183, hit: 0xf27176,
        ration: fieldItems.ration.color, compass: fieldItems.compass.color, powder: fieldItems.powder.color,
      }[effect.kind];
      const attack = effect.kind === 'wave' || effect.kind === 'anchor' || effect.kind === 'powder';
      const size = attack ? radius : radius * (.4 + fraction * .6);
      graphics.lineStyle(attack ? 5 : 2, color, alpha).strokeCircle(x, y, size);
      if (attack && !reduced) graphics.fillStyle(color, alpha * .15).fillCircle(x, y, size);
    }
    spriteCount = this.drawGuardCaptain(run, spriteCount, reduced);
    for (let index = spriteCount; index < this.effectSprites.length; index++) this.effectSprites[index].setVisible(false);
    for (const shot of run.shots) {
      const pistol = shot.kind === 'pistol';
      graphics.lineStyle(2, pistol ? 0xffc56f : 0xd1f8df, pistol ? .85 : .57)
        .lineBetween(shot.x - shot.dx * .024, shot.y - shot.dy * .024, shot.x, shot.y);
      graphics.fillStyle(pistol ? 0xffe9b3 : 0xd8f7a2).fillCircle(shot.x, shot.y, pistol ? 3.3 : 4.4);
    }
    for (const shot of run.specialShots) {
      const color = specialAttacks[shot.id].color;
      if (shot.id === 'hook') {
        const spin = shot.age * 16;
        graphics.lineStyle(4, color);
        for (const arm of [-.68, .68]) {
          graphics.lineBetween(shot.x, shot.y, shot.x + Math.cos(spin + arm) * shot.radius * 1.7, shot.y + Math.sin(spin + arm) * shot.radius * 1.7);
        }
        continue;
      }
      const length = shot.id === 'tide' ? 25 : shot.radius * 1.45;
      const dx = Math.cos(shot.angle) * length;
      const dy = Math.sin(shot.angle) * length;
      graphics.lineStyle(shot.id === 'tide' ? 7 : 4, color, .92)
        .lineBetween(shot.x - dx, shot.y - dy, shot.x + dx * .25, shot.y + dy * .25);
      graphics.fillStyle(color).fillCircle(shot.x, shot.y, shot.radius * .49);
    }
    for (const zone of run.specialZones) {
      const color = specialAttacks[zone.id].color;
      const fade = zone.fired ? Math.max(0, 1 - (zone.age - zone.delay) / .4) : .45;
      graphics.lineStyle(zone.fired ? 4 : 2, color, fade).strokeCircle(zone.x, zone.y, zone.radius);
      if (!reduced) graphics.fillStyle(color, fade * .23).fillCircle(zone.x, zone.y, zone.radius);
      if (zone.id === 'cannon' && !zone.fired) {
        const drop = 150 * (1 - zone.age / zone.delay);
        graphics.lineStyle(4, color, .9).lineBetween(zone.x, zone.y - drop - 22, zone.x, zone.y - drop);
        graphics.fillStyle(color).fillCircle(zone.x, zone.y - drop, 6);
      }
    }
    for (const arc of run.specialArcs) {
      const [origin, ...targets] = arc.points;
      graphics.lineStyle(3, specialAttacks.chain.color, arc.life * 4).beginPath().moveTo(origin.x, origin.y);
      for (const target of targets) graphics.lineTo(target.x, target.y);
      graphics.strokePath();
    }
    for (const enemy of run.enemies) {
      if (enemy.navy?.phase === 'windup') this.drawNavyTell(enemy, enemy.navy);
      const boss = enemy.kind === 'boss';
      if ((boss || enemy.kind === 'gunner') && enemy.shotTimer <= enemyWindup) {
        const reach = boss ? 91 : 60;
        graphics.lineStyle(2, 0xffab7e, .77)
          .lineBetween(enemy.x, enemy.y, enemy.x + Math.cos(enemy.shotAngle) * reach, enemy.y + Math.sin(enemy.shotAngle) * reach);
        graphics.lineStyle(2, 0xffab7e, .83).strokeCircle(enemy.x, enemy.y, enemy.radius + 5);
      }
    }
    for (const shot of run.hostileShots) {
      graphics.fillStyle(0x643046).fillCircle(shot.x, shot.y, 7);
      graphics.fillStyle(shot.guardianPhase ? guardianColors[shot.guardianPhase] : 0xff796e).fillCircle(shot.x, shot.y, 5);
      graphics.fillStyle(0xffdde0).fillCircle(shot.x, shot.y, 2);
    }
    this.drawJester(run);
    this.drawGuardian(run);
  }

  private drawNavyTell({ x, y }: Point, action: NavyAction) {
    const g = this.effects;
    const pattern = navyPatterns[action.kind];
    const color = action.kind === 'conscript' ? 0xf1bc79 : 0xff9473;
    g.lineStyle(2, color, .84);
    if (action.kind === 'conscript') {
      const reach = conscriptChargeSpeed * pattern.attack;
      const dx = Math.cos(action.angle);
      const dy = Math.sin(action.angle);
      g.lineBetween(x + dx * 8, y + dy * 8, x + dx * reach, y + dy * reach);
      return;
    }
    g.fillStyle(color, .13 + action.age / pattern.windup * .14);
    g.beginPath().moveTo(x, y).arc(x, y, pattern.reach, action.angle - recruitHalfSweep, action.angle + recruitHalfSweep)
      .closePath().fillPath().strokePath();
  }

  private drawGuardCaptain(run: Run, spriteIndex: number, reduced: boolean) {
    const fight = run.guardCaptain;
    const attack = fight?.attack;
    if (!fight || !attack) return spriteIndex;
    const { x, y } = attack.origin;
    const { kind, distance, angle, age } = attack;
    const { windup, active } = guardCaptainPatterns[kind];
    const warning = age < windup;
    const progress = warning ? age / windup : (age - windup) / active;
    const g = this.effects;

    if (warning) {
      const color = kind === 'rally' ? 0xffcc7c : 0xff8c65;
      g.fillStyle(color, .13 + .25 * progress).lineStyle(2, color, .92);
      if (kind === 'sweep') {
        g.beginPath().moveTo(x, y).arc(x, y, distance, angle - guardSweepHalfAngle, angle + guardSweepHalfAngle)
          .closePath().fillPath().strokePath();
      } else if (kind === 'dash') {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const endX = x + dx * distance;
        const endY = y + dy * distance;
        const sideX = -dy * guardDashHalfWidth;
        const sideY = dx * guardDashHalfWidth;
        g.beginPath().moveTo(x + sideX, y + sideY).lineTo(endX + sideX, endY + sideY)
          .lineTo(endX - sideX, endY - sideY).lineTo(x - sideX, y - sideY).closePath().fillPath().strokePath();
        g.lineBetween(x, y, endX, endY);
      } else if (kind === 'slam') {
        g.fillCircle(x, y, distance).strokeCircle(x, y, distance);
      } else {
        for (const point of attack.summons) g.fillCircle(point.x, point.y, 17).strokeCircle(point.x, point.y, 17);
        g.strokeCircle(x, y, 36);
      }
      return spriteIndex;
    }

    const alpha = 1 - progress * .72;
    if (reduced || !this.textures.exists(guardAttacksKey)) {
      g.lineStyle(3, 0xffcf93, alpha);
      if (kind === 'sweep') g.beginPath().arc(x, y, distance, angle - guardSweepHalfAngle, angle + guardSweepHalfAngle).strokePath();
      else if (kind === 'dash') g.lineBetween(x, y, fight.enemy.x, fight.enemy.y);
      else g.strokeCircle(x, y, kind === 'slam' ? distance : 36 + progress * 35);
      return spriteIndex;
    }

    const sprite = this.spriteAt(this.effectSprites, spriteIndex, guardAttacksKey, 4)
      .setFrame(guardEffectFrame(kind, progress)).setAlpha(alpha);
    if (kind === 'dash') sprite.setPosition(fight.enemy.x, fight.enemy.y).setOrigin(.74, .5).setRotation(angle).setScale(.53);
    else if (kind === 'sweep') sprite.setPosition(x, y).setOrigin(.10, .5).setRotation(angle).setScale(distance / 213);
    else sprite.setPosition(x, y + 8).setOrigin(.5, .84).setRotation(0).setScale(kind === 'slam' ? distance / 137 : .62);
    return spriteIndex + 1;
  }

  private drawJester(run: Run) {
    const fight = run.jester;
    const attack = fight?.attack;
    if (!fight || !attack) return;

    const { enemy } = fight;
    const boots = attack.kind === 'boots';
    const pattern = jesterPatterns[attack.kind];
    const color = boots ? 0xcfacf3 : 0xf8cb83;
    const g = this.effects;
    if (attack.age < pattern.windup) {
      g.lineStyle(2, color, .70);
      if (boots) g.strokeCircle(enemy.x, enemy.y, pattern.reach);
      else {
        for (let index = 0; index < 2; index++) {
          const angle = gloveAngle(attack.angle, index);
          g.lineBetween(enemy.x, enemy.y, enemy.x + Math.cos(angle) * pattern.reach, enemy.y + Math.sin(angle) * pattern.reach);
        }
      }
      return;
    }

    for (const { x, y, radius } of attack.parts) {
      const left = Math.round(x) - 10;
      const top = Math.round(y) - 8;
      g.fillStyle(0x292133).fillRect(left - 2, top - 1, 25, 19);
      g.fillStyle(boots ? 0x795298 : 0xe3d2b7).fillRect(left, top, 20, 14);
      if (boots) {
        g.fillStyle(0x392943).fillRect(left + 8, top - 3, 10, 12);
        g.fillStyle(0xe2b479).fillRect(left, top + 11, 20, 3);
      } else {
        g.fillStyle(0xbba282).fillRect(left, top + 5, 6, 10);
        g.fillStyle(0xffeed2).fillRect(left + 8, top - 2, 11, 5);
      }
      g.lineStyle(1, color, .73).strokeCircle(x, y, radius + 3);
    }
  }

  private drawGuardian(run: Run) {
    const fight = run.guardian;
    if (!fight || fight.enemy.health <= 0) return;
    const { phase, transition, enemy, attack } = fight;
    const color = guardianColors[phase];
    const g = this.effects;
    if (transition > 0) {
      g.lineStyle(3, color, .8).strokeCircle(enemy.x, enemy.y, enemy.radius + 10 + (1 - transition) * 12);
      return;
    }
    if (!attack) return;
    const volley = attack.pattern.volleys[attack.nextVolley];
    const reach = volley && volley.count >= 15 ? 108 : 165;
    if (volley) {
      g.lineStyle(2, color, .64);
      for (let index = 0; index < volley.count; index++) {
        const angle = volleyAngle(attack.angle, volley, index);
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        g.lineBetween(enemy.x + dx * enemy.radius, enemy.y + dy * enemy.radius, enemy.x + dx * reach, enemy.y + dy * reach);
      }
    }
    g.lineStyle(2, color, .85).strokeCircle(enemy.x, enemy.y, enemy.radius + 6);
    for (const point of attack.summons) {
      g.fillStyle(color, .16).fillCircle(point.x, point.y, 29);
      g.lineStyle(2, color, .82).strokeCircle(point.x, point.y, 29);
    }
  }

  private syncCamera(camera: Camera) {
    const run = this.run;
    if (!run) return;
    const scrollX = Math.round(camera.scrollX);
    const scrollY = Math.round(camera.scrollY);
    this.ground.setTilePosition(scrollX, scrollY);

    const width = Math.min(110, Math.floor(camera.width * .24));
    const height = Math.round(width * (run.world ? .69 : run.stage.height / run.stage.width));
    const world = run.world?.stageOne;
    const viewport = camera.worldView;
    const range = run.world ? Math.max(world ? 1650 : 780, viewport.width * 1.42, viewport.height * 1.42 * width / height) : run.stage.width;
    const scale = width / range;
    const left = run.world ? run.player.x - range / 2 : 0;
    const top = run.world ? run.player.y - height / scale / 2 : 0;
    const x = camera.width - width - 11;
    const y = camera.height - height - 39;
    const map = this.minimap.clear()
      .fillStyle(0x101d18, 1).fillRect(x, y, width, height)
      .lineStyle(1, 0xc5b389, .63).strokeRect(x, y, width, height);
    const viewLeft = Math.max(0, (viewport.left - left) * scale);
    const viewTop = Math.max(0, (viewport.top - top) * scale);
    const viewRight = Math.min(width, (viewport.right - left) * scale);
    const viewBottom = Math.min(height, (viewport.bottom - top) * scale);
    if (viewRight > viewLeft && viewBottom > viewTop) {
      map.fillStyle(0xa0caa6, .25).fillRect(x + viewLeft, y + viewTop, viewRight - viewLeft, viewBottom - viewTop);
    }
    const onRadar = ({ x: worldX, y: worldY }: Point) => (
      worldX > left + 4 / scale && worldX < left + (width - 4) / scale &&
      worldY > top + 4 / scale && worldY < top + (height - 4) / scale
    );
    for (const chunk of run.world?.chunks.values() ?? []) {
      for (const obstacle of chunk.obstacles) {
        if (!onRadar(obstacle)) continue;
        const color = obstacle.kind === 'lake' ? 0x508d96 : obstacle.kind === 'wall' ? 0xa09380 : 0x647b5c;
        map.fillStyle(color).fillCircle(x + (obstacle.x - left) * scale, y + (obstacle.y - top) * scale, obstacle.kind === 'lake' ? 3 : 1.5);
      }
    }
    if (world) for (const id of world.state.discovered) {
      const region = stageOneRegions[id].center;
      if (!onRadar(region)) continue;
      map.fillStyle(id === 'lake' ? 0x508d96 : 0x8b8871)
        .fillCircle(x + (region.x - left) * scale, y + (region.y - top) * scale, 3);
    }
    if (world && run.stage.kind === 'survival' && !run.practice && run.elapsed >= run.stage.duration && !run.finalBoss) {
      const dx = fortArena.x - run.player.x;
      const dy = fortArena.y - run.player.y;
      const fit = Math.max(1, Math.abs(dx * scale) / (width / 2 - 7), Math.abs(dy * scale) / (height / 2 - 7));
      map.fillStyle(0xffaa64).fillCircle(x + width / 2 + dx * scale / fit, y + height / 2 + dy * scale / fit, 3.5);
    }
    map.lineStyle(1, 0xefad58);
    for (const chest of run.pickups) {
      if (chest.kind === 'treasure' && onRadar(chest)) map.strokeRect(x + (chest.x - left) * scale - 2, y + (chest.y - top) * scale - 2, 4, 4);
    }
    const boss = activeBoss(run);
    if (boss && onRadar(boss)) map.fillStyle(0xff827e).fillCircle(x + (boss.x - left) * scale, y + (boss.y - top) * scale, 3);
    map.fillStyle(0xffeed6).fillCircle(x + (run.player.x - left) * scale, y + (run.player.y - top) * scale, 2.8);
    const zoom = camera.zoom;
    this.minimap.setScale(1 / zoom)
      .setPosition(camera.width * (1 - 1 / zoom) / 2, camera.height * (1 - 1 / zoom) / 2);
  }
}

export function mountBattle(parent: HTMLElement, stepRun: StepRun, reducedEffects: () => boolean) {
  let onReady!: () => void;
  const ready = new Promise<BattleScene>((resolve) => { onReady = () => resolve(scene); });
  const scene = new BattleScene(stepRun, reducedEffects, onReady);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: parent.clientWidth,
    height: parent.clientHeight,
    pixelArt: true,
    backgroundColor: '#182c23',
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    scale: { mode: Phaser.Scale.RESIZE, autoRound: true },
    scene: [scene],
  });
  const resize = () => {
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (!game.isBooted || !game.canvas || !width || !height) return;
    if (game.scale.width !== width || game.scale.height !== height) game.scale.setParentSize(width, height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(parent);
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.visualViewport?.removeEventListener('resize', resize);
  });
  return ready;
}
