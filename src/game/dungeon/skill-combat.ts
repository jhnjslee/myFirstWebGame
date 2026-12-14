import { recipeFor, type Element, type RecipeId, type Skill } from './cards';
import { capturePoint, cooldownTicks, dungeonStepSeconds, effect, fieldDistance, hit, ticksFor,
  type DungeonRun, type Fighter, type Opponent, type Status } from './combat-state';
import { rowAt, type FieldPoint } from './formation';
import type { EnemyGrid } from './enemy-field';
import { depthOf, raidConfig, skillFor, type RaidSkill } from './raid-board';

interface SkillRange {
  shape: 'cone' | 'homing' | 'pierce' | 'chain' | 'area' | 'ward' | 'support';
  radius: number;
  reach: number;
  push?: number;
}

export const skillRanges: Record<RecipeId, SkillRange> = {
  fireball: { shape: 'area', reach: .56, radius: .17, push: .018 },
  tempest: { shape: 'chain', reach: .61, radius: .174 },
  sanctuary: { shape: 'support', reach: .52, radius: 0 },
  wildfire: { shape: 'cone', reach: .41, radius: .18 },
  prison: { shape: 'ward', reach: .52, radius: .135 },
  vapor: { shape: 'ward', reach: .55, radius: .137 },
  flame: { shape: 'cone', reach: .41, radius: .165 },
  tide: { shape: 'support', reach: .5, radius: 0 },
  gust: { shape: 'pierce', reach: .57, radius: .055, push: .028 },
  bolt: { shape: 'chain', reach: .58, radius: .137 },
  shield: { shape: 'cone', reach: .32, radius: .16, push: .029 },
  leech: { shape: 'homing', reach: .57, radius: .033 },
};

const clampX = (value: number) => Math.max(.024, Math.min(.994, value));

function strike(run: DungeonRun, target: Opponent, damage: number, element: Element, status?: Status, push = 0) {
  if (target.hp <= 0) return;
  hit(run, 'enemy', target, damage, element);
  if (target.hp <= 0) return;
  if (status) {
    const length = status === 'root' ? .65 : status === 'burn' ? 1.65 : 2.25;
    target.statuses[status] = run.tick + ticksFor(length);
    if (status === 'burn') target.burnReady = Math.max(target.burnReady, run.tick + ticksFor(.24));
  }
  if (push && target.stats.behavior !== 'boss') target.x = clampX(target.x + push);
}

function heal(run: DungeonRun, target: Fighter, amount: number) {
  const received = Math.min(target.maxHp - target.hp, amount);
  if (received <= 0) return;
  target.hp += received;
  run.events.push({ side: 'party', slot: target.slot, kind: 'heal', amount: received });
}

function bestTarget(party: Opponent[], caster: Fighter, aim: 'front' | 'back' | 'lowest' | 'line' | 'all' | 'ally') {
  return party.reduce<Opponent | undefined>((best, enemy) => {
    if (!best) return enemy;
    if (aim === 'lowest') return enemy.hp < best.hp ? enemy : best;
    if (aim === 'back') return enemy.x > best.x ? enemy : best;
    return fieldDistance(enemy, caster) < fieldDistance(best, caster) ? enemy : best;
  }, undefined);
}

