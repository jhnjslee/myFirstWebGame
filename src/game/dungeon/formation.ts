import type { Row } from './cards';
import type { CrewId } from './chapter';

export const slotsPerRow = 4;
export const formationSlots = slotsPerRow * 2;
export type Formation = (CrewId | null)[];
export interface FieldPoint { x: number; y: number }

export const rows = ['front', 'back'] as const;
export const rowAt = (slot: number): Row => slot < slotsPerRow ? 'front' : 'back';
export const defaultFormation: Formation = ['captain', 'giant', null, null, 'wanderer', 'diva', null, null];

export function formationPositions(party: readonly { slot: number }[]) {
  const positions = new Map<number, FieldPoint>();
  for (const row of rows) {
    const members = party.filter(({ slot }) => rowAt(slot) === row).sort((a, b) => a.slot - b.slot);
    const stride = Math.min(.095, .31 / Math.max(1, members.length - 1));
    members.forEach(({ slot }, index) => {
      const signedOffset = (index - (members.length - 1) / 2) * stride;
      positions.set(slot, { x: (row === 'front' ? .334 : .176) + signedOffset * .19, y: .676 + signedOffset });
    });
  }
  return positions;
}

export function placeCrew(formation: Formation, slot: number, crew: CrewId | null) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= formationSlots) return;
  const from = crew ? formation.indexOf(crew) : -1;
  if (from >= 0) formation[from] = formation[slot];
  formation[slot] = crew;
}
