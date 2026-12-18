import { spriteSheetFrame } from './dungeon-vfx';
import type { SceneHero } from './dungeon-arena';
import { heroAnimation, heroBodyPixels, heroFrame, paintHero, warmHeroArt, type HeroMotion } from './dungeon-hero-art';
import type { CrewId } from './game/dungeon/chapter';
import type { CombatEvent, ExpeditionRun, ExpeditionHero } from './game/dungeon/expedition-state';
import { chapterClip, drawChapterSprite, frameAt, warmChapterActor } from './dungeon-chapter-sprites';

import { isDoubleSlash } from './game/dungeon/expedition-build';

const doubleSlashFrames = [1, 2, 3, 5, 6, 8, 8, 8, 6, 5, 3, 2, 10, 12];

interface Clip { motion: HeroMotion; duration: number }
interface Actor {
  crew: CrewId;
  node: HTMLElement;
  canvas: HTMLCanvasElement;
  clips: Clip[];
  elapsed: number;
  stride: number;
  lastX?: number;
  lastY?: number;
  painted: string;
  running?: boolean;
  strike?: string;
}

const swordMotion: Record<HeroMotion, string> = {
  idle: 'idle', attack: 'slash1', cast: 'dash', defend: 'combat', hit: 'hurt', down: 'down', victory: 'combat',
};

export function swordStrike(base?: NonNullable<CombatEvent['skill']>['base']) {
  switch (base) {
    case 'lunge': return 'dash';
    case 'cleave': return 'slash3';
    case 'rise':
    case 'sweep': return 'slash2';
    case 'shot':
    case 'aim':
    case 'closeShot': return 'combat';
    default: return 'slash1';
  }
}

export function heroMotions(fighter: ExpeditionHero, phase: ExpeditionRun['phase'], combatRoom: boolean, events: readonly CombatEvent[]): HeroMotion[] {
  if (!fighter.hp) return ['down'];
  const victorious = combatRoom && (phase === 'between-waves' || phase === 'won-room' || phase === 'cleared');
  if (phase !== 'fighting' && !victorious) return ['idle'];
  const own = events.filter((event) => event.side === 'party' && event.slot === fighter.slot);
  const moves: HeroMotion[] = [];
  const skill = own.find(({ kind }) => kind === 'skill');
  if (skill) moves.push(skill.motion ?? 'cast');
  else if (own.some(({ kind }) => kind === 'attack')) moves.push('attack');
  if (own.some(({ kind, amount }) => kind === 'shield' || kind === 'damage' && amount === 0)) moves.push('defend');
  if (own.some(({ kind, amount }) => kind === 'damage' && amount && amount > 0)) moves.push('hit');
  if (victorious) moves.push('victory');
  return moves.length ? moves : ['idle'];
}

function timeline(crew: CrewId, motions: HeroMotion[], budget: number): Clip[] {
  const clips = motions.map((motion) => {
    const animation = heroAnimation(crew, motion);
    const duration = animation.substitutesIdle ? 225 : animation.frames / animation.fps * 1000;
    return { motion, duration };
  });
  if (motions[0] === 'down' || motions.includes('victory') || motions[0] === 'idle') return clips;
  const total = clips.reduce((sum, clip) => sum + clip.duration, 0);
  const scale = Math.min(1, budget * .94 / total);
  return clips.map((clip) => ({ ...clip, duration: clip.duration * scale }));
}

