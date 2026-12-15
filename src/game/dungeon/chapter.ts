import type { EnemyKind } from '../enemies';
import type { Sailor } from '../characters';

export const dungeonName = '자유항구 — 해적단의 탄생';
export type CrewId = Sailor['id'];

export const crewStats = {
  captain: { hp: 114, damage: 13, armor: 2 },
  giant: { hp: 137, damage: 14, armor: 4 },
  wanderer: { hp: 93, damage: 12, armor: 1 },
  diva: { hp: 87, damage: 10, armor: 1 },
} satisfies Record<CrewId, { hp: number; damage: number; armor: number }>;
export const crewIds = Object.keys(crewStats) as CrewId[];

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
}

export const enemies = {
  conscript: { name: '강제 징집 잡역병', art: 'conscript', hp: 18, damage: 5, armor: 0, speed: .103, range: .045, attackSeconds: 1.38, behavior: 'charger' },
  recruit: { name: '신참 해군 훈련병', art: 'recruit', hp: 22, damage: 6, armor: 1, speed: .088, range: .046, attackSeconds: 1.42, behavior: 'melee' },
  navy: { name: '항구 경비 검병', art: 'armored', hp: 31, damage: 8, armor: 2, speed: .081, range: .054, attackSeconds: 1.35, behavior: 'melee' },
  shield: { name: '해군 방패병', art: 'armored', hp: 45, damage: 8, armor: 5, speed: .058, range: .053, attackSeconds: 1.5, behavior: 'melee' },
  rifle: { name: '장총 경비병', art: 'gunner', hp: 25, damage: 10, armor: 0, speed: .069, range: .36, attackSeconds: 1.85, behavior: 'ranged' },
  heavy: { name: '미늘창 용병', art: 'armored', hp: 66, damage: 11, armor: 6, speed: .052, range: .06, attackSeconds: 1.75, behavior: 'melee' },
  bounty: { name: '현상금 사냥꾼', art: 'gunner', hp: 31, damage: 9, armor: 1, speed: .078, range: .29, attackSeconds: 1.55, behavior: 'ranged' },
  support: { name: '해군 기수', art: 'recruit', hp: 33, damage: 5, armor: 1, speed: .065, range: .17, attackSeconds: 2.2, behavior: 'support' },
  elite: { name: '정예 간수', art: 'boss', hp: 110, damage: 15, armor: 4, speed: .081, range: .075, attackSeconds: 1.8, behavior: 'elite' },
  chapterMidboss: { name: '항구 용병대장', art: 'boss', hp: 175, damage: 13, armor: 3, speed: .074, range: .085, attackSeconds: 1.8, behavior: 'elite' },
  jailer: { name: '항구 경비대장', art: 'guard-captain', hp: 315, damage: 16, armor: 5, speed: .067, range: .095, attackSeconds: 1.85, behavior: 'boss' },
} as const satisfies Record<string, EnemyStats>;

export type EnemyId = keyof typeof enemies;
export const enemyFor = (id: EnemyId): EnemyStats => enemies[id];

interface Room {
  name: string;
  brief: string;
  kind: 'combat' | 'treasure' | 'event' | 'rest';
  encounters?: 'entrance' | 'courtyard' | 'gate' | 'square' | 'street' | 'harborEntrance' | 'final';
  gold: number;
}

export const rooms: readonly Room[] = [
  { name: '성 지하 감옥', brief: '철창 사이를 순찰하는 경비대를 뚫고 중정으로 향합니다.', kind: 'combat', encounters: 'entrance', gold: 5 },
  { name: '성 내부 중정', brief: '비 내리는 정원과 회랑을 지나 성문으로 향합니다.', kind: 'combat', encounters: 'courtyard', gold: 8 },
  { name: '성 입구', brief: '열린 성문을 확보하고 카드 보상을 고릅니다.', kind: 'combat', encounters: 'gate', gold: 4 },
  { name: '마을 광장', brief: '분수 너머에서 대기하는 용병대장을 돌파합니다.', kind: 'combat', encounters: 'square', gold: 7 },
  { name: '마을 시가지', brief: '상점과 주점 사이에 경비병과 현상금 사냥꾼이 기다립니다.', kind: 'combat', encounters: 'street', gold: 8 },
  { name: '항구 입구', brief: '창고 사이의 마지막 일반 순찰대를 돌파합니다.', kind: 'combat', encounters: 'harborEntrance', gold: 12 },
  { name: '항구', brief: '항구 경비대장의 두 페이즈를 돌파하고 오른쪽 해적선에 탑승합니다.', kind: 'combat', encounters: 'final', gold: 20 },
];
