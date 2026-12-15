import { enemyFor, type CrewId } from './chapter';
import { expeditionBalance as tuning } from './expedition-balance';
import { isSupport, primaryElement, type ResolvedSkill } from './expedition-build';
import { expeditionJobs, traitCards } from './expedition-cards';
import type { Element } from './elements';
import type { Condition, ExpeditionEnemy, ExpeditionHero, ExpeditionRun, ExpeditionUnit, FieldPoint, Projectile, SceneEffect } from './expedition-state';
import type { Wave } from './waves';

const { step, depthWeight, floor, rally } = tuning;
const ticks = (seconds: number) => Math.max(1, Math.round(seconds / step));
const point = ({ x, y }: FieldPoint) => ({ x, y });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const fieldDistance = (a: FieldPoint, b: FieldPoint) => Math.hypot(a.x - b.x, (a.y - b.y) * depthWeight);

function nearest<T extends ExpeditionUnit>(units: readonly T[], origin: FieldPoint, reach = Infinity, excluded?: ReadonlySet<number>) {
  let best: T | undefined;
  let distance = reach;
  for (const unit of units) {
    if (unit.hp <= 0 || excluded?.has(unit.slot)) continue;
    const current = fieldDistance(unit, origin);
    if (current <= distance) { best = unit; distance = current; }
  }
  return best;
}

function effect(run: ExpeditionRun, kind: SceneEffect['kind'], from: FieldPoint, to: FieldPoint, radius: number, seconds: number, element?: Element, crew?: CrewId) {
  run.effects.push({ id: ++run.serial, kind, from: point(from), to: point(to), radius, until: run.tick + ticks(seconds), element, crew });
}

function harm(run: ExpeditionRun, side: 'party' | 'enemy', target: ExpeditionUnit, incoming: number, element?: Element, critical = false, periodic = false) {
  if (target.hp <= 0) return 0;
  const harm = Math.max(1, Math.round(incoming - (periodic ? 0 : target.armor)));
  const blocked = Math.min(harm, target.shield);
  const amount = Math.min(target.hp, harm - blocked);
  target.shield -= blocked;
  target.hp -= amount;
  target.hitUntil = run.tick + ticks(.42);
  if (side === 'enemy' && target.hp === 0) {
    run.defeated++;
    const enemy = target as ExpeditionEnemy;
    run.stats.kills[enemy.kind] = (run.stats.kills[enemy.kind] ?? 0) + 1;
  }
  run.events.push({ side, slot: target.slot, kind: 'damage', amount, blocked, critical, periodic, element, defeated: target.hp === 0, point: point(target) });
  return amount;
}

function protect(run: ExpeditionRun, target: ExpeditionHero, amount: number, heal: boolean) {
  const value = heal ? Math.min(target.maxHp - target.hp, Math.round(amount)) : Math.max(0, Math.round(amount) - target.shield);
  if (value <= 0) return;
  if (heal) target.hp += value;
  else target.shield += value;
  run.events.push({ side: 'party', slot: target.slot, kind: heal ? 'heal' : 'shield', amount: value, point: point(target) });
  effect(run, 'field', target, target, .079, .44, heal ? 'wind' : 'earth');
}

function setStatus(run: ExpeditionRun, unit: ExpeditionUnit, kind: Condition, power: number, seconds: number) {
  const current = unit.statuses[kind];
  unit.statuses[kind] = { until: run.tick + ticks(seconds), power, next: current?.next ?? run.tick + ticks(.47),
    stacks: kind === 'poison' ? Math.min(tuning.poisonMaxStacks, (current?.stacks ?? 0) + 1) : 1 };
}

function updateConditions(run: ExpeditionRun, unit: ExpeditionUnit, side: 'party' | 'enemy') {
  for (const kind of Object.keys(unit.statuses) as Condition[]) {
    const condition = unit.statuses[kind]!;
    if (condition.until <= run.tick) { delete unit.statuses[kind]; continue; }
    if ((kind === 'burn' || kind === 'poison') && condition.next <= run.tick) {
      condition.next = run.tick + ticks(.47);
      harm(run, side, unit, condition.power * condition.stacks, kind === 'burn' ? 'fire' : 'shadow', false, true);
    }
  }
}