function cast(run: DungeonRun, grid: EnemyGrid, caster: Fighter, skill: Skill) {
  const recipe = recipeFor(skill.id);
  const range = skillRanges[skill.id];
  const front = rowAt(caster.slot) === 'front';
  const close = range.shape === 'cone';
  const reach = range.reach * (front && close || !front && !close ? 1.14 : 1);
  const nearby = recipe.damage ? grid.nearby(caster, reach) : [];
  const target = bestTarget(nearby, caster, recipe.target);
  if (recipe.damage && !target) return false;
  const party = run.party.filter(({ hp }) => hp > 0);
  const weakest = party.reduce((a, b) => a.hp / a.maxHp < b.hp / b.maxHp ? a : b);
  const recipient = recipe.target === 'ally' ? weakest : caster;
  if (!recipe.damage && !recipe.shield && recipient.hp === recipient.maxHp) return false;

  if (recipe.heal && recipe.target === 'ally') {
    const amount = Math.round((recipe.heal + skill.power) * (front ? 1 : 1.18));
    for (const member of (skill.id === 'tide' ? party : [recipient])) {
      heal(run, member, member === recipient ? amount : Math.ceil(amount * .34));
    }
  }
  if (recipe.shield) {
    const amount = Math.round((recipe.shield + skill.power) * (front ? 1.12 : 1));
    recipient.shield = Math.max(recipient.shield, amount);
    if (front && recipe.element === 'earth') caster.statuses.taunt = run.tick + ticksFor(1.7);
    run.events.push({ side: 'party', slot: recipient.slot, kind: 'shield', amount });
  }
  if (recipe.damage && target) {
    const damage = (recipe.damage + skill.power) * (front && close ? 1.19 : 1) * (range.shape === 'pierce' ? 1.5 : 1);
    const element = recipe.element;
    const affect = (enemy: Opponent) => strike(run, enemy, damage, element, recipe.status, range.push);
    const center = capturePoint(target);
    if (range.shape === 'cone') {
      const angle = Math.atan2((target.y - caster.y) * .62, target.x - caster.x);
      for (const enemy of nearby) {
        const relative = Math.atan2((enemy.y - caster.y) * .62, enemy.x - caster.x) - angle;
        if (Math.cos(relative) >= .58) affect(enemy);
      }
      effect(run, 'slash', caster, center, range.radius, .38, element);
    } else if (range.shape === 'chain') {
      const seen = new Set<number>();
      let current: Opponent | undefined = target;
      let previous: FieldPoint = caster;
      const count = skill.id === 'tempest' ? 7 : 5;
      for (let index = 0; current && index < count; index++) {
        seen.add(current.slot);
        effect(run, 'chain', previous, current, .018, .44, element);
        affect(current);
        previous = current;
        current = grid.nearby(current, range.radius).filter((enemy) => !seen.has(enemy.slot))
          .sort((a, b) => fieldDistance(previous, a) - fieldDistance(previous, b))[0];
      }
    } else if (range.shape === 'area') {
      grid.forNearby(center, range.radius, affect);
      effect(run, 'boss', caster, center, range.radius, .54, element);
    } else if (range.shape === 'ward') {
      const status = skill.id === 'vapor' ? 'slow' : recipe.status;
      run.zones.push({ ...center, id: ++run.serial, radius: range.radius, damage: damage * .59, element, status,
        ends: run.tick + ticksFor(2.4), pulse: run.tick });
    } else if (range.shape === 'pierce' || range.shape === 'homing') {
      const distance = Math.max(.001, fieldDistance(caster, target));
      run.projectiles.push({ id: ++run.serial, ...capturePoint(caster), origin: capturePoint(caster), target: target.slot,
        dx: (target.x - caster.x) / distance, dy: (target.y - caster.y) / distance, speed: .54, radius: range.radius, damage,
        element, owner: caster.crew, ends: run.tick + ticksFor(1.65), kind: range.shape, status: recipe.status, push: range.push,
        lifeSteal: skill.id === 'leech' ? 13 : undefined, hit: new Set(),
      });
    }
  }
  run.events.push({ side: 'party', slot: caster.slot, kind: 'skill', element: recipe.element, label: recipe.name });
  effect(run, 'field', caster, target ?? recipient, .019, .45, undefined, caster.crew);
  if (!run.discoveries.includes(skill.id)) {
    run.discoveries.push(skill.id);
    run.events.push({ side: 'party', slot: caster.slot, kind: 'discovery', element: recipe.element, label: recipe.name });
  }
  return true;
}

function castRaidSkill(run: DungeonRun, grid: EnemyGrid, caster: Fighter, id: RaidSkill, row: number) {
  const board = run.raid!;
  const skill = skillFor(id);
  const { element, reach, power } = skill;
  if (skill.effect === 'shield' || skill.effect === 'buff') {
    if (!run.enemies.length) return false;
    const allies = run.party.filter((ally) => ally.hp > 0 && board.formation.slice(row * 2, row * 2 + 2).includes(ally.crew)
      && fieldDistance(caster, ally) <= reach);
    if (skill.effect === 'shield') {
      const target = allies.filter((ally) => ally.shield < power).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!target) return false;
      target.shield = power;
      run.events.push({ side: 'party', slot: target.slot, kind: 'shield', amount: power });
      effect(run, 'field', caster, target, .06, .55, element);
    } else {
      for (const ally of allies) {
        ally.statuses.inspired = run.tick + ticksFor(power);
        effect(run, 'field', caster, ally, .06, .55, element);
      }
    }
  } else {
    const target = bestTarget(grid.nearby(caster, reach), caster, 'front');
    if (!target) return false;
    const damage = power + (caster.statuses.inspired ? raidConfig.buffDamage : 0);
    const radius = skill.radius ?? .032;
    if (skill.effect === 'summon') {
      run.zones.push({ ...capturePoint(target), id: ++run.serial, radius, damage, element, status: 'slow',
        ends: run.tick + ticksFor(2.1), pulse: run.tick });
    } else if (skill.effect === 'shot' || id === 'cannon') {
      const distance = Math.max(.001, fieldDistance(caster, target));
      run.projectiles.push({ id: ++run.serial, ...capturePoint(caster), origin: capturePoint(caster), target: target.slot,
        dx: (target.x - caster.x) / distance, dy: (target.y - caster.y) / distance, speed: .63, radius: .032,
        damage, element, owner: caster.crew, ends: run.tick + ticksFor(1.65), kind: 'homing',
        sourceSkill: id, splash: id === 'cannon' ? radius : undefined, hit: new Set() });
    } else if (skill.effect === 'blast') {
      grid.forNearby(target, radius, (enemy) => strike(run, enemy, damage, element, undefined, .013));
      effect(run, 'boss', caster, target, radius, .42, element);
    } else {
      strike(run, target, damage, element);
      effect(run, 'slash', caster, target, radius, .33, element);
    }
  }
  const motion = skill.effect === 'slash' || skill.effect === 'blast' ? 'attack' : 'cast';
  run.events.push({ side: 'party', slot: caster.slot, kind: 'skill', element, label: skill.name, motion, skill: id });
  effect(run, 'field', caster, caster, .04, .45, undefined, caster.crew);
  if (!board.revealed.includes(id)) {
    board.revealed.push(id);
    run.events.push({ side: 'party', slot: caster.slot, kind: 'discovery', element, label: skill.name });
  }
  return true;
}

