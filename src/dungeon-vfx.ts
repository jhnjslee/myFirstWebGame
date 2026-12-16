import type { FieldPoint } from './game/dungeon/expedition-state';
import type { Element } from './game/dungeon/elements';
import type { ResolvedSkill } from './game/dungeon/expedition-build';
import type { DungeonVfxSettings } from './dungeon-vfx-settings';

export type VfxElement = Element | 'poison';
type Shape = 'ember' | 'drop' | 'ribbon' | 'bolt' | 'bubble' | 'shard';
const glyphs: Record<VfxElement, { shape: Shape; color: string; core: string; gravity: number; drift: number }> = {
  fire: { shape: 'ember', color: '#ff783d', core: '#ffdf8a', gravity: -46, drift: 16 },
  water: { shape: 'drop', color: '#55caff', core: '#d2fbff', gravity: 88, drift: 3 },
  wind: { shape: 'ribbon', color: '#9be9c5', core: '#e8fff4', gravity: -8, drift: 110 },
  lightning: { shape: 'bolt', color: '#ffdb54', core: '#fffadb', gravity: 0, drift: 56 },
  poison: { shape: 'bubble', color: '#98cf42', core: '#d9ff86', gravity: -32, drift: 30 },
  earth: { shape: 'shard', color: '#f6b96d', core: '#fff1c6', gravity: 140, drift: 8 },
  shadow: { shape: 'shard', color: '#c698ee', core: '#f0d6ff', gravity: -12, drift: -18 },
};

export const vfxStyle = (element: VfxElement = 'earth') => glyphs[element];
export function skillVfxElement(skill: Pick<ResolvedSkill, 'base' | 'traits' | 'element'>, tint?: Element): VfxElement | undefined {
  return skill.base === 'toxin' || skill.traits[0]?.id === 'venom' ? 'poison' : tint ?? skill.element;
}

export function spriteSheetFrame(elapsedMs: number, durationMs: number, frames: number) {
  return Math.max(0, Math.min(frames - 1, Math.floor(elapsedMs * frames / Math.max(1, durationMs))));
}

export function hitIntensity(amount: number, maxHp: number, critical: boolean, heavy: boolean) {
  return Math.min(1, Math.max(.21, amount / Math.max(1, maxHp) * 1.7) + (critical ? .27 : 0) + (heavy ? .37 : 0));
}

export function drawVfxGlyph(ctx: CanvasRenderingContext2D, element: VfxElement, x: number, y: number, radius: number, angle = 0, trail = false) {
  const { shape, color, core } = vfxStyle(element);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, Math.round(radius * .29));
  ctx.beginPath();
  switch (shape) {
    case 'ember':
      ctx.moveTo(radius, 0); ctx.lineTo(-radius * .42, -radius); ctx.lineTo(-radius * 1.55, -radius * .5);
      ctx.lineTo(-radius * .69, -.18 * radius); ctx.lineTo(-radius * 1.33, radius * .51);
      ctx.lineTo(-radius * .14, radius * .79); ctx.closePath(); ctx.fill();
      break;
    case 'drop':
      ctx.moveTo(-radius * 1.3, 0); ctx.quadraticCurveTo(radius * .27, -radius * 1.18, radius * .89, -.45 * radius);
      ctx.quadraticCurveTo(radius * 1.28, 0, radius * .89, .47 * radius);
      ctx.quadraticCurveTo(radius * .27, radius * 1.18, -radius * 1.3, 0); ctx.fill();
      break;
    case 'ribbon':
      ctx.moveTo(-radius * 1.7, radius * .28); ctx.quadraticCurveTo(radius * .13, -radius, radius, -radius * .22);
      ctx.quadraticCurveTo(radius * 1.21, radius * .23, radius * .43, radius * .34); ctx.stroke();
      if (!trail) { ctx.beginPath(); ctx.moveTo(-radius * .9, radius * .56); ctx.lineTo(radius * .2, radius * .48); ctx.stroke(); }
      break;
    case 'bolt':
      ctx.moveTo(-radius * 1.7, -.37 * radius); ctx.lineTo(-radius * .62, -.23 * radius);
      ctx.lineTo(-radius * .27, radius * .32); ctx.lineTo(radius * .38, -radius * .71); ctx.lineTo(radius, 0); ctx.stroke();
      break;
    case 'bubble':
      ctx.arc(0, 0, radius * .68, 0, Math.PI * 2); trail ? ctx.stroke() : ctx.fill();
      if (!trail) { ctx.beginPath(); ctx.arc(-radius, -.55 * radius, radius * .32, 0, Math.PI * 2); ctx.stroke(); }
      break;
    default:
      ctx.moveTo(radius, 0); ctx.lineTo(.24 * radius, -.65 * radius); ctx.lineTo(-radius, -.23 * radius);
      ctx.lineTo(-radius * .4, radius * .68); ctx.closePath(); ctx.fill();
  }
  if (!trail) {
    ctx.fillStyle = core;
    const size = Math.max(1, Math.round(radius * .45));
    ctx.fillRect(Math.round(.21 * radius), -size, size, size);
  }
  ctx.restore();
}

interface Particle {
  point: FieldPoint;
  born: number;
  life: number;
  vx: number;
  vy: number;
  size: number;
  element: VfxElement;
  angle: number;
}
const maxParticles = 168;
const advance = Math.PI * (3 - Math.sqrt(5));

export function createVfxParticles() {
  const live: Particle[] = [];
  const pool: Particle[] = [];

  function emit(point: FieldPoint, element: VfxElement, strength: number, now: number, settings: DungeonVfxSettings, quality: number, death = false) {
    const quantity = Math.min(maxParticles - live.length, Math.round(settings.particleCount * quality * (.48 + strength * .6 + (death ? .36 : 0))));
    for (let index = 0; index < quantity; index++) {
      const angle = index * advance + now % advance;
      const speed = (35 + (index % 4) * 19) * (.53 + strength);
      const item = pool.pop() ?? {} as Particle;
      Object.assign(item, { point, born: now, life: settings.particleLifeMs * (.7 + index % 5 * .11) / settings.animationSpeed,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * .66 - (death ? 18 : 31),
        size: 2 + index % 3, element, angle });
      live.push(item);
    }
  }

  function paint(ctx: CanvasRenderingContext2D, now: number, screen: (point: FieldPoint) => FieldPoint, scale: number) {
    for (let index = live.length - 1; index >= 0; index--) {
      const particle = live[index];
      const progress = (now - particle.born) / particle.life;
      if (progress >= 1) {
        pool.push(particle);
        const last = live.pop()!;
        if (index < live.length) live[index] = last;
        continue;
      }
      const anchor = screen(particle.point);
      if (anchor.x < -105 || anchor.x > ctx.canvas.clientWidth + 105) continue;
      const age = (now - particle.born) / 1000;
      const style = vfxStyle(particle.element);
      const drift = Math.sin(age * 13 + particle.angle) * style.drift * age * .25;
      ctx.globalAlpha = Math.max(0, (1 - progress) * .94);
      drawVfxGlyph(ctx, particle.element, anchor.x + (particle.vx * age + drift) * scale,
        anchor.y + (particle.vy * age + style.gravity * age * age * .45 - 19) * scale,
        Math.max(1, particle.size * scale * (1 - .47 * progress)), particle.angle, progress > .35);
    }
    ctx.globalAlpha = 1;
  }

  return { emit, paint, clear() { pool.push(...live); live.length = 0; }, size: () => live.length };
}
