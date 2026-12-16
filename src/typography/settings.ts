export const groups = { title: '제목', menu: '메뉴', body: '본문', numbers: '전투 숫자' } as const;
export type Group = keyof typeof groups;

export const colors = {
  title: '#FFE1A8', heading: '#FFE1A8', active: '#F4CE73', inactive: '#C1A782', body: '#F0D9B5',
  caption: '#C1A782', damage: '#F2E8D5', critical: '#FFBD58', warning: '#D05B50', heal: '#7EBD83',
  paperTitle: '#503522', paperBody: '#5C402B', paperCaption: '#79583A', paperEmphasis: '#963226',
};
export type Color = keyof typeof colors;

function role(label: string, group: Group, size: number, compact: number, weight: number, spacing: number,
  leading: number, color: Color, selectors: string) {
  return { label, group, size, compact, weight, spacing, leading, color, selectors };
}

export const roles = {
  body: role('일반 설명', 'body', 15, 14, 400, 0, 1.6, 'body',
    '#pages, #masthead, .raid-shell, .expedition-hub, .pirate-tooltip, p, li, .menu-copy, .upgrade-effect, .exp-reading p, .voy-route-detail p, .voy-journal-content p'),
  caption: role('보조 설명', 'body', 13, 12, 400, 0, 1.5, 'caption',
    '.exp-slot, .voy-slot, .exp-combination-labels, .exp-card-gallery .raid-game-card strong, small, figcaption, .keyboard-hint, .detail-role, .overlay-subtitle, .exp-notice, .exp-muted, .battle-map-legend, .exp-reading span, .voy-status, .voy-muted, .exp-title small, .exp-roster-copy small, .exp-crew-header small'),
  menu: role('메뉴 버튼', 'menu', 16, 15, 400, 0, 1.3, 'active',
    'button:not(.exp-slot):not(.voy-slot), select, .facility-guide-name, .title-touch'),
  tab: role('탭 메뉴', 'menu', 15, 14, 400, 0, 1.3, 'active',
    '[role=tab], .shop-tabs button, .exp-tabs button, .exp-hud-tools button, .combat-actions button, .voy-hud nav button, .voy-journal .voy-side button'),
  stat: role('능력치 항목', 'body', 13, 12, 400, 0, 1.4, 'body',
    '.stat-grid dt, .exp-stats span, .equipment-stats, .combat-header, .exp-chip, .voy-facts dt'),
  value: role('능력치 수치', 'body', 15, 14, 400, 0, 1.4, 'active',
    '.stat-grid dd, .exp-stats strong, .exp-chip b, .exp-hp-text, #hud-time, #wallet, .volume-value, .shop-cost, .voy-facts dd, .voy-seals'),
  item: role('아이템 이름', 'title', 16, 15, 700, 0, 1.3, 'heading',
    '.equipment-info strong:first-child, .equipment-slot strong, .equipment-set-heading strong, .shop-card strong:first-child'),
  skill: role('스킬 이름', 'title', 17, 16, 700, 0, 1.3, 'heading',
    '.raid-game-card:not(.exp-card-gallery *) strong, .upgrade-heading strong, .exp-reading strong, .loadout strong, .exp-pick h3, .voy-slot strong, .voy-card-pick h3, .voy-vault-detail h2, .voy-trade-detail h2'),
  character: role('캐릭터 이름', 'title', 18, 16, 700, 0, 1.3, 'heading',
    '.sailor-card .card-text, .detail-heading h2, .exp-crew-header h2, .exp-recruits strong, .voy-crew-list strong, .voy-hero-art h2'),
  heading: role('화면 제목', 'title', 26, 22, 700, 0, 1.3, 'heading',
    'h1, .menu-page > h2, .credits-panel h2, .exp-title h1, .voy-hud > h1'),
  section: role('섹션 제목', 'title', 19, 18, 700, 0, 1.3, 'heading',
    'h2:not(.exp-crew-header h2), h3, .exp-context-body h3, .exp-branch h3'),
  stage: role('스테이지 이름', 'title', 24, 20, 700, 0, 1.3, 'heading',
    '#lobby-stage, .lobby-stage, #dungeon-room, #stage-region, .exp-rooms strong, .voy-route-detail > h2, .voy-resume strong'),
  popup: role('팝업 제목', 'title', 22, 20, 700, 0, 1.3, 'heading',
    '.overlay-title, .exp-dialog h2, .exp-utility h2, .battle-map-heading h2, .voy-confirm h2'),
  title: role('메인 타이틀', 'title', 48, 36, 700, 0, 1.25, 'title',
    '[data-typography-role=title]'),
  boss: role('보스 타이틀', 'title', 36, 28, 700, 0, 1.25, 'heading',
    '[data-typography-role=boss], .dungeon-wave-enemy[data-rank=boss] .dungeon-enemy-vitals strong'),
  hud: role('전투 HUD', 'body', 14, 12, 400, 0, 1.3, 'body',
    '.exp-roster-copy strong, .exp-hp-text, #combat-hud, #hud-time, #stage-metrics, .dungeon-enemy-vitals, .exp-chip, .exp-progress, .exp-unit-status'),
  damage: role('일반 데미지', 'numbers', 20, 18, 700, 0, 1.2, 'damage', '.raid-damage-pop'),
  critical: role('치명타', 'numbers', 28, 24, 700, 0, 1.2, 'critical', '.raid-damage-pop[data-tone=critical]'),
} as const;
export type Role = keyof typeof roles;
export const roleIds = Object.keys(roles) as Role[];
export const groupIds = Object.keys(groups) as Group[];
export const colorIds = Object.keys(colors) as Color[];

