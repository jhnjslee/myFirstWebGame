import captainWest from './assets/captain/walk/west.png';
import jailerSheet from './assets/guard-captain/motion.png';
import { sailors } from './game/characters';
import { createEnemySheet, createSailorSheet, enemyFrame, sailorFrame } from './game/pixel-art';
import { navyIdlePortrait } from './game/navy-art';
import { enemyFor, type CrewId, type EnemyId } from './game/dungeon/chapter';
import { elements } from './game/dungeon/cards';
import { rowAt, statusLabels, type CombatEvent, type DungeonRun } from './game/dungeon/run';

const art = new Map<string, string>();
let assets: Promise<void> | undefined;

export const sailorFor = (id: CrewId) => sailors.find((sailor) => sailor.id === id)!;

function crop(image: CanvasImageSource, x: number, y: number, width: number, height: number, flip = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
  return canvas.toDataURL('image/png');
}

export function loadDungeonArt() {
  if (assets) return assets;
  const crops = [
    ['party:captain', captainWest, 96, 0, 48, 48, true],
    ['enemy:jailer', jailerSheet, 104, 365, 100, 112, true],
  ] as const;
  const leadArt = crops.map(async ([key, url, x, y, width, height, flip]) => {
    const source = new Image();
    source.src = url;
    await source.decode();
    art.set(key, crop(source, x, y, width, height, flip));
  });
  const navyArt = (['conscript', 'recruit'] as const).map(async (kind) => {
    const frame = await navyIdlePortrait(kind);
    art.set(`enemy:${kind}`, frame.toDataURL());
  });
  assets = Promise.allSettled([...leadArt, ...navyArt]).then(() => {});
  return assets;
}

export function dungeonSprite(side: 'party' | 'enemy', id: CrewId | EnemyId) {
  const key = `${side}:${id}`;
  let url = art.get(key);
  if (!url) {
    const crew = side === 'party';
    const frame = crew ? sailorFrame : enemyFrame;
    const sheet = crew ? createSailorSheet(sailorFor(id as CrewId)) : createEnemySheet(enemyFor(id as EnemyId).art);
    url = crop(sheet, 0, 0, frame.width, frame.height, !crew);
    art.set(key, url);
  }
  return `<img src="${url}" alt="" draggable="false" />`;
}

const partyPositions = [[33, 64], [39, 83], [18, 57], [21, 75]] as const;
const enemyPositions = [[67, 64], [61, 83], [82, 57], [79, 75]] as const;

function effectText(events: CombatEvent[]) {
  const hit = events.filter(({ kind }) => kind === 'damage').reduce((sum, event) => sum + (event.amount ?? 0), 0);
  const heal = events.filter(({ kind }) => kind === 'heal').reduce((sum, event) => sum + (event.amount ?? 0), 0);
  if (heal) return `<span class="dungeon-float is-heal">+${heal}</span>`;
  if (hit) return `<span class="dungeon-float">−${hit}</span>`;
  if (events.some(({ kind }) => kind === 'damage')) return '<span class="dungeon-float is-heal">방어</span>';
  return '';
}

export function formationMarkup(run: DungeonRun) {
  const units = [
    ...run.party.map((unit) => ({ side: 'party' as const, unit, kind: unit.crew, name: sailorFor(unit.crew).name, large: false })),
    ...run.enemies.map((unit) => ({ side: 'enemy' as const, unit, kind: unit.kind, name: enemyFor(unit.kind).name, large: Boolean(enemyFor(unit.kind).large) })),
  ];
  return units.map(({ side, unit, kind, name, large }) => {
    const positions = side === 'party' ? partyPositions : enemyPositions;
    const [x, y] = large ? [64, 74] : positions[unit.slot];
    const events = run.events.filter((event) => event.side === side && event.slot === unit.slot);
    const action = events.find(({ kind }) => kind === 'skill') ?? events.find(({ kind }) => kind === 'attack');
    const impact = events.find(({ kind }) => kind === 'damage');
    const glow = action?.element ? elements[action.element].color : '#dcaa70';
    const statuses = statusLabels(unit);
    return `<div class="dungeon-unit" data-side="${side}" data-row="${rowAt(unit.slot)}" data-large="${large}" data-defeated="${!unit.hp}"
      style="--x:${x}%;--y:${y}%;--depth:${y};--glow:${glow}">
      <span class="dungeon-foot-shadow"></span>
      <div class="dungeon-actor" ${action ? `data-action="${action.kind}"` : ''} ${impact ? 'data-hit' : ''}>
        ${dungeonSprite(side, kind)}${action?.kind === 'skill' ? '<span class="dungeon-burst" aria-hidden="true"></span>' : ''}
      </div>
      <div class="dungeon-unit-meter"><strong>${name}</strong><progress max="${unit.maxHp}" value="${unit.hp}" aria-label="${name} 체력 ${unit.hp} / ${unit.maxHp}"></progress>
        <small>${statuses.join(' · ')}</small></div>${effectText(events)}
    </div>`;
  }).join('');
}

