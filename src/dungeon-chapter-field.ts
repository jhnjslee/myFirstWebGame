import { createCorridor } from './dungeon-cinematic';
import { dungeonSceneFor } from './dungeon-scenes';

export const passageMs = 1500;
export const easePassage = (progress: number) => progress * progress * (3 - 2 * progress);

export function createChapterField(container: HTMLElement) {
  const tiles = [new Image(), new Image()];
  for (const image of tiles) {
    image.alt = '';
    image.draggable = false;
    image.className = 'exp-chapter-tile';
    container.append(image);
  }
  let corridor: ReturnType<typeof createCorridor> | undefined;
  let stage = -1;
  let next = -1;
  let lastPan = -1;
  function source(tile: HTMLImageElement, index: number) {
    tile.src = dungeonSceneFor(index).backdrop.url;
  }
  return {
    paint(room: number, pan: number, passage?: { progress: number; boarding: boolean }, view?: { width: number; height: number; zoom: number; floorY: number; travel: number }) {
      if (!corridor && room === stage && !passage && lastPan === pan) return 0;
      lastPan = passage ? -1 : pan;
      if (stage !== room) {
        stage = room;
        corridor?.remove();
        const scene = dungeonSceneFor(room);
        corridor = scene.cinema && view ? createCorridor(container, scene) : undefined;
        tiles[0].hidden = !!corridor;
        if (!corridor) source(tiles[0], room);
        if (room < 6) {
          next = room + 1;
          source(tiles[1], next);
        }
      }
      const shift = passage && !passage.boarding ? easePassage(passage.progress) * 100 : 0;
      if (!corridor) tiles[0].style.transform = `translateX(${-shift}%)`;
      if (!corridor) tiles[0].style.objectPosition = `${Math.max(0, Math.min(100, pan))}% 61%`;
      tiles[1].hidden = !shift || next !== room + 1;
      if (!tiles[1].hidden) {
        tiles[1].style.transform = `translateX(${100 - shift}%)`;
        tiles[1].style.objectPosition = '0% 61%';
      }
      container.style.setProperty('--passage-shade', String(passage
        ? (passage.boarding ? easePassage(passage.progress) * .96 : Math.sin(Math.PI * passage.progress) * .38)
        : 0));
      return corridor && view ? corridor.paint(view.width, view.height, view.zoom, view.floorY, view.travel, shift) : 0;
    },
  };
}
