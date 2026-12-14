import { capturePoint, dungeonStepSeconds, effect, expireStatuses, fieldDistance, hit, ticksFor, type DungeonRun, type Fighter, type Opponent } from './combat-state';
import { enemyFor } from './chapter';
import { rowAt, type FieldPoint } from './formation';

const cellSize = .065;
const laneYs = [.532, .585, .638, .691, .744, .797, .847];
const facingDeadZone = .008;

export class EnemyGrid {
  private readonly cells = new Map<number, Opponent[]>();
  private readonly arrays: Opponent[][] = [];
  private key(x: number, y: number) { return x + y * 64; }

  rebuild(enemies: Opponent[]) {
    for (const bucket of this.cells.values()) { bucket.length = 0; this.arrays.push(bucket); }
    this.cells.clear();
    for (const enemy of enemies) {
      const key = this.key(Math.floor(enemy.x / cellSize), Math.floor(enemy.y / cellSize));
      let bucket = this.cells.get(key);
      if (!bucket) { bucket = this.arrays.pop() ?? []; this.cells.set(key, bucket); }
      bucket.push(enemy);
    }
  }

  forNearby(point: FieldPoint, radius: number, visit: (enemy: Opponent) => void) {
    const left = Math.floor((point.x - radius) / cellSize);
    const right = Math.floor((point.x + radius) / cellSize);
    const top = Math.floor((point.y - radius / .62) / cellSize);
    const bottom = Math.floor((point.y + radius / .62) / cellSize);
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        this.cells.get(this.key(x, y))?.forEach((enemy) => {
          if (enemy.hp > 0 && fieldDistance(enemy, point) <= radius) visit(enemy);
        });
      }
    }
  }

  nearby(point: FieldPoint, radius: number) {
    const matches: Opponent[] = [];
    this.forNearby(point, radius, (enemy) => matches.push(enemy));
    return matches;
  }
}

export function spawnEnemy(run: DungeonRun, random: () => number) {
  const wave = run.waves[run.wave];
  const cursor = run.spawn.cursor;
  const entry = run.spawn.queue[cursor];
  if (!entry || run.tick < run.spawn.next || run.enemies.length >= wave.cap) return;

  const stats = { ...enemyFor(entry.kind), ...entry.stats };
  if (wave.pressure) {
    stats.hp = Math.round(stats.hp * wave.pressure.health);
    stats.speed *= wave.pressure.speed;
  }
  const fromLeft = wave.direction === 'left';
  const state: Opponent = {
    slot: ++run.serial, kind: entry.kind, stats, hp: stats.hp, maxHp: stats.hp, damage: stats.damage,
    armor: stats.armor, shield: 0, statuses: {}, attackReady: run.tick + ticksFor(.5),
    attackCount: 0, specialReady: run.tick + ticksFor(2.1), hitUntil: 0, burnReady: 0,
    x: fromLeft ? .014 : .987, facing: fromLeft ? 'right' : 'left',
    y: laneYs[(cursor * 3) % laneYs.length] + (random() - .5) * .023,
  };
  const enemy = run.spareEnemies.pop();
  run.enemies.push(enemy ? Object.assign(enemy, state) : state);
  run.spawn.cursor++;
  run.spawn.next = run.tick + ticksFor(wave.interval);
}

export function enemyTarget(enemy: Opponent, party: readonly Fighter[]) {
  const alive = party.filter(({ hp }) => hp > 0);
  const preferred = enemy.stats.behavior === 'ranged' && enemy.attackCount % 3 === 2 ? 'back' : 'front';
  const provoking = alive.filter((fighter) => fighter.statuses.taunt && fieldDistance(enemy, fighter) <= .38);
  const preferredRow = alive.filter(({ slot }) => rowAt(slot) === preferred);
  return (provoking.length ? provoking : preferredRow.length ? preferredRow : alive).reduce<Fighter | undefined>((target, candidate) =>
    !target || fieldDistance(enemy, candidate) < fieldDistance(enemy, target) ? candidate : target, undefined);
}