function applyTraits(run: ExpeditionRun, source: ExpeditionHero, target: ExpeditionEnemy, skill: ResolvedSkill, amount: number, random: () => number) {
  for (const trait of skill.traits) {
    if (trait.id === 'gale' || random() >= trait.chance) continue;
    switch (trait.id) {
      case 'ember': if (target.hp > 0) setStatus(run, target, 'burn', trait.strength, trait.seconds); break;
      case 'tide': if (target.hp > 0) setStatus(run, target, 'slow', trait.strength, trait.seconds); break;
      case 'venom': if (target.hp > 0) setStatus(run, target, 'poison', trait.strength, trait.seconds); break;
      case 'stone': if (target.hp > 0 && target.stats.behavior !== 'boss') setStatus(run, target, 'stun', trait.strength, trait.seconds); break;
      case 'storm': {
        const next = nearest(run.enemies, target, .16, new Set([target.slot]));
        if (next) { harm(run, 'enemy', next, amount * trait.strength, 'lightning'); effect(run, 'chain', target, next, .02, .25, 'lightning'); }
        break;
      }
      case 'dawn': {
        const ally = weakestAlly(run, source, tuning.party.supportDistance);
        if (ally) { protect(run, ally, amount * trait.strength, true); protect(run, ally, amount * trait.strength, false); }
        break;
      }
      case 'dusk':
        protect(run, source, amount * trait.strength, true);
        if (target.hp > 0) setStatus(run, target, 'weak', trait.strength, trait.seconds);
        break;
    }
  }
}

function weakestAlly(run: ExpeditionRun, origin: FieldPoint, reach: number) {
  return run.party.filter((ally) => ally.hp > 0 && fieldDistance(origin, ally) <= reach)
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.shield - b.shield)[0];
}

function resolveImpact(run: ExpeditionRun, source: ExpeditionHero | undefined, target: ExpeditionEnemy, skill: ResolvedSkill, damage: number, random: () => number, area = skill.radius) {
  const tint = primaryElement(skill);
  const hit = new Set<number>();
  const strike = (enemy: ExpeditionEnemy, scale = 1) => {
    if (hit.has(enemy.slot) || !enemy.hp) return;
    hit.add(enemy.slot);
    const critical = skill.critical > 0 && random() < skill.critical;
    const amount = harm(run, 'enemy', enemy, damage * scale * (critical ? skill.criticalPower : 1), tint, critical);
    if (skill.push && enemy.stats.behavior !== 'boss') enemy.x += skill.push;
    if (source?.hp && amount) applyTraits(run, source, enemy, skill, amount, random);
  };
  const start = point(target);
  strike(target);
  if (area) {
    for (const enemy of run.enemies) if (fieldDistance(start, enemy) <= area) strike(enemy);
    effect(run, area >= .095 && ['anchor', 'cannon'].includes(skill.weapon) ? 'boss' : 'field', source ?? start, start, area, .34, tint);
  }
  for (let index = 0; index < skill.pierce; index++) {
    const behind = run.enemies.filter((enemy) => enemy.x >= start.x - .01 && Math.abs(enemy.y - start.y) < .09);
    const next = nearest(behind, start, .2 + index * .07, hit);
    if (next) strike(next, skill.piercePower);
  }
  if (skill.bounce) {
    const next = nearest(run.enemies, start, .19, hit);
    if (next) { strike(next, skill.bounce); effect(run, 'chain', start, next, .018, .24, tint); }
  }
}

function projectile(run: ExpeditionRun, source: ExpeditionHero, enemy: ExpeditionEnemy, skill: ResolvedSkill, damage: number) {
  run.projectiles.push({ ...point(source), id: ++run.serial, origin: point(source), goal: point(enemy), target: enemy.slot, owner: source.crew,
    skill, damage, speed: skill.weapon === 'cannon' ? .60 : .86, dx: 1, dy: 0, until: run.tick + ticks(1.35), element: primaryElement(skill) ?? 'earth' });
}

