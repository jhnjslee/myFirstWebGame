import { createChapterField, passageMs } from './dungeon-chapter-field';
import { chapterActors, chapterClip, drawChapterSprite, frameAt, warmChapterActor } from './dungeon-chapter-sprites';
import { chapterScenes } from './dungeon-scenes';
import { dungeonProjection, projectDungeonPoint } from './dungeon-projection';
import { rooms } from './game/dungeon/chapter';

const input = <T extends HTMLElement>(id: string) => document.querySelector<T>('#' + id)!;
const stage = input<HTMLSelectElement>('stage');
const actor = input<HTMLSelectElement>('actor');
const motion = input<HTMLSelectElement>('motion');
const canvas = input<HTMLCanvasElement>('actors');
const ctx = canvas.getContext('2d')!;
const field = createChapterField(input('backdrop'));
const info = input('info');
const floor = input<HTMLInputElement>('floor');
const density = input<HTMLSelectElement>('density');
const fps = input<HTMLInputElement>('fps');
const scale = input<HTMLInputElement>('scale');
const flip = input<HTMLInputElement>('flip');
const loop = input<HTMLInputElement>('loop');
const tour = input<HTMLButtonElement>('tour');
const pan = input<HTMLInputElement>('pan');
const selected = () => actor.value as keyof typeof chapterActors;
let started = performance.now();
let tourStarted: number | undefined;
const standMs = 4600;

stage.replaceChildren(...rooms.map((room, index) => new Option(String(index + 1).padStart(2, '0') + ' · ' + room.name, String(index))));
function selectedMotion() {
  const choice = chapterActors[selected()].clips[motion.value];
  fps.value = String(choice.fps);
  loop.checked = choice.loop;
  started = performance.now();
}
function selectActor() {
  motion.replaceChildren(...Object.keys(chapterActors[selected()].clips).map(name => new Option(name, name)));
  motion.value = 'idle';
  selectedMotion();
}
selectActor();
actor.addEventListener('change', selectActor);
motion.addEventListener('change', selectedMotion);
stage.addEventListener('change', () => { tourStarted = undefined; tour.textContent = '7개 구역 연속 이동'; pan.disabled = false; });
tour.addEventListener('click', () => {
  tourStarted = tourStarted === undefined ? performance.now() : undefined;
  tour.textContent = tourStarted === undefined ? '7개 구역 연속 이동' : '이동 중지';
  pan.disabled = tourStarted !== undefined;
});
input('replay').addEventListener('click', () => { started = performance.now(); });
input('reload').addEventListener('click', async () => {
  await warmChapterActor(selected(), true);
  started = performance.now();
});

function tick(now: number) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const elapsed = tourStarted === undefined ? 0 : now - tourStarted;
  const slot = standMs + passageMs;
  const room = tourStarted === undefined ? stage.selectedIndex : Math.min(6, Math.floor(elapsed / slot));
  const local = tourStarted === undefined ? 0 : elapsed - room * slot;
  if (tourStarted !== undefined) stage.selectedIndex = room;
  const progress = room < 6 && local > standMs ? Math.min(1, (local - standMs) / passageMs) : 0;
  field.paint(room, tourStarted === undefined ? pan.valueAsNumber : Math.min(100, local / standMs * 100),
    progress ? { progress, boarding: false } : undefined);
  if (tourStarted !== undefined && elapsed >= slot * 6 + standMs) {
    tourStarted = undefined;
    tour.textContent = '7개 구역 연속 이동';
    pan.disabled = false;
  }
  const scene = chapterScenes[room];
  const projection = dungeonProjection(width, height, scene.backdrop.width, scene.backdrop.height, scene.floor);
  ctx.clearRect(0, 0, width, height);
  if (floor.checked) {
    const top = projectDungeonPoint({ x: 0, y: .53 }, projection).y;
    const bottom = projectDungeonPoint({ x: 0, y: .858 }, projection).y;
    ctx.fillStyle = '#68d9a324';
    ctx.fillRect(projection.left, top, projection.width, bottom - top);
    ctx.strokeStyle = '#6bddab';
    ctx.strokeRect(projection.left, top, projection.width, bottom - top);
  }
  const elapsedClip = (now - started) / 1000;
  const main = chapterClip(selected(), motion.value);
  const groups = [[1, 5], [3, 10], [4, 15]][density.selectedIndex];
  const sprites = groups.flatMap((count, group) => Array.from({ length: count }, (_, index) => ({
    group, index, x: (group ? .52 : .10) + (index % 5) * (group ? .087 : .093),
    y: .55 + (index % 3) * .13,
  }))).sort((a, b) => a.y - b.y);
  for (const item of sprites) {
    const featured = item.group === 0 && item.index === 0;
    const clip = featured ? main : chapterClip(item.group ? 'harborGuard' : 'swordsman', progress ? 'walk' : 'idle');
    if (!clip) continue;
    const frame = frameAt(clip, featured ? elapsedClip : elapsedClip + item.index * .13,
      featured ? Math.max(1, Math.min(60, fps.valueAsNumber || 8)) : undefined, featured ? loop.checked : undefined);
    const point = projectDungeonPoint({ x: item.x + progress * (1 - progress) * .4, y: item.y }, projection);
    const size = projection.spriteWidth * (item.group ? .00080 : .0010) * (featured ? Math.max(.25, Math.min(3, scale.valueAsNumber || 1)) : 1);
    const facing = featured && flip.checked ? (clip.facing === 'left' ? 'right' : 'left') : clip.facing;
    drawChapterSprite(ctx, clip, frame, point.x, point.y, size, facing);
    if (floor.checked && featured) {
      ctx.fillStyle = '#6bddab';
      ctx.fillRect(point.x - 4, point.y - 1, 8, 2);
      ctx.fillRect(point.x - 1, point.y - 4, 2, 8);
    }
    if (featured) {
      const impact = frame.cell === clip.motion.impactFrame ? ' · 공격 표시' : '';
      const effect = frame.cell === clip.motion.effectFrame ? ' · 효과 표시' : '';
      const label = `${rooms[room].name} · ${scene.backdrop.width}×${scene.backdrop.height} · 셀 ${frame.cell + 1} / ${clip.cells.length}${impact}${effect}`;
      if (info.textContent !== label) info.textContent = label;
    }
  }
  if (!main) info.textContent = '이미지를 읽는 중이거나 시트 규격이 일치하지 않습니다.';
  requestAnimationFrame(tick);
}
void warmChapterActor('swordsman');
void warmChapterActor('harborGuard');
requestAnimationFrame(tick);
