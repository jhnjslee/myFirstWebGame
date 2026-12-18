import type { CrewId, EnemyId, EnemyStats } from './chapter';
import type { Element } from './elements';
import type { Builds, Inventory, ResolvedSkill } from './expedition-build';
import type { CardId } from './expedition-cards';
import type { ExpeditionGrowth } from './expedition-growth';
import type { Spawn } from './waves';

export interface FieldPoint { x: number; y: number }
export type ExpeditionPhase = 'launch' | 'prepare' | 'fighting' | 'between-waves' | 'won-room' | 'cleared' | 'defeat' | 'retreated';
export type Condition = 'burn' | 'poison' | 'slow' | 'stun' | 'weak' | 'inspired';
export interface Status { until: number; power: number; next: number; stacks: number }
export interface ExpeditionUnit extends FieldPoint {
  velocity: FieldPoint;
  facing: 'left' | 'right';
  targetSlot?: number;
  slot: number;
  hp: number;
  maxHp: number;
  armor: number;
  shield: number;
  statuses: Partial<Record<Condition, Status>>;
  hitUntil: number;
  pace: number;
}
export interface ExpeditionHero extends ExpeditionUnit {
  crew: CrewId;
  damage: number;
  skills: (ResolvedSkill | null)[];
  ready: number[];
  nextAttack: number;
  walking: boolean;
}
export interface ExpeditionEnemy extends ExpeditionUnit {
  kind: EnemyId;
  stats: EnemyStats;
  nextAttack: number;
  attackCount: number;
  phaseGuardUntil?: number;
  chainAttack?: { goal: FieldPoint; started: number; slam: boolean; radius: number; damage: number };
}
export interface Projectile extends FieldPoint {
  id: number;
  origin: FieldPoint;
  goal: FieldPoint;
  target: number;
  owner: CrewId;
  skill: ResolvedSkill;
  damage: number;
  speed: number;
  dx: number;
  dy: number;
  until: number;
  element: Element;
}
export interface Summon extends FieldPoint {
  id: number;
  owner: CrewId;
  skill: ResolvedSkill;
  radius: number;
  element: Element;
  until: number;
  pulse: number;
}
export interface SceneEffect {
  id: number;
  kind: 'basicSlash' | 'risingSlash' | 'slash' | 'muzzle' | 'round' | 'impact' | 'blast' | 'burst' | 'chain' | 'guard' | 'restore' | 'rally' | 'boss';
  from: FieldPoint;
  to: FieldPoint;
  radius: number;
  started: number;
  until: number;
  element?: Element;
  poison?: boolean;
  weapon?: ResolvedSkill['weapon'];
}
export interface CombatEvent {
  side: 'party' | 'enemy';
  slot: number;
  kind: 'attack' | 'skill' | 'damage' | 'heal' | 'shield';
  amount?: number;
  point?: FieldPoint;
  blocked?: number;
  defeated?: boolean;
  periodic?: boolean;
  poison?: boolean;
  heavy?: boolean;
  from?: FieldPoint;
  critical?: boolean;
  skill?: ResolvedSkill;
  skillSlot?: number;
  motion?: 'attack' | 'cast';
  element?: Element;
}
export interface VoyageStats {
  seen: EnemyId[];
  kills: Partial<Record<EnemyId, number>>;
  casts: Partial<Record<CrewId, number>>;
}

export interface ExpeditionRun {
  phase: ExpeditionPhase;
  roster: (CrewId | null)[];
  builds: Builds;
  inventory: Inventory;
  growth: ExpeditionGrowth;
  veterans: Partial<Record<CrewId, ExpeditionHero>>;
  party: ExpeditionHero[];
  enemies: ExpeditionEnemy[];
  projectiles: Projectile[];
  zones: Summon[];
  effects: SceneEffect[];
  events: CombatEvent[];
  room: number;
  stats: VoyageStats;
  wave: number;
  tick: number;
  combatTicks: number;
  gold: number;
  serial: number;
  visualSerial: number;
  defeated: number;
  queue: Spawn[];
  spawned: number;
  spawnAt: number;
  quietSince: number;
  waveStarted: number;
  patrolX: number;
  waveStartX: number;
  soulstoneDrop?: boolean;
  reward: CardId[];
  rewardPicks: number;
  rewardRevealed: number[];
  offers: CardId[];
}

export const conditionNames = { burn: '화상', poison: '독', slow: '둔화', stun: '경직', weak: '약화', inspired: '강화' } as const;
export const statusLabels = ({ shield, statuses }: ExpeditionUnit) => [
  ...(shield ? [`보호막 ${shield}`] : []), ...Object.keys(statuses).map((key) => conditionNames[key as Condition]),
];
