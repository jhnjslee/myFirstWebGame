export const deck = { width: 15, front: 26, taper: 15, forecastle: 21, bowHeight: 1.4, rear: -13, landing: -7, rise: 1.8, run: 3, steps: 9, stairX: 5, stairWidth: 2.6 };
export const sites = {
  armory: [-5.3,0,9.65], market: [5.3,0,9.65], quarters: [-5.3,0,14.4],
  training: [5.2,0,14.2], main: [0,0,12.7], fore: [-3.8,0,18.4],
  hatch: [3.5,0,17.8], anchor: [7.78,0,5.6], coils: [5.9,0,5],
} satisfies Record<string, [number,number,number]>;
export const start = {x:0,z:3.72};
export const radius=(z:number)=>deck.width/2*(1-Math.pow(Math.max(0,z-deck.taper)/(deck.front-deck.taper),2.3));
