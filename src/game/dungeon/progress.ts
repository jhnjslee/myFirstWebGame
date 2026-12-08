import { boardSize, cardIds, recipeIds, type Board, type RecipeId } from './cards';
import { crewIds, type CrewId } from './chapter';
import { defaultFormation, type Formation } from './formation';

export interface Preset { name: string; board: Board }
export interface DungeonProgress {
  discovered: RecipeId[];
  favorites: Partial<Record<CrewId, RecipeId[]>>;
  presets: Partial<Record<CrewId, Preset[]>>;
  formation: Formation;
  cleared: boolean;
}

export const favoriteLimit = 4;
export const presetLimit = 3;
export const freshProgress = (): DungeonProgress => ({ discovered: [], favorites: {}, presets: {}, formation: [...defaultFormation], cleared: false });

export function normalizeProgress(value: unknown): DungeonProgress {
  const saved = value as Partial<DungeonProgress> | null;
  const progress = freshProgress();
  if (Array.isArray(saved?.discovered)) progress.discovered = recipeIds.filter((id) => saved.discovered!.includes(id));
  progress.cleared = saved?.cleared === true;
  if (Array.isArray(saved?.formation)) {
    const legacy = saved.formation.length === 4;
    const slots = legacy ? [saved.formation[0], saved.formation[1], null, null, saved.formation[2], saved.formation[3]] : saved.formation;
    const seen = new Set<CrewId>();
    const formation = defaultFormation.map((_, slot) => {
      const crew = slots[slot];
      if (!crew || !crewIds.includes(crew) || seen.has(crew)) return null;
      seen.add(crew);
      return crew;
    }) as Formation;
    if (seen.size) progress.formation = formation;
  }
  for (const crew of crewIds) {
    const favorites = saved?.favorites?.[crew];
    if (Array.isArray(favorites)) progress.favorites[crew] = [...new Set(favorites)].filter((id) => progress.discovered.includes(id)).slice(0, favoriteLimit);
    const presets = saved?.presets?.[crew];
    if (!Array.isArray(presets)) continue;
    progress.presets[crew] = presets.filter((preset) => preset && typeof preset.name === 'string'
      && Array.isArray(preset.board) && preset.board.length === boardSize
      && preset.board.every((card) => card === null || cardIds.includes(card)))
      .slice(0, presetLimit).map(({ name, board }) => ({ name: name.slice(0, 24), board }));
  }
  return progress;
}

export const dungeonSaveKey = 'crimson-rose-crew.element-dungeon.v1';
let memory = freshProgress();
let memoryOnly = false;

export function readDungeonProgress() {
  if (memoryOnly) return memory;
  try {
    const saved = localStorage.getItem(dungeonSaveKey);
    return saved ? normalizeProgress(JSON.parse(saved)) : freshProgress();
  } catch (error) {
    if (!(error instanceof SyntaxError)) memoryOnly = true;
    return memory;
  }
}

export function updateDungeonProgress(change: (progress: DungeonProgress) => void): Promise<DungeonProgress> {
  const save = () => {
    const progress = readDungeonProgress();
    change(progress);
    memory = progress;
    if (!memoryOnly) {
      try {
        localStorage.setItem(dungeonSaveKey, JSON.stringify(progress));
      } catch {
        memoryOnly = true;
      }
    }
    return progress;
  };
  return navigator.locks ? navigator.locks.request(dungeonSaveKey, save) : Promise.resolve(save());
}
