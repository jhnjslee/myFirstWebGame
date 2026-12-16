const images = import.meta.glob<string>('./assets/godot/backgrounds/chapter_01/stage_*.png',
  { eager: true, query: '?url', import: 'default' });

export interface DungeonScene {
  backdrop: { url: string; width: number; height: number };
  floor: { far: number; near: number };
  heroSize: number;
  enemySize: number;
  shadow: { width: number; height: number };
  cinema?: { theme: string; lights: readonly (readonly [number, number])[] };
  weather: 'interior' | 'rain';
}

const files = [
  ['prison', .749, .883], ['courtyard', .74, .88], ['castle_gate', .75, .91], ['town_square', .73, .90],
  ['town_street', .75, .89], ['harbor_entrance', .73, .89], ['harbor', .72, .89],
] as const;

export const chapterScenes: readonly DungeonScene[] = files.map(([file, far, near], index) => ({
  backdrop: { url: images[`./assets/godot/backgrounds/chapter_01/stage_0${index + 1}_${file}.png`], width: 2172, height: 724 },
  floor: { far, near },
  cinema: file === 'prison' ? { theme: 'prison', lights: [
    [.109,.48], [.283,.395], [.502,.393], [.756,.395], [.805,.25],
  ] } : undefined,
  heroSize: .082, enemySize: .066, shadow: { width: .71, height: .14 },
  weather: index === 0 ? 'interior' : 'rain',
}));

export function dungeonSceneFor(stage: number) {
  return chapterScenes[stage] ?? chapterScenes[0];
}

export function floorSpriteScale(y: number) {
  const depth = Math.max(0, Math.min(1, (y - .505) / (.865 - .505)));
  return .84 + depth * .29;
}
