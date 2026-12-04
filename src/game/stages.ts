import type { FieldItemId } from './field-items';
import type { MiniBossKind } from './enemies';
import { fromStart, stageOneSize } from './stage-one/layout';

export interface Point {
  x: number;
  y: number;
}

export interface BattleView extends Point {
  width: number;
  height: number;
}

export type Biome = 'meadow' | 'shore' | 'woods' | 'fen' | 'ruins';

interface StageInfo {
  id: string;
  number: number;
  name: string;
  width: number;
  height: number;
  clearReward: number;
  description: string;
  supplies?: readonly (Point & { id: FieldItemId })[];
  ending: { title: string; text: string };
}

type SurvivalStage = StageInfo & {
  kind: 'survival';
  biome: Biome;
  duration: number;
  bossAt: number;
  miniBoss: MiniBossKind;
  finalBoss?: 'guard-captain';
};
type BossStage = StageInfo & { kind: 'boss' };
export type Stage = SurvivalStage | BossStage;

const route = {
  kind: 'survival', width: 6400, height: 4400, duration: 90, bossAt: 64, miniBoss: 'boss',
  supplies: [
    { x: 3305, y: 2060, id: 'ration' },
    { x: 3070, y: 2374, id: 'compass' },
    { x: 3355, y: 2448, id: 'powder' },
  ],
} as const;

export const survivalStages: readonly SurvivalStage[] = [
  {
    ...route, id: 'meadow', number: 1, name: '안개 너머의 초원', biome: 'meadow', clearReward: 10, miniBoss: 'jester', finalBoss: 'guard-captain',
    width: stageOneSize, height: stageOneSize,
    supplies: [{ ...fromStart(105, -140), id: 'ration' }, { ...fromStart(-124, 205), id: 'compass' }, { ...fromStart(160, 271), id: 'powder' }],
    description: '안개 너머의 초원을 지나 왕실 해군 요새의 경비대장을 쓰러뜨리세요.',
    ending: {
      title: '초원에 새벽이 왔다',
      text: '경비대장이 쓰러지자 새벽 안개가 걷혔다. 선원들은 언덕 위에 붉은 장미 깃발을 꽂고 첫 항해를 기록했다.',
    },
  },
  {
    ...route, id: 'shore', number: 2, name: '난파선의 해안', biome: 'shore', clearReward: 12,
    description: '물웅덩이와 암초 사이로 난 길을 따라가세요.',
    ending: { title: '물 빠진 해안', text: '부서진 선체 사이에서 선원들은 숲으로 이어지는 길을 찾았다.' },
  },
  {
    ...route, id: 'woods', number: 3, name: '검푸른 침엽수 숲', biome: 'woods', clearReward: 14,
    description: '나무 사이를 비집고 달려 숲에 머무는 망령을 따돌리세요.',
    ending: { title: '나뭇가지 너머', text: '숲이 끝나자 푸른 불빛이 떠다니는 늪이 모습을 드러냈다.' },
  },
  {
    ...route, id: 'fen', number: 4, name: '등불이 잠든 늪', biome: 'fen', clearReward: 16,
    description: '깊은 물을 피해서 마른 땅을 따라 생존하세요.',
    ending: { title: '늪에 남겨진 등불', text: '선원들은 꺼져 가는 등불을 지나 무너진 요새에 닿았다.' },
  },
  {
    ...route, id: 'ruins', number: 5, name: '무너진 망루', biome: 'ruins', clearReward: 18,
    description: '낡은 돌벽 사이로 몰려오는 망령을 따돌리세요.',
    ending: { title: '다섯 항로의 봉인', text: '마지막 망령이 쓰러지자 망루 아래 석문에 장미 문장이 떠올랐다.' },
  },
];

export const bossStage: BossStage = {
  kind: 'boss', id: 'vault', number: 6, name: '가라앉은 봉인의 방', width: 1040, height: 760, clearReward: 45,
  description: '석문 안에서 심해의 문지기가 기다립니다.',
  supplies: [{ id: 'ration', x: 220, y: 575 }, { id: 'ration', x: 820, y: 185 }],
  ending: { title: '봉인 아래의 항로', text: '문지기가 무릎을 꿇자 석실 바닥의 장미가 갈라졌다. 그 틈 아래로 새 항로가 이어졌다.' },
};

export const stages: readonly Stage[] = [...survivalStages, bossStage];

export function stageUnlocked(stage: Stage, cleared: readonly string[]) {
  return survivalStages.every((earlier) => earlier.number >= stage.number || cleared.includes(earlier.id));
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

