import prisonCorridor from './assets/dungeon-rpg/backgrounds/stage-01/prison-corridor.png';

export interface DungeonScene {
  backdrop: { url: string; width: number; height: number };
  heroSize: number;
  enemySize: number;
  shadow: { width: number; height: number };
}

const defaultScene: DungeonScene = {
  backdrop: { url: prisonCorridor, width: 1672, height: 941 },
  heroSize: .062, enemySize: .058, shadow: { width: .71, height: .14 },
};
const scenes: Readonly<Partial<Record<string, DungeonScene>>> = {
  'prison-corridor': defaultScene,
};

export function dungeonSceneFor(scene?: string) {
  return (scene && scenes[scene]) || defaultScene;
}

// Both sides use the same perspective ramp between the far and near floor tiles.
export function floorSpriteScale(y: number) {
  const depth = Math.max(0, Math.min(1, (y - .505) / (.865 - .505)));
  return .74 + depth * .50;
}