export function createHeroAnimator() {
  const actors = new Map<CrewId, Actor>();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const bodyPixels = heroBodyPixels;
  const frameStyle = `--frame-width:${heroFrame.width / bodyPixels};--frame-height:${heroFrame.height / bodyPixels};--foot-offset:${(heroFrame.height - heroFrame.y) / bodyPixels}`;
  let request = 0;
  let last = 0;
  let arena: HTMLElement | undefined;
  let current: ExpeditionRun | undefined;
  let snapshot = '';
  let paused = false;
  let showEffects = true;

  function stopFrames() {
    cancelAnimationFrame(request);
    request = 0;
    last = 0;
  }

  function renderActor(actor: Actor) {
    let time = actor.elapsed;
    let clip = actor.clips.find((entry) => {
      if (time < entry.duration) return true;
      time -= entry.duration;
      return false;
    });
    if (!clip) {
      const final = actor.clips.at(-1)!;
      if (final.motion === 'down' || final.motion === 'victory') {
        clip = final;
        time = final.duration;
      } else {
        const idle = heroAnimation(actor.crew, 'idle');
        const duration = idle.frames / idle.fps * 1000;
        clip = { motion: 'idle', duration };
        time %= duration;
      }
    }
    const { motion, duration } = clip;
    const animation = heroAnimation(actor.crew, motion);
    const fallbackHit = motion === 'hit' && animation.substitutesIdle;
    const frame = reducedMotion.matches && (motion === 'idle' || fallbackHit) ? 0
      : spriteSheetFrame(time, duration, animation.frames);
    const flash = fallbackHit && showEffects && time / duration < .52;
    if (actor.crew === 'captain') {
      const walking = actor.node.dataset.walking === 'true';
      const locomotion = walking && (motion === 'idle' || motion === 'victory');
      const key = locomotion ? actor.running ? 'run' : 'walk'
        : actor.strike && (motion === 'attack' || motion === 'cast') ? actor.strike : swordMotion[motion];
      const doubleSlash = key === 'doubleSlash';
      const sheet = chapterClip('swordsman', doubleSlash ? 'slash3' : key);
      if (sheet) {
        const cell = doubleSlash
          ? sheet.cells[doubleSlashFrames[Math.min(doubleSlashFrames.length - 1, Math.floor(time / duration * doubleSlashFrames.length))]]
          : frameAt(sheet, reducedMotion.matches && sheet.motion.loop ? 0
          : locomotion ? actor.stride
          : actor.strike && (motion === 'attack' || motion === 'cast') && sheet.motion.impactFrame !== undefined
            ? (sheet.motion.impactFrame + time / duration * (sheet.cells.length - sheet.motion.impactFrame)) / sheet.motion.fps
            : time / duration * sheet.cells.length / sheet.motion.fps);
        const rendered = key + ':' + cell.cell;
        if (actor.painted !== rendered) {
          const ctx = actor.canvas.getContext('2d')!;
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.clearRect(0, 0, heroFrame.width, heroFrame.height);
          drawChapterSprite(ctx, sheet, cell, heroFrame.x, heroFrame.y, .65);
          actor.node.dataset.motion = key;
          actor.node.dataset.frame = String(cell.cell);
          actor.node.dataset.spriteSource = 'swordsman';
          actor.painted = rendered;
        }
        return;
      }
    }
    const key = `${motion}:${frame}:${flash}`;
    if (actor.painted === key) return;
    actor.node.dataset.motion = motion;
    actor.node.dataset.frame = String(frame);
    actor.node.dataset.spriteSource = animation.substitutesIdle ? 'idle' : motion;
    if (paintHero(actor.canvas, actor.crew, motion, frame, flash)) actor.painted = key;
  }

  function frame(time: number) {
    const elapsed = paused ? 0 : last ? Math.min(64, time - last) : 0;
    last = time;
    for (const actor of actors.values()) {
      if (time >= Number(actor.node.dataset.hitStopUntil ?? 0)) actor.elapsed += elapsed;
      renderActor(actor);
    }
    request = actors.size && !paused ? requestAnimationFrame(frame) : 0;
  }

  return {
    update(container: HTMLElement, run: ExpeditionRun, heroes: SceneHero[], budget: number, freeze: boolean, effects: boolean, events = run.events) {
      if (arena !== container || current !== run) {
        this.clear();
        arena = container;
        current = run;
      }
      for (const [crew, actor] of actors) {
        if (heroes.some((hero) => hero.crew === crew)) continue;
        actor.node.remove();
        actors.delete(crew);
      }
      for (const { crew, slot, position, walking, facing } of heroes) {
        let actor = actors.get(crew);
        if (!actor) {
          warmHeroArt(crew);
          if (crew === 'captain') void warmChapterActor('swordsman');
          container.insertAdjacentHTML('beforeend', `<div class="dungeon-unit" data-side="party" data-crew="${crew}"><canvas class="dungeon-hero-canvas" style="${frameStyle}"
            width="${heroFrame.width * 2}" height="${heroFrame.height * 2}"></canvas></div>`);
          const node = container.lastElementChild as HTMLElement;
          actor = { crew, node, canvas: node.querySelector('canvas')!, clips: timeline(crew, ['idle'], budget), elapsed: 0, stride: 0, painted: '' };
          actors.set(crew, actor);
          snapshot = '';
        }
        const hero = run.party.find(unit => unit.crew === crew)!;
        if (crew === 'captain') {
          const prison = container.closest('[data-theme="prison"]');
          const pace = Math.hypot(hero.velocity.x, hero.velocity.y);
          actor.running = !!prison && walking && pace > (actor.running ? .111 : .12);
          const release = events.find(e => e.side === 'party' && e.slot === slot && (e.kind === 'attack' || e.kind === 'skill'));
          if (release) {
            actor.strike = isDoubleSlash(crew, release.skill) ? 'doubleSlash'
              : prison ? swordStrike(release.skill?.base) : undefined;
          } else if (run.phase !== 'fighting') actor.strike = undefined;
        }
        if (walking && !freeze) {
          const distance = Math.hypot(hero.x - (actor.lastX ?? hero.x), hero.y - (actor.lastY ?? hero.y));
          actor.stride += Math.min(distance, .04) / .1;
          if (run.phase !== 'fighting') actor.stride = actor.elapsed / 1000;
        }
        actor.lastX = hero.x;
        actor.lastY = hero.y;
        actor.node.style.cssText = position;
        actor.node.dataset.slot = String(slot);
        actor.node.dataset.walking = String(walking);
        actor.node.dataset.facing = facing;
      }
      const state = `${run.phase}:${run.tick}`;
      if (state !== snapshot) {
        snapshot = state;
        for (const fighter of run.party) {
          const actor = actors.get(fighter.crew)!;
          const actions = heroMotions(fighter, run.phase, run.combatTicks > 0, events);
          const samePose = ['idle', 'down', 'victory'].includes(actions[0])
            && actions.length === 1 && actor.clips.length === 1 && actor.clips[0].motion === actions[0];
          const idleStep = run.phase === 'fighting' && actions[0] === 'idle' && actor.clips.length > 0;
          if (!samePose && !idleStep) {
            actor.elapsed = 0;
            actor.clips = timeline(fighter.crew, actions, budget);
            if (actor.strike === 'doubleSlash' && actions[0] === 'attack') actor.clips[0].duration = 500;
          }
          actor.node.dataset.defeated = String(!fighter.hp);
        }
      }
      paused = freeze;
      showEffects = effects;
      if (paused) stopFrames();
      for (const actor of actors.values()) renderActor(actor);
      if (!paused && !request && actors.size) request = requestAnimationFrame(frame);
    },
    land(crew: CrewId, from: { x: number; y: number }, to: { x: number; y: number }, landed: () => void) {
      const actor = actors.get(crew);
      if (!actor || reducedMotion.matches) { landed(); return; }
      const dx = from.x - to.x, dy = from.y - to.y;
      const animation = actor.canvas.animate([
        { translate: `${dx}px ${dy - Math.max(120, innerHeight * .52)}px`, opacity: 0 },
        { translate: `${dx * .25}px ${dy * .25 - 15}px`, opacity: 1, offset: .64 },
        { translate: '0 0', offset: .86 },
        { translate: '0 0', scale: '1' },
      ], { duration: 410, easing: 'cubic-bezier(.44,.09,.72,1)' });
      void animation.finished.then(() => { if (actor.node.isConnected) landed(); }, () => {});
    },
    clear() {
      stopFrames();
      for (const actor of actors.values()) actor.node.remove();
      actors.clear();
      arena = undefined;
      current = undefined;
      snapshot = '';
    },
  };
}
