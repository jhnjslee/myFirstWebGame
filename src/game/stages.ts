import type { FieldItemId } from './field-items';

export interface Point {
  x: number;
  y: number;
}

export interface BattleView extends Point {
  width: number;
  height: number;
}

export interface Stage {
  id: string;
  number: number;
  name: string;
  width: number;
  height: number;
  duration: number;
  clearReward: number;
  infinite?: boolean;
  bossAt?: number;
  description: string;
  supplies?: readonly (Point & { id: FieldItemId })[];
  ending: { title: string; text: string };
}

export const stages: readonly Stage[] = [
  {
    id: 'meadow', number: 1, name: '안개 너머의 초원', width: 6400, height: 4400, duration: 90, clearReward: 10, infinite: true, bossAt: 64,
    description: '군도에 도착한 선원들이 처음 밟은 땅. 몰려드는 망령을 피하며 새벽까지 버티세요.',
    supplies: [
      { x: 3305, y: 2060, id: 'ration' },
      { x: 3070, y: 2374, id: 'compass' },
      { x: 3355, y: 2448, id: 'powder' },
    ],
    ending: {
      title: '초원에 새벽이 왔다',
      text: '길 잃은 망령들이 새벽 안개 속으로 사라졌다. 선원들은 언덕 위에 붉은 장미 깃발을 꽂고, 여기서 살아 돌아온 첫 항해를 기록했다.',
    },
  },
];

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

