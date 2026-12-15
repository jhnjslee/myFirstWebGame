export const vfxRanges = {
  actorScale: { label: '캐릭터 크기', value: 1.5, min: 1.5, max: 2, step: .05 },
  cameraZoom: { label: '카메라 확대', value: 1, min: .8, max: 1.25, step: .05 },
  effectScale: { label: '이펙트 크기', value: 1, min: .5, max: 1.8, step: .05 },
  animationSpeed: { label: '애니메이션 속도', value: 1, min: .35, max: 2, step: .05 },
  particleLifeMs: { label: '파티클 수명 (ms)', value: 480, min: 100, max: 1100, step: 20 },
  particleCount: { label: '파티클 개수', value: 11, min: 0, max: 28, step: 1 },
  hitStopMs: { label: '히트스톱 (ms)', value: 62, min: 0, max: 135, step: 1 },
  knockbackPx: { label: '넉백 거리 (px)', value: 9, min: 0, max: 24, step: 1 },
  shakePx: { label: '화면 흔들림 (px)', value: 5, min: 0, max: 12, step: 1 },
} as const;

export type VfxSetting = keyof typeof vfxRanges;
export type DungeonVfxSettings = Record<VfxSetting, number>;
export const vfxSettingKeys = Object.keys(vfxRanges) as VfxSetting[];

export function vfxValue(key: VfxSetting, value: unknown) {
  const range = vfxRanges[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) return range.value;
  return Math.max(range.min, Math.min(range.max, value));
}

export const defaultDungeonVfx = Object.fromEntries(vfxSettingKeys.map((key) => [key, vfxRanges[key].value])) as DungeonVfxSettings;
export const vfxPartyScreenX = .33;
