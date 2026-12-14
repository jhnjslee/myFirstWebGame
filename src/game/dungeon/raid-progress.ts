import { skillIds, type RaidSkill } from './raid-board';

const key = 'crimson-rose-crew.raid-dungeon.v1';
interface RaidProgress { discovered: RaidSkill[]; favorites: RaidSkill[]; cleared: boolean }
let memory: RaidProgress = { discovered: [], favorites: [], cleared: false };

export function readRaidProgress(): RaidProgress {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<RaidProgress> | null;
    if (stored) return {
      discovered: skillIds.filter((id) => stored.discovered?.includes(id)),
      favorites: skillIds.filter((id) => stored.favorites?.includes(id)),
      cleared: stored.cleared === true,
    };
  } catch { /* An unavailable or invalid save uses the current session. */ }
  return memory;
}

export function saveRaidProgress(revealed: readonly RaidSkill[], cleared = false, favorite?: RaidSkill) {
  const next = readRaidProgress();
  next.discovered = [...new Set([...next.discovered, ...revealed])];
  next.cleared ||= cleared;
  if (favorite) {
    next.favorites = next.favorites.includes(favorite) ? next.favorites.filter((id) => id !== favorite) : [...next.favorites, favorite];
  }
  memory = next;
  try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Continue with the session copy. */ }
  return next;
}
