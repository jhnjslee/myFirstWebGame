import type Phaser from 'phaser';
import attacksUrl from '../assets/guard-captain/attacks.png';
import motionUrl from '../assets/guard-captain/motion.png';
import { guardCaptainPatterns, type GuardCaptainAttack } from './guard-captain';

type Region = readonly [left: number, top: number, right: number, bottom: number];
type Pose = readonly [left: number, right: number, footX: number];
type MotionRow = { top: number; bottom: number; footY: number; walk: readonly Pose[]; attack: readonly Pose[] };

export const guardMotionKey = 'guard-captain-motion';
export const guardFlashKey = 'guard-captain-flash';
export const guardAttacksKey = 'guard-captain-attacks';
export const guardBodyScale = .72;

const motion = {
  north: {
    top: 0, bottom: 118, footY: 110,
    walk: [[105, 201, 156], [211, 305, 261], [312, 411, 361], [415, 507, 463]],
    attack: [[708, 820, 760], [859, 965, 905], [1009, 1139, 1051], [1169, 1320, 1224],
      [1334, 1459, 1392], [1489, 1613, 1544], [1624, 1721, 1676]],
  },
  northeast: {
    top: 124, bottom: 244, footY: 233,
    walk: [[105, 206, 153], [213, 309, 260], [315, 411, 362], [415, 512, 464]],
    attack: [[710, 828, 762], [862, 977, 908], [1013, 1137, 1060], [1170, 1321, 1222],
      [1334, 1468, 1386], [1490, 1617, 1537], [1626, 1728, 1678]],
  },
  east: {
    top: 246, bottom: 364, footY: 357,
    walk: [[113, 206, 152], [222, 316, 263], [329, 425, 371], [435, 533, 477]],
    attack: [[716, 817, 759], [861, 962, 902], [1014, 1136, 1057], [1170, 1333, 1216],
      [1340, 1474, 1393], [1493, 1617, 1543], [1637, 1738, 1680]],
  },
  southeast: {
    top: 365, bottom: 477, footY: 466,
    walk: [[104, 204, 145], [212, 311, 253], [319, 417, 359], [426, 525, 467]],
    attack: [[700, 812, 749], [848, 972, 901], [1001, 1126, 1050], [1158, 1319, 1200],
      [1329, 1456, 1372], [1480, 1610, 1528], [1630, 1734, 1673]],
  },
  south: {
    top: 478, bottom: 586, footY: 577,
    walk: [[91, 204, 149], [206, 314, 258], [315, 423, 361], [424, 528, 468]],
    attack: [[693, 809, 752], [862, 978, 916], [992, 1150, 1057], [1147, 1337, 1222],
      [1337, 1453, 1390], [1480, 1611, 1540], [1619, 1737, 1677]],
  },
} satisfies Record<string, MotionRow>;

const guardDirections = [
  ['east', false], ['southeast', false], ['south', false], ['southeast', true],
  ['east', true], ['northeast', true], ['north', false], ['northeast', false],
] as const;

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

export function guardPose(attack: GuardCaptainAttack | undefined, elapsed: number, moving: boolean, heading = Math.PI / 2) {
  const sector = Math.round((attack?.angle ?? heading) / (Math.PI / 4));
  const [name, flip] = guardDirections[(sector + guardDirections.length) % guardDirections.length];
  const row = motion[name];
  let group: 'walk' | 'attack' = 'walk';
  let index = moving ? Math.floor(elapsed * 9) % row.walk.length : 0;
  if (attack) {
    group = 'attack';
    const { windup, active } = guardCaptainPatterns[attack.kind];
    const preparation = attack.age < windup;
    const frames = strikes[attack.kind][preparation ? 'ready' : 'active'];
    const progress = preparation ? attack.age / windup : (attack.age - windup) / active;
    index = frames[frameIndex(progress, frames.length)];
  }
  const [left, right, footX] = row[group][index];
  const originX = (footX - left) / (right - left);
  return { frame: `${name}-${group}-${index}`, flip, originX: flip ? 1 - originX : originX, originY: (row.footY - row.top) / (row.bottom - row.top) };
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
  for (const [name, row] of Object.entries(motion)) {
    for (const group of ['walk', 'attack'] as const) {
      for (const [index, [left, right]] of row[group].entries()) {
        const key = `${name}-${group}-${index}`;
        const region = [left, row.top, right, row.bottom] as const;
        addRegion(actor, key, region);
        addRegion(flash, key, region);
      }
    }
  }
  const attack = textures.addImage(guardAttacksKey, effectSource)!;
  for (const kind of ['sweep', 'dash', 'slam', 'rally'] as const) {
    for (const [index, region] of effects[kind].entries()) addRegion(attack, `${kind}-${index}`, region);
  }
}
