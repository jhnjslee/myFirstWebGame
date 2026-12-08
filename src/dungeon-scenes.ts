import prisonCorridor from './assets/dungeon-rpg/backgrounds/stage-01/prison-corridor.png';

export interface DungeonScene {
  backdrop: { url: string; width: number; height: number };
  heroSize: number;
  enemySize: number;
  shadow: { width: number; height: number };
}

const defaultScene: DungeonScene = {
  backdrop: { url: prisonCorridor, width: 1672, height: 941 },
  heroSize: .052, enemySize: .045, shadow: { width: .64, height: .14 },
};
const scenes: Readonly<Partial<Record<string, DungeonScene>>> = {
  'prison-corridor': defaultScene,
};

export function dungeonSceneFor(scene?: string) {
  return (scene && scenes[scene]) || defaultScene;
}
