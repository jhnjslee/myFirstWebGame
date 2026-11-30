import Phaser from 'phaser';
import { captainFacing, captainFrameSize, captainSlashFrames, captainSlashUrl, captainTurnaroundUrl } from './captain-art';
import { sailors } from './characters';
import { enemyKinds } from './enemies';
import { fieldItemIds, fieldItems } from './field-items';
import {
  createEnemySheet, createMarkerTexture, createMeadowTile, createPickupTexture, createSailorSheet, enemyFrame, sailorFrame,
} from './pixel-art';
import type { BattleView, Point } from './stages';
import { slashHalfAngle, type Run } from './survival';

type Image = Phaser.GameObjects.Image;
type Graphics = Phaser.GameObjects.Graphics;
type Camera = Phaser.Cameras.Scene2D.Camera;
type StepRun = (run: Run, seconds: number, view: BattleView) => void;

const meadowMarkers = [
  [1320, 2900], [2590, 1705], [3000, 2350], [3530, 2150], [4230, 1720], [5280, 1000], [5100, 3380],
];

export class BattleScene extends Phaser.Scene {
  private run?: Run;
  private ready = false;
  private captainArt = false;
  private grass!: Phaser.GameObjects.TileSprite;
  private border!: Graphics;
  private player!: Phaser.GameObjects.Sprite;
  private playerRing!: Phaser.GameObjects.Ellipse;
  private effects!: Graphics;
  private minimap!: Graphics;
  private readonly enemies: Image[] = [];
  private readonly pickups: Image[] = [];

  constructor(private readonly stepRun: StepRun, private readonly reducedEffects: () => boolean) {
    super('battle');
  }

  preload() {
    this.load.image('captain-turnaround-source', captainTurnaroundUrl);
    this.load.spritesheet('captain-slash', captainSlashUrl, { frameWidth: captainFrameSize, frameHeight: captainFrameSize });
  }

  create() {
    this.addPixelArt();
    this.grass = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, 'meadow').setOrigin(0).setScrollFactor(0).setDepth(-10);
    this.drawTrail();
    this.border = this.add.graphics();
    for (const [x, y] of meadowMarkers) this.add.image(x, y, 'rose-marker').setOrigin(22 / 46, 36 / 50);