export function moveEnemies(run: DungeonRun, grid: EnemyGrid) {
  const leaders = run.enemies.filter(({ stats, hp }) => hp > 0 && stats.behavior === 'support');
  for (const enemy of run.enemies) {
    if (enemy.hp <= 0) continue;
    expireStatuses(enemy, run.tick);
    if (enemy.statuses.burn && run.tick >= enemy.burnReady) {
      hit(run, 'enemy', enemy, 7, 'fire', true);
      enemy.burnReady = run.tick + ticksFor(.46);
    }
    if (enemy.hp <= 0 || enemy.statuses.root) continue;
    const target = enemyTarget(enemy, run.party);
    if (!target) break;
    const targetOffsetX = target.x - enemy.x;
    if (Math.abs(targetOffsetX) > facingDeadZone) enemy.facing = targetOffsetX < 0 ? 'left' : 'right';
    const stats = enemy.stats;
    const enraged = stats.behavior === 'boss' && enemy.hp <= enemy.maxHp * .5;
    const supported = leaders.some((leader) => leader !== enemy && leader.hp > 0 && fieldDistance(enemy, leader) < .16);
    const distance = fieldDistance(enemy, target);
    if (stats.behavior === 'boss' && distance <= .62 && run.tick >= enemy.specialReady) {
      enemy.specialReady = run.tick + ticksFor(enraged ? 2.3 : 3.6);
      const radius = enraged ? .188 : .142;
      effect(run, 'boss', enemy, target, radius, .68, 'earth');
      run.log = [enraged ? '간수장 · 형장의 강타' : '간수장 · 쇠사슬 휩쓸기', ...run.log].slice(0, 8);
      for (const fighter of run.party) {
        if (fighter.hp > 0 && fieldDistance(fighter, target) <= radius) hit(run, 'party', fighter, stats.damage * (enraged ? 1.34 : 1.02), 'earth');
      }
    }
    if (distance <= stats.range && run.tick >= enemy.attackReady) {
      enemy.attackCount++;
      enemy.attackReady = run.tick + ticksFor(stats.attackSeconds * (enraged ? .81 : 1));
      const slam = enraged && enemy.attackCount % 3 === 0;
      if (slam) {
        effect(run, 'boss', enemy, enemy, .37, .7, 'earth');
        run.log = ['간수장 · 형장의 강타', ...run.log].slice(0, 8);
      }
      const victims = slam ? run.party.filter((fighter) => fighter.hp > 0 && fieldDistance(enemy, fighter) <= .37) : [target];
      run.events.push({ side: 'enemy', slot: enemy.slot, kind: slam ? 'skill' : 'attack' });
      effect(run, 'slash', enemy, target, .016, .31);
      for (const victim of victims) hit(run, 'party', victim, stats.damage * (supported ? 1.16 : 1) * (enemy.statuses.weak ? .72 : 1) * (slam ? 1.28 : 1));
    }
    const charging = (stats.behavior === 'charger' || stats.behavior === 'elite') && enemy.attackCount % 2 === 0 && distance < .27;
    const charge = charging ? 1.65 : enraged ? 1.18 : 1;
    const stride = stats.speed * dungeonStepSeconds * charge
      * (supported ? 1.13 : 1) * (enemy.statuses.slow ? .59 : 1);
    let dx = distance > stats.range ? targetOffsetX / distance : 0;
    let dy = distance > stats.range ? (target.y - enemy.y) / distance : 0;
    const anchor = capturePoint(enemy);
    grid.forNearby(anchor, .052, (other) => {
      if (other === enemy) return;
      const gap = Math.max(.005, fieldDistance(anchor, other));
      const pressure = .52 * (1 - gap / .052);
      dx += (anchor.x - other.x) / gap * pressure;
      dy += (anchor.y - other.y) / gap * pressure;
    });
    enemy.x = Math.max(.024, Math.min(.994, enemy.x + dx * stride));
    enemy.y = Math.max(.505, Math.min(.86, enemy.y + dy * stride));
  }
}