export function actParty(run: DungeonRun, grid: EnemyGrid) {
  if (!run.auto) return;
  for (const fighter of run.party) {
    if (fighter.hp <= 0 || fighter.statuses.root) continue;
    let skillCast = false;
    const board = run.raid;
    if (board) {
      const row = depthOf(board.formation.indexOf(fighter.crew), 2);
      for (const id of board.skills.slice(row * 3, row * 3 + 3)) {
        if (!id || skillFor(id).crew !== fighter.crew || run.tick < (board.cooldowns[id] ?? 0)) continue;
        if (castRaidSkill(run, grid, fighter, id, row)) {
          board.cooldowns[id] = run.tick + ticksFor(skillFor(id).cooldown);
          skillCast = true;
        }
      }
    }
    for (const skill of fighter.skills) {
      if (run.tick >= (fighter.ready[skill.id] ?? 0) && cast(run, grid, fighter, skill)) {
        fighter.ready[skill.id] = run.tick + cooldownTicks(recipeFor(skill.id).cooldown);
        skillCast = true;
      }
    }
    if (skillCast || run.tick < fighter.attackReady) continue;
    const front = rowAt(fighter.slot) === 'front';
    const target = bestTarget(grid.nearby(fighter, front ? .245 : .43), fighter, 'front');
    if (!target) continue;
    hit(run, 'enemy', target, (fighter.damage + (fighter.statuses.inspired ? raidConfig.buffDamage : 0)) * (front ? 1.18 : .86));
    fighter.attackReady = run.tick + ticksFor(front ? .59 : .72);
    run.events.push({ side: 'party', slot: fighter.slot, kind: 'attack' });
    effect(run, 'slash', fighter, target, .019, .27, undefined, fighter.crew);
  }
}

export function moveEffects(run: DungeonRun, grid: EnemyGrid) {
  for (const zone of run.zones) {
    if (zone.ends <= run.tick || zone.pulse > run.tick) continue;
    zone.pulse = run.tick + ticksFor(.54);
    grid.forNearby(zone, zone.radius, (enemy) => {
      strike(run, enemy, zone.damage, zone.element, zone.status);
      if (zone.element === 'water') enemy.statuses.wet = run.tick + ticksFor(2);
    });
  }
  run.zones = run.zones.filter(({ ends }) => ends > run.tick);
  for (const shot of run.projectiles) {
    let target: Opponent | undefined;
    if (shot.kind === 'homing') {
      target = run.enemies.find((enemy) => enemy.slot === shot.target && enemy.hp > 0)
        ?? grid.nearby(shot, .21).sort((a, b) => fieldDistance(a, shot) - fieldDistance(b, shot))[0];
      if (target) {
        const distance = Math.max(.001, fieldDistance(shot, target));
        shot.dx = (target.x - shot.x) / distance;
        shot.dy = (target.y - shot.y) / distance;
      }
    }
    shot.x += shot.dx * shot.speed * dungeonStepSeconds;
    shot.y += shot.dy * shot.speed * dungeonStepSeconds;
    const victims = target ? [target].filter((enemy) => fieldDistance(enemy, shot) < shot.radius + .021)
      : grid.nearby(shot, shot.radius);
    for (const victim of victims) {
      if (shot.hit.has(victim.slot)) continue;
      shot.hit.add(victim.slot);
      if (shot.splash) {
        grid.forNearby(victim, shot.splash, (enemy) => strike(run, enemy, shot.damage, shot.element, undefined, .018));
        effect(run, 'boss', shot.origin, victim, shot.splash, .48, shot.element);
      } else strike(run, victim, shot.damage, shot.element, shot.status, shot.push);
      if (shot.kind === 'homing') {
        const caster = run.party.find(({ crew, hp }) => crew === shot.owner && hp > 0);
        if (caster && shot.lifeSteal) heal(run, caster, shot.lifeSteal);
        shot.ends = run.tick;
        break;
      }
    }
  }
  run.projectiles = run.projectiles.filter((shot) => shot.ends > run.tick && shot.x >= 0 && shot.x <= 1.02 && shot.y >= .43 && shot.y <= .91);
  run.effects = run.effects.filter(({ until }) => until > run.tick);
}
