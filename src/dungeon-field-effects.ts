import { drawVfxGlyph, skillVfxElement, vfxStyle } from './dungeon-vfx';
import type { DungeonVfxSettings } from './dungeon-vfx-settings';
import type { ExpeditionRun, FieldPoint } from './game/dungeon/expedition-state';
import { projectDungeonPoint, type DungeonProjection } from './dungeon-projection';

import basicSlashUrl from './assets/captain/basic-slash.png';

import risingSlashUrl from './assets/captain/rising-slash.png';

const risingSlash = typeof Image === 'undefined' ? undefined : new Image();
if (risingSlash) risingSlash.src = risingSlashUrl;

const basicSlash = typeof Image === 'undefined' ? undefined : new Image();
if (basicSlash) basicSlash.src = basicSlashUrl;

const gold = '#ffb74f';
const steel = '#ff695b';
const mint = '#8ee9ba';
const aqua = '#66e0ff';
const white = '#fff6d7';
const tau = Math.PI * 2;

export function paintDungeonEffects(ctx: CanvasRenderingContext2D, run: ExpeditionRun, projection: DungeonProjection, strength: number, camera: number, settings: DungeonVfxSettings, fraction: number) {
  const visualTick = run.tick + fraction;
  const scale = Math.max(.66, Math.min(1.5, projection.spriteWidth / 760));
  const size = scale * settings.effectScale;
  const pixels = Math.max(1, Math.round(size * 2));
  const project = (point: FieldPoint) => projectDungeonPoint({ x: point.x - camera, y: point.y }, projection);
  const body = (point: FieldPoint, height = 25) => {
    const position = project(point);
    return { x: position.x, y: position.y - height * scale * settings.actorScale };
  };
  const visible = (point: FieldPoint, margin = 110) =>
    point.x >= -margin && point.x <= ctx.canvas.clientWidth + margin;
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
    const element = skillVfxElement(shot.skill, shot.element) ?? 'earth';
    const color = powder ? gold : vfxStyle(element).color;
    const length = (cannon ? 32 : powder ? 25 : 21) * size;
    const tail = { x: position.x - Math.cos(angle) * length, y: position.y - Math.sin(angle) * length };
    if (powder) {
      ctx.globalAlpha = .56 + .3 * strength;
      trace(tail, position, cannon ? 5 : 3, color);
      ctx.globalAlpha = 1;
      trace({ x: (tail.x + position.x) / 2, y: (tail.y + position.y) / 2 }, position, 1.4, white);
      pixel(position.x, position.y, (cannon ? 3 : 2) * pixels, cannon ? '#704a39' : color);
      pixel(position.x + pixels, position.y - pixels, pixels, white);
      if (shot.skill.traits.length && strength >= .25) {
        ctx.globalAlpha = .85;
        drawVfxGlyph(ctx, element, tail.x, tail.y, (cannon ? 9 : 6) * size, angle, true);
        drawVfxGlyph(ctx, element, position.x, position.y, (cannon ? 5 : 3.5) * size, angle);
      }
      if (cannon && strength >= .35) {
        ctx.globalAlpha = .47;
        pixel(tail.x, tail.y + pixels, 3 * pixels, '#c4aaa0');
      }
    } else {
      for (let index = strength >= .5 ? 3 : 1; index > 0; index--) {
        const ratio = index / 3;
        const point = {
          x: position.x + (tail.x - position.x) * ratio,
          y: position.y + (tail.y - position.y) * ratio + Math.sin(visualTick * .28 + index) * 4 * size * ratio,
        };
        ctx.globalAlpha = (1 - ratio * .71) * (.31 + strength * .57);
        drawVfxGlyph(ctx, element, point.x, point.y, (6 - index * .9) * size, angle, true);
      }
      ctx.globalAlpha = .97;
      drawVfxGlyph(ctx, element, position.x, position.y, 7 * size, angle);
    }
  }

  if (strength <= 0) { ctx.globalAlpha = 1; return; }

  for (const zone of run.zones.slice(-8)) {
    const floor = project(zone);
    if (!visible(floor)) continue;
    const floating = body(zone, 31 + Math.sin(visualTick * .28 + zone.id) * 7);
    const element = skillVfxElement(zone.skill, zone.element) ?? 'water';
    const tone = vfxStyle(element).color;
    const radius = Math.min(zone.radius * projection.width, 76 * size);
    ctx.globalAlpha = strength * .48;
    ring(floor, radius, .27, tone);
    ctx.globalAlpha = strength * .77;
    for (let index = 0; index < 6; index++) {
      const angle = visualTick * .19 + index * tau / 6;
      pixel(floating.x + Math.cos(angle) * radius * .42, floating.y + Math.sin(angle) * 13 * size,
        pixels * (index % 2 ? 2 : 1), tone);
    }
    drawVfxGlyph(ctx, element, floating.x, floating.y, 11 * size, Math.sin(visualTick * .18) * .33);
  }

  for (const fx of run.effects.slice(-40)) {
    if (visualTick < fx.started) continue;
    const elapsed = (visualTick - fx.started) / Math.max(1, fx.until - fx.started);
    const from = body(fx.from);
    const impact = body(fx.to);
    const floor = project(fx.to);
    if (!visible(from) && !visible(impact)) continue;
    const angle = Math.atan2(impact.y - from.y, impact.x - from.x);
    const power = (1 - elapsed) * (.44 + .56 * strength);
    const element = fx.poison ? 'poison' : fx.element;
    const tone = element ? vfxStyle(element).color : fx.weapon === 'blade' ? steel : gold;
    const radius = Math.max(14 * size, Math.min(88 * size, projection.width * fx.radius));
    ctx.globalAlpha = power;
    switch (fx.kind) {
      case 'risingSlash':
      case 'basicSlash':
      case 'slash': {
        const sheet = fx.kind === 'risingSlash' ? risingSlash : fx.kind === 'basicSlash' ? basicSlash : undefined;
        if (sheet?.naturalWidth) {
          const frame = Math.max(0, Math.min(11, Math.floor(elapsed * 12)));
          // Sheet contact is at (149, 76) in the original 240 × 136 scene.
          const direction = impact.x < from.x ? -1 : 1;
          ctx.save();
          ctx.translate(impact.x, impact.y);
          ctx.rotate(Math.atan2(impact.y - from.y, Math.abs(impact.x - from.x)) * direction);
          ctx.scale(direction * size * .7, size * .7);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = .44 + .56 * strength;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(sheet, frame % 4 * 720, Math.floor(frame / 4) * 408, 720, 408, -149, -76, 240, 136);
          ctx.restore();
          break;
        }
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
        if (element) drawVfxGlyph(ctx, element, impact.x, impact.y - elapsed * 6 * size, (4 + elapsed * (dramatic ? 18 : 12)) * size, angle);
        sparks(impact, elapsed, fx.id, flash, radius * (dramatic ? 1.29 : 1), dramatic ? 27 * size : 17 * size);
        break;
      }
    }
  }
  ctx.globalAlpha = 1;
}
