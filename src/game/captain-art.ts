import posesUrl from '../assets/captain/poses.png';
import roarUrl from '../assets/captain/roar.png';
export { default as captainTurnaroundUrl } from '../assets/captain/turnaround.png';
export { default as captainSlashUrl } from '../assets/captain/slash.png';

export const captainFrameSize = 48;
export const captainSlashFrames = [5, 6, 7, 8, 9, 11, 14, 16];
const directions = [2, 1, 0, 7, 6, 5, 4, 3];

export function captainFacing(angle: number) {
  const sector = (Math.round(angle / (Math.PI / 4)) + directions.length) % directions.length;
  return directions[sector];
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
