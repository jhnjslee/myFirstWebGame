import type { Board, CardId, Element, RecipeId, Skill, Stock } from './cards';
import type { CrewId, EnemyId, EnemyStats } from './chapter';
import type { FieldPoint } from './formation';
import type { Spawn, Wave } from './waves';
import type { RaidBoard, RaidSkill } from './raid-board';

export const dungeonStepSeconds = .05;
export const ticksFor = (seconds: number) => Math.max(1, Math.round(seconds / dungeonStepSeconds));
export const cooldownTicks = (units: number) => ticksFor(units * .8);
export const secondsFor = (ticks: number) => Math.ceil(Math.max(0, ticks) * dungeonStepSeconds * 10) / 10;
export const statusNames = { burn: '화상', wet: '젖음', weak: '약화', root: '속박', slow: '둔화', taunt: '도발', inspired: '공격 강화' } as const;
export type Status = keyof typeof statusNames;
export type RunPhase = 'prepare' | 'fighting' | 'between-waves' | 'won-room' | 'cleared' | 'defeat' | 'retreated';

export interface Unit extends FieldPoint {
  slot: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  shield: number;
  statuses: Partial<Record<Status, number>>;
}

export interface Fighter extends Unit {
  crew: CrewId;
  owner: string;
  stock: Stock;
  board: Board;
  skills: Skill[];
  ready: Partial<Record<RecipeId, number>>;
  boardReady: number;
  attackReady: number;
}

export interface Opponent extends Unit {
  kind: EnemyId;
  stats: EnemyStats;
  facing: 'left' | 'right';
  attackReady: number;
  attackCount: number;
  specialReady: number;
  burnReady: number;
  hitUntil: number;
}

export interface AttackEffect {
  id: number;
  kind: 'slash' | 'projectile' | 'field' | 'chain' | 'boss' | 'drop';
  element?: Element;
  crew?: CrewId;
  from: FieldPoint;
  to: FieldPoint;
  radius: number;
  until: number;
}

export interface Projectile extends FieldPoint {
  id: number;
  origin: FieldPoint;
  target: number;
  dx: number;
  dy: number;
  speed: number;
  radius: number;
  damage: number;
  element: Element;
  owner: CrewId;
  sourceSkill?: RaidSkill;
  ends: number;
  kind: 'homing' | 'pierce';
  status?: Status;
  push?: number;
  lifeSteal?: number;
  splash?: number;
  hit: Set<number>;
}

export interface Zone extends FieldPoint {
  id: number;
  radius: number;
  damage: number;
  element: Element;
  status?: Status;
  ends: number;
  pulse: number;
}

export interface CombatEvent {
  side: 'party' | 'enemy';
  slot: number;
  kind: 'attack' | 'skill' | 'damage' | 'heal' | 'shield' | 'discovery';
  amount?: number;
  element?: Element;
  label?: string;
  motion?: 'attack' | 'cast';
  skill?: RaidSkill;
  point?: FieldPoint;
  blocked?: number;
  defeated?: boolean;
  periodic?: boolean;
}

export interface DungeonRun {
  raid?: RaidBoard;
  party: Fighter[];
  enemies: Opponent[];
  spareEnemies: Opponent[];
  room: number;
  tick: number;
  combatTicks: number;
  phase: RunPhase;
  gold: number;
  events: CombatEvent[];
  log: string[];
  drops: { crew: CrewId; card: CardId }[];
  discoveries: RecipeId[];
  waves: readonly Wave[];
  wave: number;
  spawn: { queue: Spawn[]; cursor: number; next: number };
  serial: number;
  projectiles: Projectile[];
  zones: Zone[];
  effects: AttackEffect[];
  auto: boolean;
  rules: { allowCombatEdits: boolean; pauseOnOverlay: boolean };
}

export const dungeonDepthWeight = .62;
export const fieldDistance = (a: FieldPoint, b: FieldPoint) => Math.hypot(a.x - b.x, (a.y - b.y) * dungeonDepthWeight);

export function capturePoint({ x, y }: FieldPoint): FieldPoint { return { x, y }; }
export function statusLabels(unit: Unit) {
  return [...(unit.shield > 0 ? [`보호막 ${unit.shield}`] : []),
    ...Object.keys(unit.statuses).map((key) => statusNames[key as Status])];
}

export function hit(run: DungeonRun, side: CombatEvent['side'], target: Unit, incoming: number, element?: Element, periodic = false) {
  const damage = Math.max(1, Math.round(incoming) - target.armor);
  const blocked = Math.min(target.shield, damage);
  const amount = Math.min(target.hp, damage - blocked);
  target.shield -= blocked;
  target.hp -= amount;
  if (side === 'enemy') (target as Opponent).hitUntil = run.tick + ticksFor(.55);
  run.events.push({ side, slot: target.slot, kind: 'damage', amount, element, point: capturePoint(target),
    blocked, defeated: target.hp <= 0, periodic });
}

export function effect(run: DungeonRun, kind: AttackEffect['kind'], from: FieldPoint, to: FieldPoint, radius: number, seconds: number, element?: Element, crew?: CrewId) {
  run.effects.push({ id: ++run.serial, kind, from: capturePoint(from), to: capturePoint(to), radius, until: run.tick + ticksFor(seconds), element, crew });
}

export function expireStatuses(unit: Unit, tick: number) {
  for (const key of Object.keys(unit.statuses) as Status[]) {
    if (unit.statuses[key]! <= tick) delete unit.statuses[key];
  }
}
