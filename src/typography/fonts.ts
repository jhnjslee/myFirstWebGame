export const galmuriWeights = [400, 700] as const;

export function nearestGalmuriWeight(requested: number) {
  return requested <= 550 ? 400 : 700;
}
