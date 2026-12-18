import { enemyFor, type CrewId } from './chapter';
import { expeditionBalance as tuning } from './expedition-balance';
import { isBasicSlash, isDoubleSlash, isSupport, primaryElement, type ResolvedSkill } from './expedition-build';
import { expeditionJobs, traitCards } from './expedition-cards';
import type { Element } from './elements';
import type { CombatEvent, Condition, ExpeditionEnemy, ExpeditionHero, ExpeditionRun, ExpeditionUnit, FieldPoint, Projectile, SceneEffect } from './expedition-state';
import type { Wave } from './waves';

const { step, depthWeight, floor, rally, movement } = tuning;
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

function effect(run: ExpeditionRun, kind: SceneEffect['kind'], from: FieldPoint, to: FieldPoint, radius: number, seconds: number, element?: Element, weapon?: SceneEffect['weapon'], poison = false, delay = 0) {
  const started = run.tick + delay;
  run.effects.push({ id: ++run.visualSerial, kind, from: point(from), to: point(to), radius, started, until: started + ticks(seconds), element, weapon, poison });
}

function harm(run: ExpeditionRun, side: 'party' | 'enemy', target: ExpeditionUnit, incoming: number, element?: Element, critical = false, periodic = false, feedback?: Pick<CombatEvent, 'from' | 'heavy' | 'poison'>) {
  if (target.hp <= 0) return 0;
  const boss = side === 'enemy' && (target as ExpeditionEnemy).kind === 'jailer' ? target as ExpeditionEnemy : undefined;
  if (boss && (boss.phaseGuardUntil ?? 0) > run.tick) return 0;
  const harm = Math.max(1, Math.round(incoming - (periodic ? 0 : target.armor)));
  const blocked = Math.min(harm, target.shield);
  const threshold = boss && harborCaptainPhase(boss) === 1 ? Math.floor(boss.maxHp * .5) : 0;
  const amount = Math.min(target.hp - threshold, harm - blocked);
  target.shield -= blocked;
  if (blocked && side === 'party') effect(run, 'guard', target, target, .046, .23, 'water');
  target.hp -= amount;
  if (boss && threshold && boss.hp === threshold) {
    boss.phaseGuardUntil = run.tick + ticks(.7);
    boss.nextAttack = Math.max(boss.nextAttack, boss.phaseGuardUntil);
    effect(run, 'boss', boss, boss, .16, .7, 'earth');
  }
  target.hitUntil = run.tick + ticks(.42);
  if (side === 'enemy' && target.hp === 0) {
    run.defeated++;
    const enemy = target as ExpeditionEnemy;
    run.stats.kills[enemy.kind] = (run.stats.kills[enemy.kind] ?? 0) + 1;
  }
  run.events.push({ side, slot: target.slot, kind: 'damage', amount, blocked, critical, periodic, element, ...feedback, defeated: target.hp === 0, point: point(target) });
  return amount;
}

