import { elements } from './game/dungeon/elements';
import type { ExpeditionRun, FieldPoint } from './game/dungeon/expedition-state';
import { projectDungeonPoint, type DungeonProjection } from './dungeon-projection';

const gold = '#ffb74f';
const steel = '#ff695b';
const mint = '#8ee9ba';
const aqua = '#66e0ff';
const white = '#fff6d7';
const tau = Math.PI * 2;

export function paintDungeonEffects(ctx: CanvasRenderingContext2D, run: ExpeditionRun, projection: DungeonProjection, strength: number, camera: number) {
  const size = Math.max(.66, Math.min(1.5, projection.spriteWidth / 760));
  const pixels = Math.max(1, Math.round(size * 2));
  const project = (point: FieldPoint) => projectDungeonPoint({ x: point.x - camera, y: point.y }, projection);
  const body = (point: FieldPoint, height = 25) => {
    const position = project(point);
    return { x: position.x, y: position.y - height * size };
  };
  const visible = (point: FieldPoint, margin = 110) =>
    point.x >= -margin && point.x <= projection.left + projection.width + margin;
  const pixel = (x: number, y: number, length: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - length / 2), Math.round(y - length / 2), length, length);
  };
  const trace = (from: FieldPoint, to: FieldPoint, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * size;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  };
  const ring = (point: FieldPoint, radius: number, flatten: number, color: string, width = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * size;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius, radius * flatten, 0, 0, tau);
    ctx.stroke();
  };
  const sparks = (origin: FieldPoint, life: number, id: number, color: string, spread: number, lift: number) => {
    const amount = strength >= .55 ? 8 : 4;
    for (let index = 0; index < amount; index++) {
      const angle = index * tau / amount + id * .41;
      const reach = (.45 + index % 3 * .26) * life * spread;
      const x = origin.x + Math.cos(angle) * reach;
      const y = origin.y + Math.sin(angle) * reach * .58 - life * lift;
      pixel(x, y, index % 3 === 0 ? pixels * 2 : pixels, index % 2 === 0 ? white : color);
    }
  };

  for (const shot of run.projectiles.slice(-48)) {
    const position = body(shot);
    if (!visible(position)) continue;
    const angle = Math.atan2(shot.dy * projection.height, shot.dx * projection.width);
    const cannon = shot.skill.weapon === 'cannon';
    const powder = cannon || shot.skill.weapon === 'gun';
    const color = powder ? gold : elements[shot.element].color;
    const length = (cannon ? 32 : powder ? 25 : 21) * size;
    const tail = { x: position.x - Math.cos(angle) * length, y: position.y - Math.sin(angle) * length };
    ctx.globalAlpha = .5 + .3 * strength;
    trace(tail, position, cannon ? 5 : 3, color);
    ctx.globalAlpha = 1;
    trace({ x: (tail.x + position.x) / 2, y: (tail.y + position.y) / 2 }, position, 1.4, white);
    pixel(position.x, position.y, (cannon ? 3 : powder ? 2 : 4) * pixels, cannon ? '#704a39' : color);
    pixel(position.x + pixels, position.y - pixels, pixels * (powder ? 1 : 2), white);
    if (strength >= .4) {
      ctx.globalAlpha = .5;
      pixel(tail.x, tail.y + pixels, cannon ? 3 * pixels : pixels, cannon ? '#b6a096' : color);
    }
  }

  if (strength <= 0) { ctx.globalAlpha = 1; return; }

  for (const zone of run.zones.slice(-8)) {
    const floor = project(zone);
    if (!visible(floor)) continue;
    const floating = body(zone, 31 + Math.sin(run.tick * .28 + zone.id) * 7);
    const tone = elements[zone.element].color;
    const radius = Math.min(zone.radius * projection.width, 76 * size);
    ctx.globalAlpha = strength * .48;
    ring(floor, radius, .27, tone);
    ctx.globalAlpha = strength * .77;
    for (let index = 0; index < 6; index++) {
      const angle = run.tick * .19 + index * tau / 6;
      pixel(floating.x + Math.cos(angle) * radius * .42, floating.y + Math.sin(angle) * 13 * size,
        pixels * (index % 2 ? 2 : 1), tone);
    }
    pixel(floating.x, floating.y, 7 * pixels, tone);
    pixel(floating.x + pixels, floating.y - pixels, 4 * pixels, white);
  }

  for (const fx of run.effects.slice(-40)) {
    const elapsed = (run.tick - fx.started) / Math.max(1, fx.until - fx.started);
    const from = body(fx.from);
    const impact = body(fx.to);
    const floor = project(fx.to);
    if (!visible(from) && !visible(impact)) continue;
    const angle = Math.atan2(impact.y - from.y, impact.x - from.x);
    const power = (1 - elapsed) * (.44 + .56 * strength);
    const tone = fx.element ? elements[fx.element].color : fx.weapon === 'blade' ? steel : gold;
    const radius = Math.max(14 * size, Math.min(88 * size, projection.width * fx.radius));
    ctx.globalAlpha = power;
    switch (fx.kind) {
      case 'slash': {
        const center = { x: (from.x + impact.x * 2) / 3, y: (from.y + impact.y * 2) / 3 };
        const arc = Math.min(70 * size, Math.max(25 * size, radius * .85, Math.hypot(impact.x - from.x, impact.y - from.y) * .53));
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(angle);
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.moveTo(-arc * .53, -arc * .78);
        ctx.quadraticCurveTo(arc * 1.43, -arc * .62, arc * .72, arc * .44);
        ctx.quadraticCurveTo(arc * .33, arc * .84, -arc * .51, arc * .38);
        ctx.quadraticCurveTo(arc * .88, arc * .18, -arc * .53, -arc * .78);
        ctx.fill();
        ctx.strokeStyle = white;
        ctx.lineWidth = pixels * 1.2;
        ctx.beginPath();
        ctx.moveTo(-arc * .45, -arc * .69);
        ctx.quadraticCurveTo(arc * 1.31, -arc * .62, arc * .64, arc * .42);
        ctx.stroke();
        ctx.restore();
        sparks(impact, elapsed, fx.id, tone, arc * .66, 14 * size);
        break;
      }
      case 'muzzle':
      case 'round': {
        const cannon = fx.weapon === 'cannon';
        const flash = { x: from.x + Math.cos(angle) * 13 * size, y: from.y + Math.sin(angle) * 13 * size };
        const ray = cannon ? 24 * size : 16 * size;
        for (let index = 0; index < 4; index++) {
          const turn = angle + (index - 1.5) * .47;
          trace(flash, { x: flash.x + Math.cos(turn) * ray, y: flash.y + Math.sin(turn) * ray }, index === 2 ? 4 : 2, gold);
        }
        pixel(flash.x, flash.y, cannon ? pixels * 6 : pixels * 3, white);
        if (fx.kind === 'round') {
          trace(flash, impact, 1.5, '#ffc789');
          sparks(impact, elapsed, fx.id, gold, 18 * size, 8 * size);
        }
        break;
      }
      case 'chain': {
        ctx.strokeStyle = tone;
        ctx.lineWidth = pixels * 1.7;
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        for (let index = 1; index < 5; index++) {
          const progress = index / 5;
          ctx.lineTo(from.x + (impact.x - from.x) * progress + Math.sin(index * 2.9 + fx.id) * 9 * size,
            from.y + (impact.y - from.y) * progress + Math.cos(index * 2.9 + fx.id) * 10 * size);
        }
        ctx.lineTo(impact.x, impact.y);
        ctx.stroke();
        sparks(impact, elapsed, fx.id, tone, 18 * size, 8 * size);
        break;
      }
      case 'guard': {
        const span = radius * (.74 + elapsed * .19);
        ring({ x: floor.x, y: floor.y - span * .68 }, span * .77, 1.26, aqua, 2);
        ring(floor, span, .31, aqua, 2);
        sparks(impact, elapsed, fx.id, aqua, span, 22 * size);
        break;
      }
      case 'restore':
      case 'rally': {
        const gleam = fx.kind === 'restore' ? mint : gold;
        ring(floor, radius * (.45 + elapsed * .55), .31, gleam, 2.2);
        const rise = { x: impact.x, y: impact.y - elapsed * 19 * size };
        trace({ x: rise.x - 7 * size, y: rise.y }, { x: rise.x + 7 * size, y: rise.y }, 2, gleam);
        trace({ x: rise.x, y: rise.y - 7 * size }, { x: rise.x, y: rise.y + 7 * size }, 2, white);
        sparks(impact, elapsed, fx.id, gleam, radius * .86, 25 * size);
        break;
      }
      default: {
        const dramatic = fx.kind === 'boss' || fx.kind === 'blast';
        const flash = dramatic && !fx.element ? gold : tone;
        if (fx.kind !== 'impact') {
          ring(floor, radius * (.25 + elapsed * .75), .34, flash, dramatic ? 3 : 2);
          if (dramatic) ring(floor, radius * (.15 + elapsed * .53), .29, white);
        }
        if (elapsed < .32) pixel(impact.x, impact.y, (dramatic ? 7 : 4) * pixels, white);
        sparks(impact, elapsed, fx.id, flash, radius * (dramatic ? 1.29 : 1), dramatic ? 27 * size : 17 * size);
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}
