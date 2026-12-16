const assets = import.meta.glob<string>('./assets/godot/charaters/**/*.png', { eager: true, query: '?url', import: 'default' });

interface Motion {
  file: string;
  width: number;
  height: number;
  fps: number;
  loop: boolean;
  scale: number;
  anchor: { x: number; y: number };
  columns?: number;
  rows?: number;
  first?: number;
  count?: number;
  impactFrame?: number;
  effectFrame?: number;
}

type ActorId = 'swordsman' | 'harborGuard';

// The swordsman’s opaque boot soles end on row 82. Anchor at the lower edge of that pixel.
function clip(file: string, fps = 8, loop = true, impactFrame?: number): Motion {
  return { file, width: 96, height: 96, fps, loop, scale: 1, anchor: { x: 48, y: 83 },
    ...(impactFrame === undefined ? {} : { impactFrame, effectFrame: impactFrame }) };
}

export const chapterActors: Record<ActorId, { folder: string; facing: 'left' | 'right'; clips: Record<string, Motion> }> = {
  swordsman: {
    folder: 'swordsman', facing: 'right',
    clips: {
      base: clip('base.png'), idle: clip('Idle.png', 6), walk: clip('walk.png', 8), run: clip('run.png', 11),
      combat: clip('combat.png', 8), slash1: clip('slash 1.png', 10, false, 3),
      slash2: clip('slash 2.png', 11, false, 3), slash3: clip('slash 3.png', 12, false, 4),
      dash: clip('dash slash.png', 14, false, 3), hurt: clip('hurt.png', 11, false),
      down: clip('down.png', 10, false), getUp: clip('get-up.png', 10, false),
    },
  },
  harborGuard: {
    folder: 'enemies/harbor_guard', facing: 'left',
    clips: Object.fromEntries(Object.entries({
      base: clip('base.png'), idle: clip('harbor guard 1 idle.png', 6), walk: clip('harbor guard 1 walk.png', 10),
      slash: clip('harbor guard 1 slash.png', 12, false, 3), hurt: clip('harbor guard 1 hurt.png', 11, false),
      death: clip('harbor guard 1 dead.png', 10, false),
    }).map(([key, motion]) => [key, { ...motion, anchor: { x: 44, y: 89 } }])),
  },
};

export function sheetCells(width: number, height: number, motion: Motion) {
  const columns = motion.columns ?? Math.floor(width / motion.width);
  const rows = motion.rows ?? Math.floor(height / motion.height);
  if (columns <= 0 || rows <= 0 || columns * motion.width > width || rows * motion.height > height
    || motion.columns === undefined && width % motion.width || motion.rows === undefined && height % motion.height) return [];
  const first = motion.first ?? 0;
  return Array.from({ length: Math.max(0, Math.min(motion.count ?? columns * rows, columns * rows - first)) }, (_, index) => {
    const cell = first + index;
    return { x: cell % columns * motion.width, y: Math.floor(cell / columns) * motion.height, cell };
  });
}

type Ready = { image: HTMLImageElement; cells: ReturnType<typeof sheetCells> };
const cache = new Map<string, Ready | null>();
const pending = new Map<string, Promise<void>>();

export function warmChapterActor(id: ActorId, reload = false) {
  const actor = chapterActors[id];
  return Promise.all(Object.values(actor.clips).map(motion => {
    const url = assets['./assets/godot/charaters/' + actor.folder + '/' + motion.file];
    if (!url) return;
    const existing = pending.get(url);
    if (!reload && existing) return existing;
    const job = (async () => {
      const image = new Image();
      image.src = reload ? url + (url.includes('?') ? '&' : '?') + 'preview=' + Date.now() : url;
      try {
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = motion.width;
        canvas.height = motion.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const cells = sheetCells(image.naturalWidth, image.naturalHeight, motion).filter(({ x, y }) => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
          return ctx.getImageData(0, 0, canvas.width, canvas.height).data.some((byte, i) => i % 4 === 3 && byte > 12);
        });
        cache.set(url, cells.length ? { image, cells } : null);
      } catch { cache.set(url, null); }
    })();
    pending.set(url, job);
    return job;
  }));
}

export function chapterClip(id: ActorId, key: string) {
  const actor = chapterActors[id];
  const motion = actor.clips[key];
  const url = assets['./assets/godot/charaters/' + actor.folder + '/' + motion.file];
  const source = cache.get(url);
  return source ? { ...source, motion, facing: actor.facing } : undefined;
}

export function frameAt(clip: NonNullable<ReturnType<typeof chapterClip>>, seconds: number, fps = clip.motion.fps, loop = clip.motion.loop) {
  const frame = Math.max(0, Math.floor(seconds * fps));
  return clip.cells[loop ? frame % clip.cells.length : Math.min(frame, clip.cells.length - 1)];
}

export function drawChapterSprite(ctx: CanvasRenderingContext2D, clip: NonNullable<ReturnType<typeof chapterClip>>,
  frame: ReturnType<typeof frameAt>, x: number, y: number, scale: number, facing = clip.facing) {
  const size = scale * clip.motion.scale;
  const { width, height, anchor } = clip.motion;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(x, y);
  if (facing !== clip.facing) ctx.scale(-1, 1);
  ctx.drawImage(clip.image, frame.x, frame.y, width, height, -anchor.x * size, -anchor.y * size, width * size, height * size);
  ctx.restore();
}
