import { vfxValue } from './dungeon-vfx-settings';

export const dungeonFeel = {
  deckOpenMs: 260, cardMs: 180, returnMs: 220, resultMs: 380,
};

export const defaultDungeonFeel = { ui: 65, combat: 70, ambient: 14, effects: 80, shake: true, actorScale: vfxValue('actorScale', undefined), cameraZoom: vfxValue('cameraZoom', undefined) };
export type DungeonFeelSettings = typeof defaultDungeonFeel;
const key = 'crimson-rose-crew.dungeon-feel.v1';

export function readDungeonFeel(): DungeonFeelSettings {
  let saved: Partial<DungeonFeelSettings> = {};
  try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}; } catch { /* Start with default values. */ }
  const values = { ...defaultDungeonFeel };
  for (const name of ['ui', 'combat', 'ambient', 'effects'] as const) {
    const value = saved[name];
    if (typeof value === 'number' && Number.isFinite(value)) values[name] = Math.min(100, Math.max(0, value));
  }
  values.actorScale = vfxValue('actorScale', saved.actorScale);
  values.cameraZoom = vfxValue('cameraZoom', saved.cameraZoom);
  if (typeof saved.shake === 'boolean') values.shake = saved.shake;
  return values;
}

export function saveDungeonFeel(settings: DungeonFeelSettings) {
  try { localStorage.setItem(key, JSON.stringify(settings)); } catch { /* Use the current session settings. */ }
}