const colors = ['#323f45', '#283b42', '#423b38', '#393842', '#3c423a', '#493637', '#403047'];

export function paintDungeonBackdrop(canvas: HTMLCanvasElement, room: number) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const wall = h * .49;
  const hue = colors[room];
  let seed = 6579 + room * 329;
  const noise = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const polygon = (points: number[][], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#0b1218';
  ctx.fillRect(0, 0, w, h);
  for (let row = 0; row < 9; row++) {
    for (let col = -1; col < 16; col++) {
      const x = col * 37 + (row % 2) * 18;
      const y = row * 18;
      ctx.fillStyle = hue;
      ctx.globalAlpha = .36 + noise() * .42;
      ctx.fillRect(x, y, 35, 16);
      ctx.fillStyle = '#b2a58b';
      ctx.globalAlpha = .06 + noise() * .12;
      ctx.fillRect(x + 1, y, 32, 1);
      ctx.globalAlpha = 1;
    }
  }
  for (const x of [w * .19, w * .5, w * .81]) {
    const r = x === w * .5 ? 46 : 35;
    ctx.beginPath();
    ctx.arc(x, 84, r, Math.PI, 0);
    ctx.lineTo(x + r, wall);
    ctx.lineTo(x - r, wall);
    ctx.closePath();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#42464a';
    ctx.stroke();
    ctx.fillStyle = '#12171d';
    ctx.fill();
    for (let bar = -2; bar <= 2; bar++) {
      ctx.fillStyle = '#505457';
      ctx.fillRect(x + bar * 12, 77, 3, wall - 77);
      ctx.fillStyle = '#263036';
      ctx.fillRect(x + bar * 12 + 3, 77, 3, wall - 77);
    }
    ctx.fillStyle = '#565454';
    ctx.fillRect(x - r + 6, 96, (r - 6) * 2, 4);
  }
  ctx.fillStyle = '#14191a';
  ctx.fillRect(0, wall, w, h - wall);
  const depths = [0, .065, .145, .24, .365, .52, .715, 1];
  for (let row = 0; row < depths.length - 1; row++) {
    const top = depths[row];
    const bottom = depths[row + 1];
    const center = w / 2;
    const point = (column: number, depth: number) => [Math.round(center + column * (24 + 46 * depth)), Math.round(wall + depth * (h - wall))];
    for (let col = -12; col < 12; col++) {
      const offset = col + (row % 2) * .5;
      const edge = offset + .95;
      const light = 22 + Math.floor(noise() * 15) + (Math.abs(col) === 2 ? 5 : 0);
      polygon([point(offset, top), point(edge, top), point(edge, bottom - .007), point(offset, bottom - .007)], `rgb(${light + 8},${light + 3},${light})`);
    }
  }
  for (const x of [w * .1, w * .34, w * .66, w * .90]) {
    const y = 103;
    const light = ctx.createRadialGradient(x, y + 8, 2, x, y + 8, 66);
    light.addColorStop(0, '#ffab4e80');
    light.addColorStop(.38, '#b85d3042');
    light.addColorStop(1, '#5c230000');
    ctx.fillStyle = light;
    ctx.fillRect(x - 67, y - 67, 134, 134);
    ctx.fillStyle = '#4c3526';
    ctx.fillRect(x - 2, y - 1, 4, 15);
    ctx.fillStyle = '#f08036';
    ctx.fillRect(x - 3, y - 7, 6, 10);
    ctx.fillStyle = '#ffe8a1';
    ctx.fillRect(x - 1, y - 5, 3, 7);
  }
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#080d13d0');
  shade.addColorStop(.48, '#080d1312');
  shade.addColorStop(.8, '#080d1310');
  shade.addColorStop(1, '#080d13c0');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}
