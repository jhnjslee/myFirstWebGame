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
export { defaultFormation, type Formation } from './formation';

export interface EnemyStats {
  name: string;
  art: EnemyKind;
  hp: number;
  damage: number;
  armor: number;
  speed: number;
  range: number;
  attackSeconds: number;
  behavior: 'melee' | 'ranged' | 'charger' | 'support' | 'elite' | 'boss';
  drop: number;
}

export const enemies = {
  conscript: { name: '강제 징집 잡역병', art: 'conscript', hp: 18, damage: 5, armor: 0, speed: .103, range: .045, attackSeconds: 1.38, behavior: 'charger', drop: .10 },
  recruit: { name: '신참 해군 훈련병', art: 'recruit', hp: 22, damage: 6, armor: 1, speed: .088, range: .046, attackSeconds: 1.42, behavior: 'melee', drop: .12 },
  navy: { name: '해군 검병', art: 'armored', hp: 31, damage: 8, armor: 2, speed: .081, range: .054, attackSeconds: 1.35, behavior: 'melee', drop: .16 },
  shield: { name: '해군 방패병', art: 'armored', hp: 45, damage: 8, armor: 5, speed: .058, range: .053, attackSeconds: 1.5, behavior: 'melee', drop: .19 },
  rifle: { name: '경비 소총병', art: 'gunner', hp: 25, damage: 8, armor: 0, speed: .069, range: .255, attackSeconds: 2.2, behavior: 'ranged', drop: .18 },
  heavy: { name: '중갑 경비병', art: 'armored', hp: 66, damage: 11, armor: 6, speed: .052, range: .06, attackSeconds: 1.75, behavior: 'melee', drop: .25 },
  support: { name: '해군 기수', art: 'recruit', hp: 33, damage: 5, armor: 1, speed: .065, range: .17, attackSeconds: 2.2, behavior: 'support', drop: .24 },
  elite: { name: '정예 간수', art: 'boss', hp: 110, damage: 15, armor: 4, speed: .081, range: .075, attackSeconds: 1.8, behavior: 'elite', drop: .65 },
  jailer: { name: '간수장', art: 'guard-captain', hp: 315, damage: 16, armor: 5, speed: .067, range: .095, attackSeconds: 1.85, behavior: 'boss', drop: 1 },
} as const satisfies Record<string, EnemyStats>;

export type EnemyId = keyof typeof enemies;
export const enemyFor = (id: EnemyId): EnemyStats => enemies[id];

interface Room {
  name: string;
  brief: string;
  kind: 'combat' | 'treasure' | 'event' | 'rest';
  scene?: string;
  encounters?: 'entrance' | 'corridor' | 'ambush' | 'execution' | 'final';
  gold: number;
  drop: number;
}

export const rooms: readonly Room[] = [
  { name: '감옥 입구', brief: '바닷물 냄새가 밴 입구. 잡역병과 훈련병이 좁은 길을 막고 있습니다.', kind: 'combat', encounters: 'entrance', gold: 5, drop: .76 },
  { name: '수감자 통로', brief: '철창 너머에서 해군이 열 차례 몰려옵니다. 웨이브 사이에 진형과 보드를 정비하세요.', kind: 'combat', scene: 'prison-corridor', encounters: 'corridor', gold: 8, drop: .8 },
  { name: '지하 창고', brief: '봉인된 군수품 상자가 남아 있습니다. 열면 각 선원이 원소 카드를 한 장 얻습니다.', kind: 'treasure', gold: 4, drop: 1 },
  { name: '버려진 감방', brief: '원소의 흔적이 남은 철창입니다. 조사하면 카드를 찾거나 경비대의 기습을 받을 수 있습니다.', kind: 'event', encounters: 'ambush', gold: 7, drop: .78 },
  { name: '간수 휴게실', brief: '비어 있는 휴게실에서 체력을 회복합니다. 쓰러진 선원도 체력 일부를 되찾습니다.', kind: 'rest', gold: 0, drop: 0 },
  { name: '처형장 입구', brief: '처형장을 지키는 정예와 소총병을 돌파합니다.', kind: 'combat', encounters: 'execution', gold: 12, drop: .9 },
  { name: '최종 감옥', brief: '남은 병력이 간수장과 함께 돌격합니다. 체력이 절반 아래로 떨어진 간수장은 주기적으로 파티를 강타합니다.', kind: 'combat', encounters: 'final', gold: 20, drop: 1 },
];