export interface RoleSettings { size: number; spacing: number; leading: number }
export interface Settings {
  enabled: boolean;
  weights: Record<Group, number>;
  scale: number;
  shadow: boolean;
  shadowStrength: number;
  outline: boolean;
  outlineWidth: number;
  roles: Record<Role, RoleSettings>;
  colors: Record<Color, string>;
}

export const studioKey = 'crimson-rose-crew.typography.v1';

export function defaults(): Settings {
  return {
    enabled: true,
    weights: { title: 0, menu: 0, body: 0, numbers: 0 }, scale: 1, shadow: false, shadowStrength: 1,
    outline: true, outlineWidth: 1,
    roles: Object.fromEntries(roleIds.map((id) => {
      const { size, spacing, leading } = roles[id];
      return [id, { size, spacing, leading }];
    })) as Settings['roles'],
    colors: { ...colors },
  };
}

const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
const bounded = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
const flag = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;

export function normalizeSettings(value: unknown): Settings {
  const source = record(value);
  const result = defaults();
  result.enabled = flag(source.enabled, result.enabled);
  result.scale = bounded(source.scale, result.scale, .65, 1.5);
  result.shadow = flag(source.shadow, result.shadow);
  result.outline = flag(source.outline, result.outline);
  result.shadowStrength = bounded(source.shadowStrength, result.shadowStrength, 0, 8);
  result.outlineWidth = bounded(source.outlineWidth, result.outlineWidth, 0, 2);
  for (const group of groupIds) {
    const weight = record(source.weights)[group];
    result.weights[group] = weight === 400 || weight === 700 ? weight : 0;
  }
  for (const id of roleIds) {
    const role = result.roles[id];
    const entry = record(record(source.roles)[id]);
    role.size = Math.round(bounded(entry.size, role.size, 8, 72));
    role.spacing = bounded(entry.spacing, role.spacing, -1, 5);
    role.leading = bounded(entry.leading, role.leading, 1, 2.4);
  }
  for (const key of colorIds) {
    const color = record(source.colors)[key];
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) result.colors[key] = color;
  }
  return result;
}
