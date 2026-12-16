// Playtest tuning. Distances are world units and durations are seconds.
export const expeditionBalance = {
  step: .05,
  depthWeight: .72,
  floor: { top: .53, bottom: .858 },
  rally: { x: .37, y: .69, drift: .049, separation: .073, cohesion: .29 },
  enemy: { entryGap: .63, entrySpread: .14, population: 1.34, soloPopulation: .78, capBonus: 4, separation: .032, damageScale: .84 },
  party: { intermissionHeal: .24, roomHeal: .18, restHeal: .48, supportDistance: .33 },
  reward: { choices: 3, growthXP: 2, bossGrowthXP: 4, eventAmbush: .45 },
  shop: { price: 7, draw: 5, offers: 4 },
  upgrades: { copies: [2, 3, 4], power: .18, cooldown: .055, trait: .09, link: .08 },
  growth: { xpPerPoint: 2, baseCriticalPower: 1.6 },
  poisonMaxStacks: 3,
  allowRepeatedTraits: false,
} as const;

export const traitTuning = {
  ember: { chance: .44, strength: 5, seconds: 1.8 }, tide: { chance: .48, strength: .38, seconds: 1.1 },
  gale: { chance: 1, strength: .11, seconds: 0 }, storm: { chance: .36, strength: .45, seconds: 0 },
  venom: { chance: .40, strength: 4, seconds: 2.1 }, stone: { chance: .27, strength: 3, seconds: .44 },
  dawn: { chance: .39, strength: .18, seconds: 0 }, dusk: { chance: .39, strength: .24, seconds: 1.05 },
} as const;
