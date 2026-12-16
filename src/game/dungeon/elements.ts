// Shared colors for the existing dungeon effect and icon assets.
export const elements = {
  fire: { color: '#ffab76' },
  water: { color: '#8bd5ff' },
  wind: { color: '#aee6b7' },
  lightning: { color: '#ffdb72' },
  earth: { color: '#e2b587' },
  shadow: { color: '#d4adf5' },
} as const;

export type Element = keyof typeof elements;
