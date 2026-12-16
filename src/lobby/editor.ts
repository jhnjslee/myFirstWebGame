import '../style.css';
import './editor.css';
import { mountShip } from '../ship-ui';
import { validateLobbyRoutes } from '../game/ship';
import { imagePath, lobbyDefaults, lobbyHeight, lobbyWidth, validateLobby, type LobbyConfig, type LobbyPoint } from './config';
import { insidePolygon, tracePolygon } from './geometry';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sections = get<HTMLSelectElement>('section');
const items = get<HTMLSelectElement>('item');
const fields = get('fields');
const overlay = get<HTMLCanvasElement>('editor-overlay');
const ctx = overlay.getContext('2d')!;
const canvas = get<HTMLCanvasElement>('ship-deck');
const status = get('status');
const apply = get<HTMLButtonElement>('apply');
const test = get<HTMLButtonElement>('test');
const compare = get<HTMLInputElement>('compare');
const showAll = get<HTMLInputElement>('show-all');
const hideControlled = get<HTMLInputElement>('hide-controlled');
const storageKey = 'pirate-lobby-editor-draft-v1';

let applied: LobbyConfig = structuredClone(lobbyDefaults);
const draft = structuredClone(applied);
let testing = false;
let tested = '';
let drawing: LobbyPoint[] | undefined;
let dragging: LobbyPoint | undefined;
let dragOffset: LobbyPoint | undefined;
let changedDuringDrag = false;
const keys = new Set<string>();

type Item = Record<string, unknown>;
type Category = { label: string; list: () => Item[]; help: string; factory?: () => Item; minPoints?: number };
const list = (value: unknown) => value as Item[];
const point = (x: number, y: number) => ({ x, y });
const box = (x: number, y: number) => [point(x, y), point(x + 90, y), point(x + 90, y + 42), point(x, y + 42)];
const id = () => 'item-' + Date.now().toString(36);
const categories: Record<string, Category> = {
  layers: { label: '배경 레이어', list: () => list(draft.layers), help: '표시, 위치, 크기, 깊이와 투명도를 조정합니다. 원본 배경 비교를 켜면 처음 이미지와 비교할 수 있습니다.',
    factory: () => ({ ...draft.layers[0], id: id(), enabled: false }) },
  floors: { label: '이동 가능 영역', list: () => list(draft.navigation.floors), minPoints: 3, help: '층을 선택한 뒤 배경 위에 다각형을 그리거나 꼭짓점을 끌어 수정합니다.' },
  blocked: { label: '이동 금지 영역', list: () => list(draft.navigation.blocked), minPoints: 3, help: '가구·기둥·벽이 있는 곳을 다각형으로 막습니다.',
    factory: () => ({ id: id(), floor: 1, points: box(450, 490) }) },
  stairs: { label: '계단 경로', list: () => list(draft.navigation.stairs), minPoints: 3, help: '위쪽에서 아래쪽으로 시작점, 경유점, 종료점을 찍습니다. 폭은 경로 좌우의 거리입니다.',
    factory: () => ({ id: id(), from: 3, to: 2, halfWidth: 25, points: [point(830, 303), point(812, 338), point(798, 372)] }) },
  start: { label: '플레이어 시작 위치', list: () => [{ position: draft.navigation.start }], help: '시작 위치의 표시점을 드래그합니다.' },
  facilities: { label: '시설', list: () => list(draft.facilities), help: '초록 원은 캐릭터의 도착 위치, 노란 사각형은 시설의 클릭 영역입니다. 두 점을 따로 드래그할 수 있습니다.' },
  characters: { label: '캐릭터', list: () => list(draft.characters.actors), help: '캐릭터를 클릭해 선택하고 드래그합니다. 발·의자 기준점은 프레임 안의 0~1 비율입니다. 정지 PNG는 프레임 1, FPS 0으로 둡니다.' },
  occlusion: { label: '난간·가구 가림 마스크', list: () => list(draft.occlusion), minPoints: 3, help: '가릴 원본 레이어 ID를 지정하고 앞쪽 난간이나 가구만 다각형으로 감싸세요. 계단 본체는 깊이 25, 앞 난간은 깊이 40을 사용합니다.',
    factory: () => ({ id: id(), layer: '04_stairs_left', enabled: true, depth: 40, points: box(70, 420) }) },
  windows: { label: '창문 영역', list: () => list(draft.environment.windows), minPoints: 3, help: '환경 오브젝트가 보일 창문 영역을 그립니다. 깊이 20의 선실 레이어가 창틀과 벽을 가립니다.',
    factory: () => ({ id: id(), points: box(210, 150) }) },
  environment: { label: '환경 오브젝트', list: () => list(draft.environment.objects), minPoints: 2, help: '이동 경로를 그리고 표시를 켜세요. 경로 속도는 픽셀/초, 등장 간격은 초입니다. 파일을 비우면 가림 검사용 도형을 사용합니다.',
    factory: () => ({ id: id(), label: '환경 오브젝트', enabled: false, image: '', points: [point(90, 160), point(520, 177)], height: 22, speed: 80, interval: 2, frames: 1, firstFrame: 0, fps: 0, depth: 10 }) },
};
const captions: Record<string, string> = {
  id: 'ID', image: '이미지 경로', enabled: '표시', visible: '표시', depth: '깊이', scale: '배율', opacity: '불투명도',
  layer: '원본 레이어 ID', floor: '층', from: '시작 층', to: '종료 층', halfWidth: '좌우 폭', frames: '프레임 수',
  fps: 'FPS', firstFrame: '시작 프레임 (0부터)', loop: '반복 재생', flip: '좌우 반전', contact: '접지 방식', feet: '발 기준점', seat: '의자 기준점',
  shadow: '그림자 이동량', height: '높이', width: '너비', radius: '상호작용 거리', crew: '조작 캐릭터 연결 ID',
  label: '이름', activity: '활동', position: '배치 위치', station: '도착 위치', click: '클릭 영역 중심',
  action: '시설 안내', icon: '아이콘', speed: '이동 속도', interval: '등장 간격', points: '경유점',
};
const immutable = new Set(['destination', 'crew']);
const active = () => categories[sections.value];
const item = () => active().list()[items.selectedIndex];
const option = (value: string, label: string) => new Option(label, value);

