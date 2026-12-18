import { dungeonPointStyle } from './dungeon-projection';
import type { DungeonCue } from './dungeon-sound';
import { createVfxParticles, hitIntensity } from './dungeon-vfx';
import type { DungeonVfxSettings } from './dungeon-vfx-settings';
import type { DungeonFeelSettings } from './dungeon-feel';
import type { CombatEvent, ExpeditionRun, ExpeditionUnit } from './game/dungeon/expedition-state';
import type { Weapon } from './game/dungeon/expedition-cards';
import { fieldDistance } from './game/dungeon/expedition-combat';
import { isBasicSlash, isDoubleSlash, isSupport } from './game/dungeon/expedition-build';

const casts: Partial<Record<Weapon, DungeonCue>> = { blade: 'blade', gun: 'pistol', summon: 'summon', anchor: 'heavy', cannon: 'cannon' };
const maxNumbers = 12;
const maxEchoes = 8;
const maxReactions = 40;

export function createCombatFeedback(root: HTMLElement, settings: DungeonFeelSettings, vfx: DungeonVfxSettings, cue: (event: DungeonCue) => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const numbers = new Set<HTMLElement>();
  const echoes = new Set<HTMLElement>();
  const reactions = new Set<Animation>();
  const particles = createVfxParticles();
  const forecast = new Map<number, number>();
  let effectSerial = 0;
  let bossSlot = -1;
  let lastShake = 0;
  let shake: Animation | undefined;

  const arena = () => root.querySelector<HTMLElement>('#dungeon-arena');
  const overlay = () => root.querySelector<HTMLElement>('#dungeon-impacts');
  const actor = (side: CombatEvent['side'], slot: number) =>
    root.querySelector<HTMLElement>(`#dungeon-units .dungeon-unit[data-side="${side}"][data-slot="${slot}"]`);
  const picture = (node: HTMLElement | null) => node?.querySelector<HTMLCanvasElement | HTMLImageElement>('canvas:not([hidden]), img:not([hidden])');
  const duration = (milliseconds: number) => milliseconds / vfx.animationSpeed;
  const quality = () => settings.effects / 100;

  function animate(node: Element | null | undefined, frames: Keyframe[], time: number, onDone?: () => void) {
    if (!node || reactions.size >= maxReactions) { onDone?.(); return; }
    const animation = node.animate(frames, { duration: duration(time), easing: 'ease-out' });
    reactions.add(animation);
    const release = () => { reactions.delete(animation); onDone?.(); };
    void animation.finished.then(release, release);
    return animation;
  }

  function pop(event: CombatEvent, tone: string, value: string, camera: number) {
    const layer = overlay();
    if (!layer || !event.point || numbers.size >= maxNumbers || settings.effects < 10) return;
    const node = document.createElement('span');
    node.className = 'raid-damage-pop';
    node.dataset.tone = tone;
    node.setAttribute('aria-hidden', 'true');
    node.textContent = value;
    node.style.cssText = dungeonPointStyle({ x: event.point.x - camera, y: event.point.y });
    layer.append(node);
    numbers.add(node);
    animate(node, reduced.matches ? [{ opacity: .9 }, { opacity: 0 }] : [
      { opacity: 0, translate: '-50% -158%', scale: '.72' },
      { opacity: 1, translate: '-50% -233%', scale: tone === 'critical' ? '1.32' : '1.13', offset: .17 },
      { opacity: .94, translate: '-50% -264%', scale: '1', offset: .47 },
      { opacity: 0, translate: '-50% -350%', scale: '.9' },
    ], 580, () => { node.remove(); numbers.delete(node); });
  }

  function echo(sprite: HTMLCanvasElement | HTMLImageElement | null | undefined, direction: number) {
    const layer = overlay();
    if (!sprite || !layer || echoes.size >= maxEchoes || reduced.matches || settings.effects < 25) return;
    const frame = sprite.getBoundingClientRect();
    const bounds = layer.getBoundingClientRect();
    if (frame.right < bounds.left || frame.left > bounds.right || !frame.width) return;
    const ghost = document.createElement('canvas');
    ghost.width = sprite instanceof HTMLCanvasElement ? sprite.width : sprite.naturalWidth;
    ghost.height = sprite instanceof HTMLCanvasElement ? sprite.height : sprite.naturalHeight;
    if (!ghost.width || !ghost.height) return;
    const ctx = ghost.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    if (!sprite.classList.contains('exp-guard-sprite') && sprite.closest('[data-facing="left"]')) { ctx.translate(ghost.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(sprite, 0, 0);
    ghost.className = 'dungeon-vfx-echo';
    ghost.style.cssText = `left:${frame.left - bounds.left}px;top:${frame.top - bounds.top}px;width:${frame.width}px;height:${frame.height}px`;
    layer.append(ghost);
    echoes.add(ghost);
    animate(ghost, [
      { opacity: .36, filter: 'brightness(1.9)', translate: '0 0' },
      { opacity: 0, translate: `${direction * 16}px 4px`, filter: 'brightness(1)' },
    ], 165, () => { ghost.remove(); echoes.delete(ghost); });
  }

  function readWindup(run: ExpeditionRun) {
    if (reduced.matches || settings.effects < 20 || run.phase !== 'fighting') return;
    for (const hero of run.party) {
      if (!hero.hp) continue;
      const beat = hero.skills.findIndex((skill, index) => {
        if (!skill || hero.ready[index] <= run.tick || hero.ready[index] - run.tick > 2) return false;
        if (isSupport(skill)) return run.enemies.length > 0 && run.party.some((ally) => ally.hp && fieldDistance(hero, ally) <= skill.reach &&
          (skill.cast === 'heal' ? ally.hp < ally.maxHp : skill.cast === 'shield' ? ally.shield < skill.power : !ally.statuses.inspired));
        return run.enemies.some((enemy) => enemy.hp && fieldDistance(hero, enemy) <= skill.reach);
      });
      if (beat < 0 || forecast.get(hero.slot) === hero.ready[beat]) continue;
      forecast.set(hero.slot, hero.ready[beat]);
      const node = actor('party', hero.slot);
      if (node) node.dataset.vfxPhase = 'windup';
      animate(picture(node), [
        { translate: '0 0', scale: '1' },
        { translate: `${hero.facing === 'right' ? -4 : 4}px 1px`, scale: '1 .92' },
      ], 93);
    }
  }

  function hit(event: CombatEvent, target: ExpeditionUnit | undefined, camera: number, now: number) {
    if (event.amount) pop(event, event.critical ? 'critical' : event.periodic ? 'periodic' : event.side === 'party' ? 'party' : 'damage', `−${event.amount}`, camera);
    if (event.blocked) pop(event, 'shield', `−${event.blocked}`, camera);
    if (!settings.effects || !event.point || !event.amount && !event.blocked) return 0;
    const intensity = hitIntensity((event.amount ?? 0) + (event.blocked ?? 0), target?.maxHp ?? 48, !!event.critical, !!event.heavy);
    if (!event.periodic || event.defeated) particles.emit(event.point, event.poison ? 'poison' : event.element ?? (event.blocked ? 'water' : 'earth'), intensity, now, vfx,
      quality() * (reduced.matches ? .3 : 1), event.defeated);
    if (event.periodic && !event.defeated) return 0;

    const node = actor(event.side, event.slot);
    const sprite = picture(node);
    const direction = event.from && event.from.x !== event.point.x ? Math.sign(event.point.x - event.from.x) : event.side === 'party' ? -1 : 1;
    // The field owns enemy deaths. A screen-space echo or hit tween would move the corpse.
    if (event.side === 'enemy' && (event.defeated || node?.dataset.dead === 'true')) return intensity;
    if (event.defeated && !sprite?.classList.contains('exp-guard-sprite')) echo(sprite, direction);
    if (node) {
      node.dataset.vfxPhase = 'impact';
      if (!reduced.matches) node.dataset.hitStopUntil = String(now + duration(vfx.hitStopMs * intensity));
    }
    const hitStop = reduced.matches ? 0 : vfx.hitStopMs * intensity;
    const push = reduced.matches ? 0 : direction * vfx.knockbackPx * quality() * intensity;
    const hold = hitStop / (hitStop + 135);
    animate(sprite, [
      { filter: 'brightness(2.5) saturate(.65)', translate: '0 0' },
      { filter: 'brightness(1.9)', translate: '0 0', offset: hold },
      { filter: 'brightness(1.25)', translate: `${push}px -1px`, offset: hold + .26 },
      { filter: 'none', translate: '0 0' },
    ], hitStop + 135, () => { if (node?.dataset.vfxPhase === 'impact') node.dataset.vfxPhase = 'recover'; });
    return intensity;
  }

  function play(run: ExpeditionRun, events: readonly CombatEvent[], camera: number) {
    const now = performance.now();
    const sounds = new Set<DungeonCue>();
    const impact = run.effects.some(({ id, kind, radius, weapon }) => id > effectSerial && (kind === 'boss' || kind === 'blast' && radius >= .095 && weapon !== 'gun'));
    for (const effect of run.effects) effectSerial = Math.max(effectSerial, effect.id);
    const boss = run.enemies.find(({ kind }) => kind === 'jailer');
    if (boss && bossSlot !== boss.slot) { bossSlot = boss.slot; sounds.add('wave'); }
    if (impact) sounds.add('blast');
    readWindup(run);

    const damage = new Map<string, CombatEvent>();
    for (const event of events) {
      if (event.kind === 'damage') {
        const key = `${event.side}:${event.slot}:${Boolean(event.periodic)}`;
        const prior = damage.get(key);
        damage.set(key, { ...event, amount: (prior?.amount ?? 0) + (event.amount ?? 0), blocked: (prior?.blocked ?? 0) + (event.blocked ?? 0),
          critical: prior?.critical || event.critical, heavy: prior?.heavy || event.heavy, defeated: prior?.defeated || event.defeated });
      } else if (event.kind === 'shield' || event.kind === 'heal') {
        pop(event, event.kind, `+${event.amount ?? 0}`, camera);
        sounds.add(event.kind === 'shield' ? 'shield' : 'heal');
      } else if (event.side === 'party' && (event.kind === 'attack' || event.kind === 'skill')) {
        const fighter = run.party.find(({ slot }) => slot === event.slot);
        if (!fighter) continue;
        if (isBasicSlash(fighter.crew, event.skill) || isDoubleSlash(fighter.crew, event.skill)) {
          sounds.add('saberWind');
        } else {
          sounds.add(event.skill && casts[event.skill.weapon] || event.element || (event.skill?.cast === 'shield' ? 'shield' : fighter.crew === 'diva' ? 'buff' : 'blade'));
        }
        const node = actor('party', event.slot);
        const sprite = picture(node);
        if (node && settings.effects > 0 && !reduced.matches) {
          node.dataset.vfxPhase = 'release';
          const direction = fighter.facing === 'right' ? 1 : -1;
          const powder = event.skill?.weapon === 'gun' || event.skill?.weapon === 'cannon';
          const displacement = direction * (powder ? -7 : 7) * vfx.effectScale;
          if (event.motion === 'attack' || powder) echo(sprite, -direction);
          animate(sprite, [
            { translate: `${-direction * 2}px 1px`, scale: '1 .95' },
            { translate: `${displacement}px -1px`, scale: '1.05 1', offset: .24 },
            { translate: '0 0', scale: '1' },
          ], powder ? 195 : 163, () => { if (node.dataset.vfxPhase === 'release') node.dataset.vfxPhase = 'recover'; });
        }
        if (event.skill) animate(root.querySelector(`#raid-vital-${fighter.crew} [data-skill-slot="${event.skillSlot}"]`),
          [{ filter: 'brightness(1.75) drop-shadow(0 0 4px #ffe3a2)' }, { filter: 'none' }], 260);
      }
    }

    let force = impact ? .82 : 0;
    for (const event of damage.values()) {
      const target = (event.side === 'party' ? run.party : run.enemies).find(({ slot }) => slot === event.slot);
      force = Math.max(force, hit(event, target, camera, now));
      if (event.blocked) sounds.add('absorb');
      if (event.defeated) sounds.add('fall');
      if (!impact && event.amount) sounds.add('hit');
    }
    const cinematic = root.dataset.theme === 'prison';
    const strong = impact || events.some(e => e.heavy && !e.periodic);
    if ((!cinematic || strong) && force >= .64 && settings.shake && !reduced.matches && vfx.shakePx > 0 && now - lastShake >= (cinematic ? 450 : 120)) {
      lastShake = now;
      const size = vfx.shakePx * quality() * force * (cinematic ? .6 : 1);
      shake?.cancel();
      shake = animate(arena(), [
        { translate: `${-size}px ${size * .42}px` }, { translate: `${size}px ${-size * .32}px` },
        { translate: `${-size * .28}px 0` }, { translate: '0 0' },
      ], 157);
    }
    for (const sound of [...sounds].slice(0, 4)) cue(sound);
  }

  function reset() {
    effectSerial = 0;
    bossSlot = -1;
    forecast.clear();
    particles.clear();
    for (const animation of reactions) animation.cancel();
    for (const node of [...numbers, ...echoes]) node.remove();
    numbers.clear();
    echoes.clear();
  }

  return { play, reset, particles };
}
