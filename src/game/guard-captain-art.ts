import type Phaser from 'phaser';
import attacksUrl from '../assets/guard-captain/attacks.png';
import motionUrl from '../assets/guard-captain/motion.png';
import { guardCaptainPatterns, type GuardCaptainAttack } from './guard-captain';

type Region = readonly [left: number, top: number, right: number, bottom: number];
type Pose = { region: Region; footX: number; footY: number };

export const guardMotionKey = 'guard-captain-motion';
export const guardFlashKey = 'guard-captain-flash';
export const guardAttacksKey = 'guard-captain-attacks';
export const guardBodyScale = .72;

const motion = {
  walk: [
    { region: [113, 246, 206, 362], footX: 152, footY: 355 },
    { region: [222, 246, 316, 362], footX: 263, footY: 354 },
    { region: [329, 246, 425, 362], footX: 371, footY: 354 },
    { region: [435, 246, 533, 362], footX: 477, footY: 355 },
  ],
  attack: [
    { region: [716, 249, 817, 364], footX: 759, footY: 358 },
    { region: [861, 249, 962, 364], footX: 902, footY: 358 },
    { region: [1014, 249, 1136, 364], footX: 1057, footY: 357 },
    { region: [1170, 249, 1333, 364], footX: 1216, footY: 356 },
    { region: [1340, 249, 1474, 364], footX: 1393, footY: 358 },
    { region: [1493, 249, 1617, 364], footX: 1543, footY: 357 },
    { region: [1637, 249, 1738, 364], footX: 1680, footY: 356 },
  ],
} satisfies Record<string, readonly Pose[]>;

const effects = {
  sweep: [
    [42, 74, 161, 126], [211, 65, 347, 149], [377, 25, 566, 169],
    [568, 15, 809, 180], [824, 29, 1007, 169], [1045, 43, 1176, 157],
    [1247, 58, 1343, 151], [1397, 70, 1510, 144],
  ],
  dash: [
    [56, 421, 184, 504], [211, 425, 350, 513], [386, 407, 566, 529],
    [583, 398, 815, 538], [840, 398, 1062, 535], [1094, 420, 1276, 514], [1330, 421, 1479, 502],
  ],
  slam: [
    [390, 550, 604, 724], [603, 549, 878, 726], [879, 562, 1116, 723],
    [1128, 569, 1335, 716], [1350, 605, 1522, 702],
  ],
  rally: [
    [197, 799, 346, 954], [359, 772, 532, 962], [531, 757, 737, 974], [738, 753, 1001, 974],
    [1003, 774, 1208, 960], [1209, 821, 1376, 950], [1383, 822, 1521, 944],
  ],
} satisfies Record<GuardCaptainAttack['kind'], readonly Region[]>;

const strikes = {
  sweep: { ready: [0, 1, 2], active: [3, 4, 5, 6] },
  dash: { ready: [0, 1, 2], active: [4, 5, 6] },
  slam: { ready: [0, 1], active: [3, 4, 6] },
  rally: { ready: [0, 1], active: [1, 0] },
};

function frameIndex(progress: number, length: number) {
  return Math.min(length - 1, Math.max(0, Math.floor(progress * length)));
}

export function guardPose(attack: GuardCaptainAttack | undefined, elapsed: number, moving: boolean) {
  let group: keyof typeof motion = 'walk';
  let index = moving ? Math.floor(elapsed * 9) % motion.walk.length : 0;
  if (attack) {
    group = 'attack';
    const { windup, active } = guardCaptainPatterns[attack.kind];
    const preparation = attack.age < windup;
    const frames = strikes[attack.kind][preparation ? 'ready' : 'active'];
    const progress = preparation ? attack.age / windup : (attack.age - windup) / active;
    index = frames[frameIndex(progress, frames.length)];
  }
  const { region: [left, top, right, bottom], footX, footY } = motion[group][index];
  return { frame: `${group}-${index}`, originX: (footX - left) / (right - left), originY: (footY - top) / (bottom - top) };
}

export function guardEffectFrame(kind: GuardCaptainAttack['kind'], progress: number) {
  return `${kind}-${frameIndex(progress, effects[kind].length)}`;
}

async function readSheet(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function addRegion(texture: Phaser.Textures.Texture, key: string, [left, top, right, bottom]: Region) {
  texture.add(key, 0, left, top, right - left, bottom - top);
}

export async function loadGuardCaptainArt(textures: Phaser.Textures.TextureManager) {
  const [motionSource, effectSource] = await Promise.all([readSheet(motionUrl), readSheet(attacksUrl)]);
  const silhouette = document.createElement('canvas');
  silhouette.width = motionSource.width;
  silhouette.height = motionSource.height;
  const context = silhouette.getContext('2d')!;
  context.drawImage(motionSource, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = '#fff';
  context.fillRect(0, 0, silhouette.width, silhouette.height);

  const actor = textures.addImage(guardMotionKey, motionSource)!;
  const flash = textures.addCanvas(guardFlashKey, silhouette)!;
  for (const group of ['walk', 'attack'] as const) {
    for (const [index, pose] of motion[group].entries()) {
      addRegion(actor, `${group}-${index}`, pose.region);
      addRegion(flash, `${group}-${index}`, pose.region);
    }
  }
  const attack = textures.addImage(guardAttacksKey, effectSource)!;
  for (const kind of ['sweep', 'dash', 'slam', 'rally'] as const) {
    for (const [index, region] of effects[kind].entries()) addRegion(attack, `${kind}-${index}`, region);
  }
}
