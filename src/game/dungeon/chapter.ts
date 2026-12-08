import type { EnemyKind } from '../enemies';
import type { Element, Stock } from './cards';
import type { Sailor } from '../characters';

export const dungeonName = '안개 속의 지하 감옥';
export type CrewId = Sailor['id'];

export const crewStats = {
  captain: { hp: 114, damage: 13, armor: 2, affinity: 'fire', starter: { fire: 3, wind: 3, water: 1 } },
  giant: { hp: 137, damage: 14, armor: 4, affinity: 'earth', starter: { earth: 4, water: 1, shadow: 2 } },
  wanderer: { hp: 93, damage: 12, armor: 1, affinity: 'lightning', starter: { lightning: 3, wind: 3, water: 1 } },
  diva: { hp: 87, damage: 10, armor: 1, affinity: 'water', starter: { water: 3, shadow: 3, fire: 1 } },
} satisfies Record<CrewId, { hp: number; damage: number; armor: number; affinity: Element; starter: Stock }>;
export const crewIds = Object.keys(crewStats) as CrewId[];
export type Formation = [CrewId | null, CrewId | null, CrewId | null, CrewId | null];
export const defaultFormation: Formation = ['captain', 'giant', 'wanderer', 'diva'];

interface Enemy {
  name: string;
  art: EnemyKind;
  hp: number;
  damage: number;
  armor: number;
  ranged?: true;
  large?: true;
}

export const enemies = {
  conscript: { name: '강제 징집 잡역병', art: 'conscript', hp: 30, damage: 8, armor: 0 },
  recruit: { name: '신참 해군 훈련병', art: 'recruit', hp: 43, damage: 10, armor: 1 },
  navy: { name: '해군 보병', art: 'armored', hp: 61, damage: 13, armor: 2 },
  rifle: { name: '경비 소총병', art: 'gunner', hp: 44, damage: 14, armor: 0, ranged: true },
  elite: { name: '처형장 정예', art: 'boss', hp: 93, damage: 17, armor: 4 },
  jailer: { name: '간수장', art: 'guard-captain', hp: 410, damage: 28, armor: 5, large: true },
} as const satisfies Record<string, Enemy>;

export type EnemyId = keyof typeof enemies;
export const enemyFor = (id: EnemyId): Enemy => enemies[id];

interface Room {
  name: string;
  brief: string;
  kind: 'combat' | 'treasure' | 'event' | 'rest';
  scene?: string;
  enemies?: readonly (EnemyId | null)[];
  gold: number;
  drop: number;
}

export const rooms: readonly Room[] = [
  { name: '감옥 입구', brief: '바닷물 냄새가 밴 입구. 잡역병과 훈련병이 좁은 길을 막고 있습니다.', kind: 'combat', enemies: ['conscript', 'recruit', 'conscript'], gold: 5, drop: .76 },
  { name: '수감자 통로', brief: '철창 너머로 해군 보병이 몰려옵니다. 소총병은 후열을 노립니다.', kind: 'combat', scene: 'prison-corridor', enemies: ['navy', 'navy', 'rifle', 'recruit'], gold: 8, drop: .8 },
  { name: '지하 창고', brief: '봉인된 군수품 상자가 남아 있습니다. 열면 각 선원이 원소 카드를 한 장 얻습니다.', kind: 'treasure', gold: 4, drop: 1 },
  { name: '버려진 감방', brief: '원소의 흔적이 남은 철창입니다. 조사하면 카드를 찾거나 경비대의 기습을 받을 수 있습니다.', kind: 'event', enemies: ['navy', 'recruit', 'rifle'], gold: 7, drop: .78 },
  { name: '간수 휴게실', brief: '비어 있는 휴게실에서 체력을 회복합니다. 쓰러진 선원도 체력 일부를 되찾습니다.', kind: 'rest', gold: 0, drop: 0 },
  { name: '처형장 입구', brief: '처형장을 지키는 정예와 소총병을 돌파합니다.', kind: 'combat', enemies: ['elite', 'navy', 'rifle', 'rifle'], gold: 12, drop: .9 },
  { name: '최종 감옥', brief: '간수장이 두 전열 칸을 막아섭니다. 체력이 절반 아래로 떨어지면 파티 전체를 공격합니다.', kind: 'combat', enemies: ['jailer', null, 'rifle', 'navy'], gold: 20, drop: 1 },
];
