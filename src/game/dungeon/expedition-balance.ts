// Playtest tuning. Distances are world units and durations are seconds.
export const expeditionBalance = {
  step: .05,
  depthWeight: .72,
  floor: { top: .53, bottom: .858 },
  rally: { x: .37, y: .69, separation: .104, cohesion: .28 },
  movement: { accelerationSeconds: .16, steeringSeconds: .24, depthPace: .57, targetHold: .09, separationRate: .54, drift: .017, marchPace: .57, pursuePace: .69, meetLeadSeconds: .32 },
  enemy: { entryGap: .43, entrySpread: .15, trailingGap: .24, approachPace: 1.42, population: [0, .70, .88, 1.09, 1.24],
    capBonus: 4, separation: .065, healthScale: [1.13, 1.13, 1.21, 1.30, 1.39], damageScale: [.94, .94, 1.06, 1.16, 1.22], aimLead: .56 },
  camera: { walkLeft: .28, walkRight: .54, fightLeft: .21, fightRight: .76, contactDistance: .31, easeSeconds: .45, backdropPace: .44 },
  party: { intermissionHeal: .24, roomHeal: .18, restHeal: .48, supportDistance: .33 },
  reward: { choices: 6, ordinaryPicks: 1, bossPicks: 3, growthXP: 2, bossGrowthXP: 4, eventAmbush: .45 },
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