const ship = mountShip(canvas, get('ship-stations'), get<HTMLCanvasElement>('ship-minimap'),
  () => ({
    x: Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    y: Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup')),
  }), destination => note('시설 연결 확인 · ' + (draft.facilities.find(room => room.destination === destination)?.label ?? destination)), {
    config: draft, compare: () => compare.checked && !testing, showAll: () => showAll.checked && !testing,
    inputAllowed: () => testing,
  });

function note(message: string, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}

function invalidate() {
  tested = '';
  apply.disabled = true;
}

function refresh() {
  ship.refresh();
  drawOverlay();
}

function chooseItem(index = 0) {
  const options = active().list();
  items.replaceChildren(...options.map((entry, i) =>
    option(String(i), String(entry.label ?? entry.id ?? '시작 위치'))));
  items.selectedIndex = Math.min(index, options.length - 1);
  get('add').hidden = !active().factory;
  get('remove').hidden = !active().factory || !item() || sections.value === 'layers' && options.length === 1;
  get('help').textContent = active().help;
  hideControlled.checked = draft.characters.hideControlled;
  renderFields();
  drawOverlay();
}

function renderFields() {
  fields.replaceChildren();
  get('draw-points').hidden = !active().minPoints || !item() || testing || Boolean(drawing);
  get('finish-points').hidden = !drawing;
  get('cancel-points').hidden = !drawing;
  const entry = item();
  if (!entry) return;

  function addFields(record: Item, prefix = '') {
    for (const [key, value] of Object.entries(record)) {
      const label = (prefix ? prefix + ' ' : '') + (captions[key] ?? key);
      if (immutable.has(key)) continue;
      if (Array.isArray(value)) {
        value.forEach((child, index) => addFields(child as Item, label + ' ' + (index + 1)));
        continue;
      }
      if (value && typeof value === 'object') {
        addFields(value as Item, label);
        continue;
      }
      if (key === 'id' && sections.value === 'characters') continue;
      const row = document.createElement('label');
      row.className = 'field';
      const text = document.createElement('span');
      text.textContent = label;
      const input = document.createElement('input');
      input.type = typeof value === 'boolean' ? 'checkbox' : typeof value === 'number' ? 'number' : 'text';
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = String(value);
      if (input.type === 'number') input.step = 'any';
      input.disabled = testing;
      input.addEventListener('change', () => {
        if (input.type === 'number' && !Number.isFinite(input.valueAsNumber)) {
          input.value = String(record[key]);
          return;
        }
        const old = record[key];
        const next = input.type === 'checkbox' ? input.checked : input.type === 'number' ? input.valueAsNumber : input.value;
        if (key === 'floor' && sections.value === 'characters') {
          const floor = draft.navigation.floors.find(area => area.floor === next);
          if (!floor) { input.value = String(old); return; }
          const position = record.position as LobbyPoint;
          const center = floor.points.reduce((sum, p) => point(sum.x + p.x / floor.points.length, sum.y + p.y / floor.points.length), point(0, 0));
          const sameColumn = point(position.x, center.y);
          Object.assign(position, insidePolygon(sameColumn, floor.points) ? sameColumn : center);
        }
        record[key] = next;
        if (key === 'id' && sections.value === 'layers') {
          for (const mask of draft.occlusion) if (mask.layer === old) mask.layer = String(next);
        }
        invalidate();
        refresh();
        if (key === 'floor' && sections.value === 'characters') renderFields();
      });
      row.append(text, input);
      fields.append(row);
    }
  }
  addFields(entry);
}

