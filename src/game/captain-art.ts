import posesUrl from '../assets/captain/poses.png';
import roarUrl from '../assets/captain/roar.png';
import northUrl from '../assets/captain/walk/north.png';
import northwestUrl from '../assets/captain/walk/northwest.png';
import southUrl from '../assets/captain/walk/south.png';
import southwestUrl from '../assets/captain/walk/southwest.png';
import westUrl from '../assets/captain/walk/west.png';
export { default as captainTurnaroundUrl } from '../assets/captain/turnaround.png';
export { default as captainSlashUrl } from '../assets/captain/slash.png';

export const captainFrameSize = 48;
export const captainSideFrame = 2;
export const captainSlashFrames = [5, 6, 7, 8, 9, 11, 14, 16];
export const captainWalkSheets = {
  'captain-north': northUrl, 'captain-south': southUrl, 'captain-west': westUrl,
  'captain-northwest': northwestUrl, 'captain-southwest': southwestUrl,
};

const walkPoses = [
  { key: 'captain-west', flip: true, foot: 44 },
  { key: 'captain-southwest', flip: true, foot: 44 },
  { key: 'captain-south', flip: false, foot: 41 },
  { key: 'captain-southwest', flip: false, foot: 44 },
  { key: 'captain-west', flip: false, foot: 44 },
  { key: 'captain-northwest', flip: false, foot: 44 },
  { key: 'captain-north', flip: false, foot: 44 },
  { key: 'captain-northwest', flip: true, foot: 44 },
] as const;

export function captainWalkPose(angle: number, moving: boolean, seconds: number) {
  const sector = Math.round(angle / (Math.PI / 4));
  const pose = walkPoses[(sector + walkPoses.length) % walkPoses.length];
  return { ...pose, frame: moving ? Math.floor(seconds * 18) % 17 : 0 };
}

function loadSheet(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}

let portraits: Promise<HTMLImageElement> | undefined;
let roar: Promise<HTMLImageElement> | undefined;

export function drawCaptainPortrait(canvas: HTMLCanvasElement, paintBackground: () => void) {
  portraits ??= loadSheet(posesUrl);
  void portraits.then((image) => {
    if (canvas.dataset.sailor !== 'captain') return;
    const context = canvas.getContext('2d')!;
    paintBackground();
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 12, 5, 27, 27, 5, 5, 54, 54);
  }).catch(() => { /* Keep the placeholder portrait if the sheet cannot be decoded. */ });
}

export function playCaptainRoar(canvas: HTMLCanvasElement, animate: boolean) {
  roar ??= loadSheet(roarUrl);
  void roar.then((image) => {
    const context = canvas.getContext('2d')!;
    const size = captainFrameSize;
    const last = 16;
    const start = performance.now();
    const draw = (now: number) => {
      if (!canvas.isConnected) return;
      const frame = animate ? Math.min(last, Math.max(0, Math.floor((now - start) / 65))) : last;
      context.clearRect(0, 0, size, size);
      context.drawImage(image, frame % 5 * size, Math.floor(frame / 5) * size, size, size, 0, 0, size, size);
      if (frame < last) requestAnimationFrame(draw);
    };
    draw(start);
  }).catch(() => { canvas.remove(); });
}