function protect(run: ExpeditionRun, target: ExpeditionHero, amount: number, heal: boolean) {
  const value = heal ? Math.min(target.maxHp - target.hp, Math.round(amount)) : Math.max(0, Math.round(amount) - target.shield);
  if (value <= 0) return;
  if (heal) target.hp += value;
  else target.shield += value;
  run.events.push({ side: 'party', slot: target.slot, kind: heal ? 'heal' : 'shield', amount: value, point: point(target) });
  effect(run, heal ? 'restore' : 'guard', target, target, .065, .44, heal ? 'wind' : 'water');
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
      harm(run, side, unit, condition.power * condition.stacks, kind === 'burn' ? 'fire' : 'shadow', false, true, { poison: kind === 'poison' });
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

const poisonVfx = (skill: ResolvedSkill) => skill.base === 'toxin' || skill.traits[0]?.id === 'venom';

function resolveImpact(run: ExpeditionRun, source: ExpeditionHero | undefined, target: ExpeditionEnemy, skill: ResolvedSkill, damage: number, random: () => number, area = skill.radius) {
  const tint = primaryElement(skill);
  const poison = poisonVfx(skill);
  const hit = new Set<number>();
  const strike = (enemy: ExpeditionEnemy, scale = 1) => {
    if (hit.has(enemy.slot) || !enemy.hp) return;
    hit.add(enemy.slot);
    const critical = skill.critical > 0 && random() < skill.critical;
    const amount = harm(run, 'enemy', enemy, damage * scale * (critical ? skill.criticalPower : 1), tint, critical, false, { from: source && point(source), heavy: area >= .095, poison });
    if (skill.push && enemy.stats.behavior !== 'boss') enemy.x += skill.push;
    if (source?.hp && amount) applyTraits(run, source, enemy, skill, amount, random);
  };
  const start = point(target);
  strike(target);
  if (area) {
    for (const enemy of run.enemies) if (fieldDistance(start, enemy) <= area) strike(enemy);
    const heavy = skill.weapon === 'anchor' || skill.weapon === 'cannon' || skill.weapon === 'gun';
    effect(run, heavy ? 'blast' : 'burst', source ?? start, start, area, .39, tint, skill.weapon, poison);
  } else if (skill.cast === 'bolt' || skill.cast === 'summon') {
    effect(run, skill.weapon === 'gun' ? 'impact' : 'burst', source ?? start, start, .034, .25, tint, skill.weapon, poison);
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
        effect(run, 'rally', source, ally, .075, .45, 'lightning');
      }
    } else {
      const ally = eligible.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.shield - b.shield)[0];
      protect(run, ally, skill.power, skill.cast === 'heal');
    }
  } else {
    const preferred = run.enemies.find((enemy) => enemy.hp > 0 && enemy.slot === source.targetSlot && fieldDistance(source, enemy) <= skill.reach);
    let target = preferred ?? nearest(run.enemies, source, skill.reach);
    if (!target) return false;
    const damage = skill.power * (1 + (source.statuses.inspired?.power ?? 0));
    if (skill.cast === 'summon') {
      run.zones.push({ ...point(target), id: ++run.serial, owner: source.crew, skill, radius: Math.max(.08, skill.radius),
        element: primaryElement(skill) ?? 'water', pulse: run.tick, until: run.tick + ticks(2 * skill.duration) });
    } else if (skill.cast === 'bolt') {
      if (skill.weapon === 'gun' || skill.weapon === 'cannon') effect(run, 'muzzle', source, target, .034, .18, primaryElement(skill), skill.weapon);
      const aimed = new Set<number>();
      for (let shot = 0; shot < skill.shots; shot++) {
        const enemy = shot === 0 ? target : nearest(run.enemies, source, skill.reach, aimed) ?? target;
        aimed.add(enemy.slot);
        projectile(run, source, enemy, skill, damage);
      }
    } else {
      for (let strike = 0; strike < skill.repeats && target; strike++) {
        if (isBasicSlash(source.crew, skill)) {
          effect(run, 'basicSlash', source, target, .043, .5, undefined, 'blade');
        } else if (isDoubleSlash(source.crew, skill)) {
          effect(run, strike === 0 ? 'basicSlash' : 'risingSlash', source, target, .043, .35, undefined, 'blade', false, strike * 3);
        } else {
          effect(run, 'slash', source, target, Math.max(.043, skill.radius), .28, primaryElement(skill), skill.weapon, poisonVfx(skill));
        }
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

function chooseTarget<T extends ExpeditionUnit>(unit: ExpeditionUnit, opponents: readonly T[], claims?: ReadonlyMap<number, number>) {
  let target: T | undefined;
  let lowest = Infinity;
  for (const opponent of opponents) {
    if (!opponent.hp) continue;
    const score = fieldDistance(unit, opponent) + Math.min(3, claims?.get(opponent.slot) ?? 0) * .045
      - (unit.targetSlot === opponent.slot ? movement.targetHold : 0);
    if (score < lowest) { lowest = score; target = opponent; }
  }
  unit.targetSlot = target?.slot;
  return target;
}

const inertia = 1 - Math.exp(-step / movement.accelerationSeconds);

function travel(unit: ExpeditionUnit, destination: FieldPoint, companions: readonly ExpeditionUnit[], separation: number, pace: number) {
  let dx = (destination.x - unit.x) / movement.steeringSeconds;
  let dy = (destination.y - unit.y) / movement.steeringSeconds;
  const scale = Math.min(1, pace / (Math.hypot(dx, dy * depthWeight) || 1));
  dx *= scale;
  dy = dy * scale * movement.depthPace;
  for (const other of companions) {
    if (other === unit || !other.hp) continue;
    // Outside the separation rectangle the Euclidean force is always zero.
    if (Math.abs(unit.x - other.x) >= separation ||
        Math.abs(unit.y - other.y) * depthWeight >= separation) continue;
    const distance = fieldDistance(unit, other);
    if (distance >= separation) continue;
    const spread = (separation - distance) * movement.separationRate;
    const direction = unit.y - other.y || (unit.slot < other.slot ? -.01 : .01);
    dy += Math.sign(direction) * spread;
    dx += Math.sign(unit.x - other.x) * spread * .42;
  }
  unit.velocity.x += (dx - unit.velocity.x) * inertia;
  unit.velocity.y += (dy - unit.velocity.y) * inertia;
  unit.x += unit.velocity.x * step;
  unit.y = clamp(unit.y + unit.velocity.y * step, floor.top, floor.bottom);
}

function approach(unit: FieldPoint, target: FieldPoint, reach: number, depthOffset: number): FieldPoint {
  const space = clamp(depthOffset, -reach * .22, reach * .22);
  const aimY = clamp(target.y + space, floor.top, floor.bottom);
  const distance = fieldDistance(unit, target);
  const forward = reach > 0 && distance > reach ? (distance - reach) / distance : 0;
  return { x: unit.x + (target.x - unit.x) * forward, y: unit.y + (aimY - unit.y) * forward };
}

function moveParty(run: ExpeditionRun) {
  const alive = run.party.filter(({ hp }) => hp > 0);
  const limit = Math.min(...alive.map(({ x }) => x)) + rally.cohesion;
  const claims = new Map<number, number>();
  for (const hero of alive) {
    const target = chooseTarget(hero, run.enemies, claims);
    const job = expeditionJobs[hero.crew];
    const skills = hero.skills.filter((skill): skill is ResolvedSkill => !!skill && !isSupport(skill));
    // Closing into melee is a choice made by the equipped weapons and the threats ahead.
    const reach = skills.reduce((nearest, skill) => Math.min(nearest, skill.reach), skills.length ? Infinity : Math.min(.21, job.guard));
    const depthOffset = (hero.slot % 2 ? 1 : -1) * (hero.crew === 'giant' ? .029 : .047);
    let destination: FieldPoint = { x: hero.x + .18, y: hero.y + Math.sin(run.tick * .028 + hero.slot * 1.7) * movement.drift };
    if (target) {
      claims.set(target.slot, (claims.get(target.slot) ?? 0) + 1);
      if (Math.abs(target.x - hero.x) > .012) hero.facing = target.x >= hero.x ? 'right' : 'left';
      if (hero.crew === 'diva' && !skills.length && alive.length > 1) {
        const ally = weakestAlly(run, hero, Infinity);
        const front = ally && ally !== hero ? ally.x : Math.max(...alive.map(({ x }) => x));
        destination = { x: Math.min(front - .07, target.x - job.guard * .66),
          y: clamp((ally?.y ?? hero.y) + depthOffset, floor.top, floor.bottom) };
      } else {
        const approaching = target.x >= hero.x ? Math.max(0, -target.velocity.x) : 0;
        destination = approach(hero, target, reach * .87 + approaching * movement.meetLeadSeconds, depthOffset);
      }
    } else hero.facing = 'right';
    destination.x = Math.min(limit, destination.x);
    travel(hero, destination, alive, rally.separation, hero.pace * (target ? movement.pursuePace : movement.marchPace));
    hero.walking = Math.hypot(hero.velocity.x, hero.velocity.y) > .025;
  }
}

export const harborCaptainPhase = (enemy: Pick<ExpeditionEnemy, 'kind' | 'hp' | 'maxHp'>) =>
  enemy.kind === 'jailer' && enemy.hp <= enemy.maxHp * .5 ? 2 : 1;

function advanceChain(run: ExpeditionRun, enemy: ExpeditionEnemy) {
  const attack = enemy.chainAttack!;
  const age = run.tick - attack.started;
  enemy.velocity = { x: 0, y: 0 };
  if (age >= ticks(1.2)) enemy.chainAttack = undefined;
  if (age !== ticks(.8)) return;
  const dx = attack.goal.x - enemy.x;
  const dy = attack.goal.y - enemy.y;
  const lengthSquared = dx * dx + (dy * depthWeight) ** 2;
  for (const hero of run.party) {
    const dot = (hero.x - enemy.x) * dx + (hero.y - enemy.y) * dy * depthWeight ** 2;
    const along = attack.slam && lengthSquared ? clamp(dot / lengthSquared, 0, 1) : 1;
    const closest = { x: enemy.x + along * dx, y: enemy.y + along * dy };
    if (hero.hp && fieldDistance(hero, closest) <= attack.radius) {
      harm(run, 'party', hero, attack.damage, undefined, false, false, { from: point(enemy), heavy: true });
    }
  }
}

function moveEnemies(run: ExpeditionRun) {
  for (const enemy of run.enemies) {
    if (!enemy.hp) continue;
    if ((enemy.phaseGuardUntil ?? 0) > run.tick) { enemy.velocity = { x: 0, y: 0 }; continue; }
    if (enemy.chainAttack) {
      if (enemy.statuses.stun) enemy.chainAttack = undefined;
      else { advanceChain(run, enemy); continue; }
    }
    if (enemy.statuses.stun) { enemy.velocity = { x: 0, y: 0 }; continue; }
    const target = chooseTarget(enemy, run.party);
    if (!target) return;
    if (Math.abs(target.x - enemy.x) > .012) enemy.facing = target.x <= enemy.x ? 'left' : 'right';
    const standoff = enemy.stats.range * .87;
    const depthOffset = ((enemy.slot % 5) - 2) * Math.min(.042, standoff * .41);
    const destination = approach(enemy, target, standoff, depthOffset);
    const enraged = harborCaptainPhase(enemy) === 2;
    const pace = enemy.pace * (enraged ? 1.18 : 1) * (1 - (enemy.statuses.slow?.power ?? 0));
    travel(enemy, destination, run.enemies, tuning.enemy.separation, pace);
    if (fieldDistance(enemy, target) > enemy.stats.range || run.tick < enemy.nextAttack) continue;
    enemy.attackCount++;
    const heavy = enemy.stats.behavior === 'boss' && enemy.attackCount % (enraged ? 2 : 3) === 0;
    const damage = enemy.stats.damage * tuning.enemy.damageScale[run.party.length] * (1 - (enemy.statuses.weak?.power ?? 0));
    if (enemy.kind === 'elite') {
      const slam = enemy.attackCount % 2 === 0;
      enemy.chainAttack = { started: run.tick, goal: point(target), damage, slam, radius: slam ? .048 : .078 };
    } else if (heavy) {
      effect(run, 'boss', enemy, target, .13, .48, 'earth');
      for (const hero of run.party) if (fieldDistance(target, hero) <= .13) harm(run, 'party', hero, damage, undefined, false, false, { from: point(enemy), heavy: true });
    } else {
      harm(run, 'party', target, damage, undefined, false, false, { from: point(enemy) });
      effect(run, enemy.stats.behavior === 'ranged' ? 'round' : 'slash', enemy, target, .035, .22, 'earth');
    }
    enemy.nextAttack = run.tick + ticks(enemy.stats.attackSeconds * (enraged ? .82 : 1));
  }
}

function actParty(run: ExpeditionRun, random: () => number) {
  for (const hero of run.party) {
    if (!hero.hp) continue;
    let cast = false;
    hero.skills.forEach((skill, index) => {
      if (!skill || hero.ready[index] > run.tick || !castSkill(run, hero, skill, index, random)) return;
      // Carry sub-tick savings across consecutive casts.
      const previous = Math.max(run.tick - 1, hero.ready[index]);
      const start = previous > run.tick - 1 ? previous : run.tick;
      hero.ready[index] = start + Math.max(1, ticks(skill.cooldown) * (1 - skill.fleetHaste));
      cast = true;
    });
    if (cast || hero.nextAttack > run.tick) continue;
    const target = nearest(run.enemies, hero, Math.min(.24, expeditionJobs[hero.crew].guard));
    if (!target) continue;
    hero.nextAttack = run.tick + ticks(1.03);
    const skill = hero.skills.find((entry): entry is ResolvedSkill => Boolean(entry));
    const damage = hero.damage * (1 + (hero.statuses.inspired?.power ?? 0));
    const amount = harm(run, 'enemy', target, damage, skill ? primaryElement(skill) : undefined, false, false, { from: point(hero) });
    if (skill && amount) applyTraits(run, hero, target, skill, amount, random);
    effect(run, 'slash', hero, target, .046, .25, undefined, hero.crew === 'giant' ? 'anchor' : 'blade');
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

function spawnEnemy(run: ExpeditionRun, wave: Wave, entry: ExpeditionRun['queue'][number], random: () => number) {
  const stats = { ...enemyFor(entry.kind), ...entry.stats };
  const maxHp = Math.round(stats.hp * tuning.enemy.healthScale[run.party.length] * (wave.pressure?.health ?? 1));
  const rightEdge = Math.max(...run.party.filter(({ hp }) => hp).map(({ x }) => x), run.waveStartX);
  if (run.queue[run.spawned - 1]?.patrol !== entry.patrol) {
    run.patrolX = rightEdge + tuning.enemy.entryGap + random() * tuning.enemy.entrySpread;
  }
  const spread = floor.bottom - floor.top;
  const entryDepth = ((run.spawned * .38197 + entry.patrol * .21) % 1 + random() * .19) % 1;
  run.enemies.push({ slot: ++run.serial, kind: entry.kind, stats, hp: maxHp, maxHp, armor: stats.armor, shield: 0, statuses: {}, hitUntil: 0,
    x: Math.max(run.patrolX + random() * tuning.enemy.entrySpread, rightEdge + tuning.enemy.trailingGap),
    y: floor.top + .018 + entryDepth * (spread - .036), facing: 'left', velocity: { x: 0, y: 0 },
    pace: stats.speed * tuning.enemy.approachPace * (wave.pressure?.speed ?? 1), nextAttack: run.tick + ticks(tuning.enemy.aimLead), attackCount: 0 });
  if (!run.stats.seen.includes(entry.kind)) run.stats.seen.push(entry.kind);
  run.spawned++;
}

export function nextSpawnTick(run: ExpeditionRun, wave: Wave) {
  const entry = run.queue[run.spawned];
  if (!entry) return Infinity;
  const scheduled = run.waveStarted + Math.round(entry.afterSeconds / step);
  const quiet = wave.density?.maxQuietSeconds;
  const earlier = quiet === undefined ? Infinity : run.quietSince + ticks(quiet);
  return Math.max(run.spawnAt, Math.min(scheduled, earlier));
}

function spawnPack(run: ExpeditionRun, wave: Wave, random: () => number) {
  if (run.enemies.some(({ hp }) => hp > 0)) run.quietSince = run.tick;
  const first = run.queue[run.spawned];
  if (!first || run.tick < nextSpawnTick(run, wave)) return;

  const cap = wave.cap + tuning.enemy.capBonus;
  while (run.enemies.length < cap) {
    const entry = run.queue[run.spawned];
    if (!entry || entry.patrol !== first.patrol || entry.pack !== first.pack) break;
    spawnEnemy(run, wave, entry, random);
    run.quietSince = run.tick;
  }

  // An interrupted pack resumes as soon as a place frees up.
  const next = run.queue[run.spawned];
  if (next && next.patrol === first.patrol && next.pack === first.pack) return;
  run.spawnAt = run.tick + ticks(wave.interval / Math.max(.1, wave.density?.frequency ?? 1));
}

export function simulateExpeditionStep(run: ExpeditionRun, wave: Wave, random: () => number) {
  run.tick++;
  run.combatTicks++;
  run.events = [];
  for (const hero of run.party) if (hero.hp) updateConditions(run, hero, 'party');
  for (const enemy of run.enemies) if (enemy.hp) updateConditions(run, enemy, 'enemy');
  spawnPack(run, wave, random);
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