function castSkill(run: ExpeditionRun, source: ExpeditionHero, skill: ResolvedSkill, index: number, random: () => number) {
  if (isSupport(skill)) {
    const candidates = run.party.filter((ally) => ally.hp && fieldDistance(source, ally) <= skill.reach);
    const eligible = candidates.filter((ally) => skill.cast === 'heal' ? ally.hp < ally.maxHp : skill.cast === 'shield' ? ally.shield < Math.round(skill.power) : !ally.statuses.inspired);
    if (!eligible.length || !run.enemies.length) return false;
    if (skill.cast === 'buff') {
      for (const ally of eligible) {
        setStatus(run, ally, 'inspired', skill.power / 100, 2.3 * skill.duration);
        effect(run, 'field', source, ally, .075, .45, 'wind');
      }
    } else {
      const ally = eligible.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.shield - b.shield)[0];
      protect(run, ally, skill.power, skill.cast === 'heal');
    }
  } else {
    let target = nearest(run.enemies, source, skill.reach);
    if (!target) return false;
    const damage = skill.power * (1 + (source.statuses.inspired?.power ?? 0));
    if (skill.cast === 'summon') {
      run.zones.push({ ...point(target), id: ++run.serial, owner: source.crew, skill, radius: Math.max(.08, skill.radius),
        element: primaryElement(skill) ?? 'water', pulse: run.tick, until: run.tick + ticks(2 * skill.duration) });
    } else if (skill.cast === 'bolt') {
      const aimed = new Set<number>();
      for (let shot = 0; shot < skill.shots; shot++) {
        const enemy = nearest(run.enemies, source, skill.reach, aimed) ?? target;
        aimed.add(enemy.slot);
        projectile(run, source, enemy, skill, damage);
      }
    } else {
      for (let strike = 0; strike < skill.repeats && target; strike++) {
        effect(run, 'slash', source, target, Math.max(.043, skill.radius), .21, primaryElement(skill), source.crew);
        resolveImpact(run, source, target, skill, damage, random);
        target = nearest(run.enemies, source, skill.reach);
      }
    }
  }
  run.stats.casts[source.crew] = (run.stats.casts[source.crew] ?? 0) + 1;
  run.events.push({ side: 'party', slot: source.slot, kind: 'skill', skill, skillSlot: index,
    motion: skill.cast === 'melee' || skill.cast === 'area' ? 'attack' : 'cast', element: primaryElement(skill), point: point(source) });
  return true;
}

function steer(unit: FieldPoint, x: number, y: number, distance: number) {
  const dx = x - unit.x, dy = y - unit.y;
  const length = Math.hypot(dx, dy * depthWeight);
  if (length < .0001) return;
  const ratio = Math.min(1, distance / length);
  unit.x += dx * ratio;
  unit.y = clamp(unit.y + dy * ratio, floor.top, floor.bottom);
}

function moveParty(run: ExpeditionRun) {
  const alive = run.party.filter(({ hp }) => hp > 0);
  const limit = Math.min(...alive.map(({ x }) => x)) + rally.cohesion;
  for (const hero of alive) {
    const before = point(hero);
    const target = nearest(run.enemies, hero);
    const offensive = hero.skills.filter((skill): skill is ResolvedSkill => Boolean(skill && !isSupport(skill)));
    const job = expeditionJobs[hero.crew];
    const reach = offensive.length ? Math.min(...offensive.map(({ reach }) => reach)) :
      hero.crew === 'diva' ? job.guard : Math.min(.24, job.guard);
    if (target && fieldDistance(hero, target) > reach * .92) steer(hero, Math.min(target.x, limit), target.y, hero.pace * step);
    else if (!target) steer(hero, Math.min(limit, hero.x + 1), hero.y, hero.pace * step);
    for (const ally of alive) {
      if (ally === hero || fieldDistance(hero, ally) >= rally.separation) continue;
      const dy = hero.y - ally.y || (hero.slot < ally.slot ? -.01 : .01);
      hero.y = clamp(hero.y + Math.sign(dy) * rally.drift * step, floor.top, floor.bottom);
      if (Math.abs(dy) < .04) hero.x += (hero.slot < ally.slot ? -.5 : .5) * rally.drift * step;
    }
    hero.walking = fieldDistance(hero, before) > .002;
  }
}

function moveEnemies(run: ExpeditionRun) {
  for (const enemy of run.enemies) {
    if (!enemy.hp || enemy.statuses.stun) continue;
    const target = nearest(run.party, enemy);
    if (!target) return;
    const inRange = fieldDistance(enemy, target) <= enemy.stats.range;
    enemy.facing = target.x <= enemy.x ? 'left' : 'right';
    if (!inRange) {
      steer(enemy, target.x, target.y, enemy.pace * (1 - (enemy.statuses.slow?.power ?? 0)) * step);
      for (const other of run.enemies) {
        if (enemy === other || !other.hp || fieldDistance(enemy, other) >= tuning.enemy.separation) continue;
        enemy.y = clamp(enemy.y + (enemy.slot < other.slot ? -.001 : .001), floor.top, floor.bottom);
      }
    } else if (run.tick >= enemy.nextAttack) {
      enemy.attackCount++;
      const heavy = enemy.stats.behavior === 'boss' && enemy.attackCount % 3 === 0;
      const damage = enemy.stats.damage * tuning.enemy.damageScale * (1 - (enemy.statuses.weak?.power ?? 0));
      if (heavy) {
        effect(run, 'boss', enemy, target, .13, .48, 'earth');
        for (const hero of run.party) if (fieldDistance(target, hero) <= .13) harm(run, 'party', hero, damage);
      } else {
        harm(run, 'party', target, damage);
        effect(run, enemy.stats.behavior === 'ranged' ? 'projectile' : 'slash', enemy, target, .035, .22, 'earth');
      }
      enemy.nextAttack = run.tick + ticks(enemy.stats.attackSeconds);
    }
  }
}