function line(points: LobbyPoint[], closed: boolean, color: string, selected: boolean) {
  if (!points.length) return;
  if (closed) tracePolygon(ctx, points);
  else {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = selected ? 3 : 1.5;
  if (closed) {
    ctx.globalAlpha = .17;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.stroke();
  if (selected) points.forEach(p => handle(p, color));
}

function handle(p: LobbyPoint, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = '#12171c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawOverlay() {
  ctx.clearRect(0, 0, lobbyWidth, lobbyHeight);
  if (testing) return;
  const category = sections.value;
  const entry = item();
  if (category === 'facilities') {
    for (const room of draft.facilities) {
      if (room !== entry) continue;
      ctx.strokeStyle = '#ffcf73';
      ctx.strokeRect(room.click.x - room.width / 2, room.click.y - room.height / 2, room.width, room.height);
      ctx.beginPath();
      ctx.arc(room.station.x, room.station.y, room.radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#68edb1';
      ctx.stroke();
      handle(room.station, '#68edb1');
      handle(room.click, '#ffcf73');
    }
  } else if (category === 'characters') {
    for (const actor of draft.characters.actors) {
      if (actor === entry && actor.radius > 0) {
        ctx.beginPath();
        ctx.arc(actor.position.x, actor.position.y, actor.radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffcf73';
        ctx.stroke();
      }
      handle(actor.position, actor === entry ? '#ffcf73' : '#67d4ed');
    }
  } else if (category === 'start') handle(draft.navigation.start, '#67d4ed');
  else if (active().minPoints) {
    for (const group of active().list()) line(group.points as LobbyPoint[], active().minPoints === 3 && category !== 'stairs',
      category === 'blocked' ? '#ff8c80' : '#67d4ed', group === entry && !drawing);
  }
  if (drawing) line(drawing, false, '#ffcf73', true);
}

function cursor(event: PointerEvent) {
  const bounds = overlay.getBoundingClientRect();
  const bounded = (value: number, max: number) => Math.round(Math.max(0, Math.min(max, value)));
  return point(bounded((event.clientX - bounds.left) * lobbyWidth / bounds.width, lobbyWidth),
    bounded((event.clientY - bounds.top) * lobbyHeight / bounds.height, lobbyHeight));
}
function distance(a: LobbyPoint, b: LobbyPoint) { return Math.hypot(a.x - b.x, a.y - b.y); }

overlay.addEventListener('pointerdown', event => {
  if (testing || event.button !== 0) return;
  const p = cursor(event);
  if (drawing) {
    drawing.push(p);
    drawOverlay();
    return;
  }
  const entry = item();
  if (sections.value === 'characters') {
    const previous = draft.characters.actors[items.selectedIndex];
    const candidates = draft.characters.actors.filter(actor => Math.abs(actor.position.x - p.x) < actor.height * .55
      && p.y >= actor.position.y - actor.height && p.y <= actor.position.y + 18);
    const actor = candidates.includes(previous) ? previous : candidates.sort((a, b) => distance(a.position, p) - distance(b.position, p))[0];
    if (actor) {
      chooseItem(draft.characters.actors.indexOf(actor));
      dragging = actor.position;
    }
  } else {
    const points = entry ? [entry.position, entry.station, entry.click, ...((entry.points ?? []) as LobbyPoint[])]
      .filter(Boolean) as LobbyPoint[] : [];
    dragging = points.find(candidate => distance(candidate, p) < 19);
  }
  if (!dragging) return;
  dragOffset = point(dragging.x - p.x, dragging.y - p.y);
  changedDuringDrag = false;
  overlay.setPointerCapture(event.pointerId);
});
overlay.addEventListener('pointermove', event => {
  if (!dragging || !dragOffset) return;
  const p = cursor(event);
  Object.assign(dragging, point(Math.max(0, Math.min(lobbyWidth, p.x + dragOffset.x)),
    Math.max(0, Math.min(lobbyHeight, p.y + dragOffset.y))));
  changedDuringDrag = true;
  invalidate();
  refresh();
});
function finishDrag() {
  if (dragging && changedDuringDrag && sections.value === 'characters') {
    const floor = draft.navigation.floors.find(area => insidePolygon(dragging!, area.points));
    if (floor) item().floor = floor.floor;
  }
  dragging = undefined;
  dragOffset = undefined;
  if (changedDuringDrag) renderFields();
  changedDuringDrag = false;
}
overlay.addEventListener('pointerup', finishDrag);
overlay.addEventListener('pointercancel', finishDrag);

sections.replaceChildren(...Object.entries(categories).map(([value, category]) => option(value, category.label)));
sections.value = 'characters';
sections.addEventListener('change', () => { drawing = undefined; chooseItem(); });
items.addEventListener('change', () => { drawing = undefined; renderFields(); drawOverlay(); });
get('add').addEventListener('click', () => {
  const category = active();
  const entry = category.factory?.();
  if (!entry) return;
  category.list().push(entry);
  invalidate();
  chooseItem(category.list().length - 1);
  refresh();
});
get('remove').addEventListener('click', () => {
  active().list().splice(items.selectedIndex, 1);
  invalidate();
  chooseItem();
  refresh();
});
get('draw-points').addEventListener('click', () => { drawing = []; renderFields(); drawOverlay(); });
get('cancel-points').addEventListener('click', () => { drawing = undefined; renderFields(); drawOverlay(); });
get('finish-points').addEventListener('click', () => {
  if (!drawing || drawing.length < (active().minPoints ?? 0)) { note('점을 더 추가하세요.', true); return; }
  item().points = drawing;
  drawing = undefined;
  invalidate();
  renderFields();
  refresh();
});
compare.addEventListener('change', refresh);
showAll.addEventListener('change', refresh);
hideControlled.addEventListener('change', () => {
  draft.characters.hideControlled = hideControlled.checked;
  invalidate();
  refresh();
});

function enterMode(play: boolean) {
  testing = play;
  keys.clear();
  overlay.hidden = play;
  test.textContent = play ? '편집으로 돌아가기' : '플레이 테스트';
  sections.disabled = play;
  items.disabled = play;
  get<HTMLButtonElement>('add').disabled = play;
  get<HTMLButtonElement>('remove').disabled = play;
  hideControlled.disabled = play;
  ship.refresh(play);
  chooseItem(items.selectedIndex);
  if (play) canvas.focus({ preventScroll: true });
}
function problems() {
  const structure = validateLobby(draft);
  return structure.length ? structure : validateLobbyRoutes(draft);
}
async function checkImages() {
  const sprites = [...draft.characters.actors, ...draft.environment.objects].filter(sprite => imagePath(sprite.image));
  const images = [...draft.layers.map(layer => ({ ...layer, frames: 1 })), ...sprites];
  const invalid = await Promise.all(images.map(async ({ image: url, frames }) => {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return image.naturalWidth % frames ? url + ' 프레임 폭을 나눌 수 없습니다.' : undefined;
    } catch { return url + ' 파일을 불러올 수 없습니다.'; }
  }));
  return invalid.filter(Boolean);
}
test.addEventListener('click', async () => {
  if (testing) {
    enterMode(false);
    tested = JSON.stringify(draft);
    apply.disabled = false;
    note('플레이 테스트를 마쳤습니다. 게임 적용을 누르면 설정 6개를 백업하고 반영합니다.');
    return;
  }
  if (drawing) { note('먼저 경로를 확정하거나 취소하세요.', true); return; }
  const errors = problems();
  if (errors.length) { note(errors.join(' '), true); return; }
  test.disabled = true;
  const snapshot = JSON.stringify(draft);
  const invalidImages = await checkImages();
  test.disabled = false;
  if (invalidImages.length || snapshot !== JSON.stringify(draft)) {
    note(invalidImages.length ? invalidImages.join(' ') : '수정사항이 있습니다. 플레이 테스트를 다시 눌러 주세요.', true);
    return;
  }
  enterMode(true);
  note('WASD 또는 방향키로 이동하거나 바닥을 클릭하세요. 시설 도착 후 E를 누르면 연결을 확인할 수 있습니다.');
});
window.addEventListener('keydown', event => {
  if (!testing || event.target instanceof HTMLInputElement) return;
  const key = event.key.toLowerCase();
  if (key === 'escape') { test.click(); return; }
  if (key === 'e' || key === ' ') { event.preventDefault(); ship.interact(); return; }
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(key)) {
    event.preventDefault();
    keys.add(key);
  }
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); ship.resetInput(); });

get('save').addEventListener('click', () => {
  const errors = validateLobby(draft);
  if (errors.length) { note(errors.join(' '), true); return; }
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
    note('이 브라우저에 임시 저장했습니다. 실제 게임에는 아직 반영되지 않았습니다.');
  } catch { note('브라우저에서 임시 저장을 사용할 수 없습니다.', true); }
});
get('restore').addEventListener('click', () => {
  enterMode(false);
  Object.assign(draft, structuredClone(applied));
  drawing = undefined;
  invalidate();
  chooseItem();
  refresh();
  note('현재 게임 적용본을 불러왔습니다.');
});
apply.addEventListener('click', async () => {
  if (testing || tested !== JSON.stringify(draft)) { note('최종 배치로 플레이 테스트를 먼저 진행하세요.', true); return; }
  apply.disabled = true;
  try {
    const response = await fetch('/__lobby_editor/config', {
      method: 'PUT', headers: { 'content-type': 'application/json', 'x-lobby-editor': '1' },
      body: JSON.stringify({ base: JSON.stringify(applied), config: draft }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    applied = structuredClone(draft);
    note('로컬 게임에 적용했습니다. 백업 · ' + result.backup + '. 게임 탭을 새로고침하세요.');
  } catch (error) {
    note(error instanceof Error ? error.message : String(error), true);
    apply.disabled = false;
  }
});

async function load() {
  try {
    const response = await fetch('/__lobby_editor/config');
    if (response.ok) applied = await response.json();
  } catch { /* Bundled defaults are sufficient for preview. */ }
  Object.assign(draft, structuredClone(applied));
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (!validateLobby(parsed).length) Object.assign(draft, parsed);
    }
  } catch { /* A stale draft does not prevent opening the editor. */ }
  chooseItem();
  ship.show();
  ship.refresh(true);
}
void load();
