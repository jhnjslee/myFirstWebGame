import { dungeonFeel, type DungeonFeelSettings } from './dungeon-feel';
import { dungeonPointStyle } from './dungeon-projection';
import type { DungeonCue } from './dungeon-sound';
import type { CombatEvent, ExpeditionRun } from './game/dungeon/expedition-state';
import type { Weapon } from './game/dungeon/expedition-cards';

const casts: Partial<Record<Weapon, DungeonCue>> = { blade: 'blade', gun: 'pistol', summon: 'summon', anchor: 'heavy', cannon: 'cannon' };

export function createCombatFeedback(root: HTMLElement, settings: DungeonFeelSettings, cue: (event: DungeonCue) => void) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const numbers = new Set<HTMLElement>();
  let effectSerial = 0;
  let bossSlot = -1;
  let lastShake = 0;

  function pop(run: ExpeditionRun, event: CombatEvent, tone: string, value: string, camera: number) {
    if (numbers.size >= dungeonFeel.maxPops || settings.effects < 10) return;
    const point = event.point ?? run.party.find(({ slot }) => event.side === 'party' && slot === event.slot);
    if (!point) return;
    const node = document.createElement('span');
    node.className = 'raid-damage-pop';
    node.dataset.tone = tone;
    node.setAttribute('aria-hidden', 'true');
    node.textContent = value;
    node.style.cssText = dungeonPointStyle({ x: point.x - camera, y: point.y });
    root.querySelector('#dungeon-impacts')?.append(node);
    numbers.add(node);
    const animation = node.animate(reduced.matches ? [{ opacity: .9 }, { opacity: 0 }] : [
      { opacity: 0, translate: '-50% -140%', scale: '.84' },
      { opacity: 1, translate: '-50% -205%', scale: '1.08', offset: .22 },
      { opacity: 0, translate: '-50% -310%', scale: '1' },
    ], { duration: dungeonFeel.damageMs, easing: 'ease-out' });
    const release = () => { node.remove(); numbers.delete(node); };
    void animation.finished.then(release, release);
  }

  function play(run: ExpeditionRun, events: readonly CombatEvent[], camera: number) {
    const sounds = new Set<DungeonCue>();
    const impact = run.effects.some(({ id, kind, radius, weapon }) => id > effectSerial && (kind === 'boss' || kind === 'blast' && radius >= .095 && weapon !== 'gun'));
    for (const effect of run.effects) effectSerial = Math.max(effectSerial, effect.id);
    const boss = run.enemies.find(({ kind }) => kind === 'jailer');
    if (boss && bossSlot !== boss.slot) { bossSlot = boss.slot; sounds.add('wave'); }
    if (impact) {
      sounds.add('blast');
      const now = performance.now();
      if (settings.shake && !reduced.matches && settings.effects > 0 && now > lastShake + 140) {
        lastShake = now;
        const amount = dungeonFeel.shakePixels * settings.effects / 100;
        root.querySelector('.raid-stage')?.animate([{ translate: `${-amount}px 1px` }, { translate: `${amount}px -1px` }, { translate: '0 0' }],
          { duration: dungeonFeel.shakeMs, easing: 'ease-out' });
      }
    }

    const damage = new Map<string, CombatEvent>();
    for (const event of events) {
      if (event.kind === 'damage') {
        const key = `${event.side}:${event.slot}:${Boolean(event.periodic)}`;
        const prior = damage.get(key);
        damage.set(key, { ...event, amount: (prior?.amount ?? 0) + (event.amount ?? 0), blocked: (prior?.blocked ?? 0) + (event.blocked ?? 0) });
      } else if (event.kind === 'shield' || event.kind === 'heal') {
        pop(run, event, event.kind, `+${event.amount ?? 0}`, camera);
        sounds.add(event.kind === 'shield' ? 'shield' : 'buff');
      } else if (event.side === 'party' && (event.kind === 'attack' || event.kind === 'skill')) {
        const fighter = run.party.find(({ slot }) => slot === event.slot);
        if (!fighter) continue;
        sounds.add(event.skill && casts[event.skill.weapon] || event.element || (event.skill?.cast === 'shield' ? 'shield' : fighter.crew === 'diva' ? 'buff' : 'blade'));
        const sprite = root.querySelector(`.dungeon-unit[data-crew="${fighter.crew}"] canvas`);
        if (settings.effects > 0 && !reduced.matches) sprite?.animate([{ scale: '1 .96' }, { scale: '1.06 1.02', offset: .38 }, { scale: '1' }],
          { duration: fighter.crew === 'giant' ? 200 : 132, easing: 'ease-out' });
        if (event.skill) root.querySelector(`#raid-vital-${fighter.crew} [data-skill-slot="${event.skillSlot}"]`)?.animate(
          [{ filter: 'brightness(1.75) drop-shadow(0 0 4px #ffe3a2)' }, { filter: 'none' }], { duration: 260 });
      }
    }

    for (const event of damage.values()) {
      if (event.amount) pop(run, event, event.critical ? 'critical' : event.periodic ? 'periodic' : event.side === 'party' ? 'party' : 'damage', `−${event.amount}`, camera);
      if (event.blocked) { pop(run, event, 'shield', `−${event.blocked}`, camera); sounds.add('absorb'); }
      if (event.defeated) sounds.add('fall');
      if (!impact && event.amount) sounds.add('hit');
      if (settings.effects <= 0) continue;
      const sprite = root.querySelector(event.side === 'enemy' ? `.dungeon-wave-enemy[data-slot="${event.slot}"] img` : `#dungeon-units .dungeon-unit[data-slot="${event.slot}"] canvas`);
      if (!sprite) continue;
      sprite.animate([{ filter: 'brightness(1.6)' }, { filter: 'none' }], { duration: dungeonFeel.flashMs });
      if (!reduced.matches && event.amount) {
        const offset = impact ? dungeonFeel.stopMs / dungeonFeel.recoilMs : .09;
        const shift = (event.side === 'enemy' ? 1 : -1) * 3 * settings.effects / 100;
        sprite.animate([{ translate: 'none' }, { translate: `${shift}px`, scale: '1 .95', offset: .16 },
          { translate: `${shift}px`, scale: '1 .95', offset: Math.max(.19, offset) }, { translate: 'none', scale: '1' }], { duration: dungeonFeel.recoilMs });
      }
    }
    for (const sound of [...sounds].slice(0, 4)) cue(sound);
  }

  function reset() {
    effectSerial = 0;
    bossSlot = -1;
    for (const node of numbers) node.remove();
    numbers.clear();
  }

  return { play, reset };
}