function actParty(run: ExpeditionRun, random: () => number) {
  for (const hero of run.party) {
    if (!hero.hp) continue;
    let cast = false;
    hero.skills.forEach((skill, index) => {
      if (!skill || hero.ready[index] > run.tick || !castSkill(run, hero, skill, index, random)) return;
      hero.ready[index] = run.tick + ticks(skill.cooldown);
      cast = true;
    });
    if (cast || hero.nextAttack > run.tick) continue;
    const target = nearest(run.enemies, hero, Math.min(.24, expeditionJobs[hero.crew].guard));
    if (!target) continue;
    hero.nextAttack = run.tick + ticks(1.03);
    const skill = hero.skills.find((entry): entry is ResolvedSkill => Boolean(entry));
    const damage = hero.damage * (1 + (hero.statuses.inspired?.power ?? 0));
    const amount = harm(run, 'enemy', target, damage, skill ? primaryElement(skill) : undefined);
    if (skill && amount) applyTraits(run, hero, target, skill, amount, random);
    effect(run, 'slash', hero, target, .046, .2, undefined, hero.crew);
    run.events.push({ side: 'party', slot: hero.slot, kind: 'attack', point: point(hero) });
  }
}

function moveProjectile(run: ExpeditionRun, shot: Projectile, random: () => number) {
  if (shot.until <= run.tick) return false;
  let target = run.enemies.find(({ slot, hp }) => slot === shot.target && hp > 0);
  if (!target && shot.skill.tracking) target = nearest(run.enemies, shot, .28);
  if (target) shot.goal = point(target);
  const distance = fieldDistance(shot, shot.goal);
  if (distance <= shot.speed * step + .018) {
    if (target) resolveImpact(run, run.party.find(({ crew }) => crew === shot.owner), target, shot.skill, shot.damage, random);
    return false;
  }
  shot.dx = (shot.goal.x - shot.x) / distance;
  shot.dy = (shot.goal.y - shot.y) / distance;
  steer(shot, shot.goal.x, shot.goal.y, shot.speed * step);
  return true;
}

function spawnEnemy(run: ExpeditionRun, wave: Wave, random: () => number) {
  const entry = run.queue[run.spawned];
  if (!entry || run.tick < run.spawnAt || run.enemies.length >= wave.cap + tuning.enemy.capBonus) return;
  const stats = { ...enemyFor(entry.kind), ...entry.stats };
  const maxHp = Math.round(stats.hp * (wave.pressure?.health ?? 1));
  const rightEdge = Math.max(...run.party.filter(({ hp }) => hp).map(({ x }) => x), run.waveStartX);
  run.enemies.push({ slot: ++run.serial, kind: entry.kind, stats, hp: maxHp, maxHp, armor: stats.armor, shield: 0, statuses: {}, hitUntil: 0,
    x: rightEdge + tuning.enemy.entryGap + random() * tuning.enemy.entrySpread,
    y: floor.top + .018 + random() * (floor.bottom - floor.top - .035), facing: 'left',
    pace: stats.speed * (wave.pressure?.speed ?? 1), nextAttack: run.tick + ticks(.56), attackCount: 0 });
  if (!run.stats.seen.includes(entry.kind)) run.stats.seen.push(entry.kind);
  run.spawned++;
  run.spawnAt = run.tick + ticks(wave.interval);
}

export function simulateExpeditionStep(run: ExpeditionRun, wave: Wave, random: () => number) {
  run.tick++;
  run.combatTicks++;
  run.events = [];
  for (const hero of run.party) if (hero.hp) updateConditions(run, hero, 'party');
  for (const enemy of run.enemies) if (enemy.hp) updateConditions(run, enemy, 'enemy');
  spawnEnemy(run, wave, random);
  moveParty(run);
  moveEnemies(run);
  actParty(run, random);
  run.projectiles = run.projectiles.filter((shot) => moveProjectile(run, shot, random));
  run.zones = run.zones.filter(({ until }) => until > run.tick);
  for (const summon of run.zones) {
    if (summon.pulse > run.tick) continue;
    summon.pulse = run.tick + ticks(.48);
    const target = nearest(run.enemies, summon, summon.radius);
    if (target) resolveImpact(run, run.party.find(({ crew }) => crew === summon.owner), target, summon.skill, summon.skill.power, random, summon.radius * .75);
  }
  run.effects = run.effects.filter(({ until }) => until > run.tick);
  run.enemies = run.enemies.filter(({ hp }) => hp > 0);
}