    this.playerRing = this.add.ellipse(0, 0, 36, 16).setDepth(4);
    this.player = this.add.sprite(0, 0, `sailor-${sailors[0].id}`, 0).setScale(1.13).setDepth(5);
    this.effects = this.add.graphics().setDepth(3);
    this.minimap = this.add.graphics().setScrollFactor(0).setDepth(10);
    this.cameras.main.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, this.syncCamera, this);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resizeView, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.resizeView, this));
    this.ready = true;
    if (this.run) this.resetView(this.run);
    else this.scene.sleep();
  }

  setRun(run?: Run) {
    this.run = run;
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
    this.stepRun(run, delta / 1000, this.cameras.main.worldView);
    this.syncActors(run);
    this.drawEffects(run);
  }

  private resizeView() {
    const { width, height } = this.scale.baseSize;
    if (width < 1 || height < 1) return;
    const camera = this.cameras.main;
    if (camera.width !== width || camera.height !== height) camera.setSize(width, height);
    this.grass.setSize(width, height);
    this.syncCamera(camera);
  }

  private resetView(run: Run) {
    this.player.anims.stop();
    this.player.setTexture(`sailor-${run.sailor.id}`, 0).setOrigin(.5).setScale(1.13).setFlipX(false);
    this.border.clear().lineStyle(18, 0x182c23).strokeRect(2, 2, run.stage.width - 4, run.stage.height - 4);
    this.syncActors(run);
    this.drawEffects(run);
    this.cameras.main.setBounds(0, 0, run.stage.width, run.stage.height).startFollow(this.player, true);
  }

  private addPixelArt() {
    this.textures.addCanvas('meadow', createMeadowTile());
    this.textures.addCanvas('rose-marker', createMarkerTexture());
    this.textures.addCanvas('coin', createPickupTexture('coin'));
    this.textures.addCanvas('gem', createPickupTexture('gem'));
    this.textures.addCanvas('equipment', createPickupTexture('equipment'));
    this.textures.addCanvas('treasure', createPickupTexture('treasure'));
    for (const id of fieldItemIds) this.textures.addCanvas(id, createPickupTexture(id));

    for (const kind of enemyKinds) {
      const texture = this.textures.addCanvas(`enemy-${kind}`, createEnemySheet(kind))!;
      for (let frame = 0; frame < 4; frame += 1) {
        texture.add(frame, 0, frame * enemyFrame.width, 0, enemyFrame.width, enemyFrame.height);
      }
    }
    this.captainArt = this.addCaptainDirections();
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

  private addCaptainDirections() {
    const key = 'captain-turnaround-source';
    if (!this.textures.exists(key)) return false;

    const source = this.textures.get(key).getSourceImage() as HTMLImageElement;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index] === 128 && data[index + 1] === 128 && data[index + 2] === 128) data[index + 3] = 0;
    }
    context.putImageData(pixels, 0, 0);

    const size = captainFrameSize;
    const texture = this.textures.addCanvas('sailor-captain', canvas)!;
    for (let frame = 0; frame < 8; frame += 1) texture.add(frame, 0, frame % 3 * size, Math.floor(frame / 3) * size, size, size);
    return true;
  }

  private drawTrail() {
    const trail = new Phaser.Curves.Path(-60, 3760)
      .cubicBezierTo(2380, 2510, 1130, 3620, 1650, 2870)
      .cubicBezierTo(3650, 2070, 3110, 2150, 3000, 2250)
      .cubicBezierTo(6460, 590, 4300, 1890, 5190, 1160);
    const fork = new Phaser.Curves.Path(2090, -40)
      .cubicBezierTo(2630, 1690, 2040, 520, 2250, 1200)
      .cubicBezierTo(3110, 2250, 3010, 2180, 2860, 2070);
    const paths = [trail.getPoints(32), fork.getPoints(32)];
    const lines = this.add.graphics().setDepth(-5);
    for (const path of paths) {
      lines.lineStyle(72, 0x8c8156, .22).strokePoints(path);
      lines.lineStyle(49, 0xa08d58, .22).strokePoints(path);
    }
  }

  private spriteAt(pool: Image[], index: number, key: string, depth: number) {
    const image = pool[index] ?? this.add.image(0, 0, key).setDepth(depth);
    pool[index] = image;
    if (image.texture.key !== key) image.setTexture(key);
    return image.setVisible(true);
  }

  private syncPlayer(run: Run) {
    const { player, sailor } = run;
    this.player.setPosition(Math.round(player.x), Math.round(player.y));
    this.playerRing.setPosition(player.x, player.y + 8).setStrokeStyle(2, player.hurtTime > .5 ? 0xff8389 : Number(`0x${sailor.color.slice(1)}`));
    if (sailor.id === 'captain' && this.captainArt) {
      this.syncCaptain(run);
      return;
    }
    this.player.setFlipX(Math.cos(player.direction) < 0);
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
    if (slash && swordSide !== undefined && Math.abs(swordSide) >= Math.cos(Math.PI / 8) && this.textures.exists('captain-slash')) {
      const index = Math.min(captainSlashFrames.length - 1, Math.floor(slash.time / slash.duration * captainSlashFrames.length));
      this.player.setTexture('captain-slash', captainSlashFrames[index]).setFlipX(swordSide < 0);
      this.player.setOrigin(.5, 36 / captainFrameSize).setScale(1);
      return;
    }

    const bounce = run.player.moving && Math.floor(run.elapsed * 12) % 2 ? 1 : 0;
    this.player.setTexture('sailor-captain', captainFacing(run.player.direction)).setFlipX(false);
    this.player.setOrigin(.5, (36 + bounce) / captainFrameSize).setScale(1);
  }

  private syncActors(run: Run) {
    this.syncPlayer(run);

    for (const [index, enemy] of run.enemies.entries()) {
      const step = Number(Math.sin(run.elapsed * 10 + enemy.id) > 0);
      this.spriteAt(this.enemies, index, `enemy-${enemy.kind}`, 2)
        .setFrame(step + (enemy.hitTime > 0 ? 2 : 0)).setPosition(enemy.x, enemy.y);
    }
    for (let index = run.enemies.length; index < this.enemies.length; index += 1) this.enemies[index].setVisible(false);

    for (const [index, pickup] of run.pickups.entries()) {
      const bob = pickup.kind === 'gem' ? 0 : Math.sin(run.elapsed * 5 + pickup.x / 15) * 1.5;
      const key = pickup.kind === 'field' ? pickup.id : pickup.kind;
      const image = this.spriteAt(this.pickups, index, key, 1);
      image.setPosition(pickup.x, pickup.y + bob);
    }
    for (let index = run.pickups.length; index < this.pickups.length; index += 1) this.pickups[index].setVisible(false);
  }

  private drawEffects(run: Run) {
    const graphics = this.effects.clear();
    const reduced = this.reducedEffects();
    for (const chest of run.pickups) {
      if (chest.kind !== 'treasure') continue;
      const pulse = reduced ? .72 : .58 + Math.sin(run.elapsed * 5) * .25;
      graphics.lineStyle(2, 0xffc979, pulse).strokeCircle(chest.x, chest.y, 19);
    }
    for (const effect of run.effects) {
      const fraction = effect.time / effect.duration;
      const alpha = 1 - fraction;
      const { x, y, radius, angle } = effect;
      if (effect.kind === 'slash') {
        const start = angle - slashHalfAngle;
        const end = angle + slashHalfAngle;
        if (!reduced) graphics.fillStyle(0xf1928e, alpha * .14).beginPath().moveTo(x, y).arc(x, y, radius, start, end).closePath().fillPath();
        graphics.lineStyle(6 - fraction * 3, 0xffd0a9, alpha).beginPath().arc(x, y, radius, start, end).strokePath();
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
    for (const shot of run.shots) {
      graphics.lineStyle(2, 0xd1f8df, .57).lineBetween(shot.x - shot.dx * .024, shot.y - shot.dy * .024, shot.x, shot.y);
      graphics.fillStyle(0xd8f7a2).fillCircle(shot.x, shot.y, 4.4);
    }
  }

  private syncCamera(camera: Camera) {
    const run = this.run;
    if (!run) return;
    const scrollX = Math.round(camera.scrollX);
    const scrollY = Math.round(camera.scrollY);
    this.grass.setTilePosition(scrollX, scrollY);

    const width = Math.min(110, Math.floor(camera.width * .24));
    const scale = width / run.stage.width;
    const height = run.stage.height * scale;
    const x = camera.width - width - 11;
    const y = camera.height - height - 39;
    this.minimap.clear()
      .fillStyle(0x101d18, 1).fillRect(x, y, width, height)
      .lineStyle(1, 0xc5b389, .63).strokeRect(x, y, width, height)
      .fillStyle(0xa0caa6, .33).fillRect(x + scrollX * scale, y + scrollY * scale, Math.min(camera.width, run.stage.width) * scale, Math.min(camera.height, run.stage.height) * scale);
    this.minimap.lineStyle(1, 0xefad58);
    for (const chest of run.pickups) {
      if (chest.kind === 'treasure') this.minimap.strokeRect(x + chest.x * scale - 2, y + chest.y * scale - 2, 4, 4);
    }
    this.minimap.fillStyle(0xffeed6).fillCircle(x + run.player.x * scale, y + run.player.y * scale, 2.8);
  }
}

export function mountBattle(parent: HTMLElement, stepRun: StepRun, reducedEffects: () => boolean) {
  const scene = new BattleScene(stepRun, reducedEffects);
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
  return scene;
}
