import prisonCorridor from './assets/dungeon-rpg/backgrounds/stage-01/prison-corridor.png';

interface GroundSlot {
  x: number;
  y: number;
  size: number;
}

type FormationSlots = readonly [GroundSlot, GroundSlot, GroundSlot, GroundSlot];

export interface DungeonScene {
  backdrop?: { url: string; width: number; height: number };
  party: FormationSlots;
  enemy: FormationSlots;
  boss: GroundSlot;
  shadow: { width: number; height: number };
}

const defaultScene: DungeonScene = {
  party: [
    { x: .33, y: .64, size: .105 },
    { x: .39, y: .83, size: .118 },
    { x: .18, y: .57, size: .089 },
    { x: .21, y: .75, size: .098 },
  ],
  enemy: [
    { x: .67, y: .64, size: .105 },
    { x: .61, y: .83, size: .118 },
    { x: .82, y: .57, size: .089 },
    { x: .79, y: .75, size: .098 },
  ],
  boss: { x: .64, y: .74, size: .156 },
  shadow: { width: .66, height: .15 },
};

const scenes: Readonly<Partial<Record<string, DungeonScene>>> = {
  'prison-corridor': {
    backdrop: { url: prisonCorridor, width: 1672, height: 941 },
    party: [
      { x: .318, y: .622, size: .114 },
      { x: .404, y: .81, size: .141 },
      { x: .153, y: .594, size: .093 },
      { x: .205, y: .75, size: .118 },
    ],
    enemy: [
      { x: .694, y: .613, size: .114 },
      { x: .615, y: .802, size: .141 },
      { x: .842, y: .577, size: .093 },
      { x: .795, y: .77, size: .118 },
    ],
    boss: { x: .645, y: .74, size: .171 },
    shadow: { width: .62, height: .14 },
  },
};

export function dungeonSceneFor(scene?: string) {
  return (scene && scenes[scene]) || defaultScene;
}
