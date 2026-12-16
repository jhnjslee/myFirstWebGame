import { setTypographyPreview } from '../typography';
import { nearestGalmuriWeight } from './fonts';
import { colorIds, roleIds, roles, type Role, type Settings } from './settings';

const active = 'html[data-typography-preview]';
const studioExclusion = ':not(:where(#typography-studio, #typography-studio *))';
const scope = `:is(#pages, #pages *, #masthead, #masthead *, .landscape-hint, .landscape-hint *, .pirate-tooltip)${studioExclusion}`;
const order: Role[] = ['body', 'heading', ...roleIds.filter((role) => role !== 'body' && role !== 'heading')];

function scoped(selectors: string) {
  return selectors.split(',').map((selector) => selector.trim()).map((selector) => {
    if (selector === '#pages' || selector.startsWith('#pages ')) return `${selector}${studioExclusion}`;
    if (selector === '#masthead' || selector.startsWith('#masthead ')) return `${selector}${studioExclusion}`;
    if (selector === '.pirate-tooltip' || selector.startsWith('.pirate-tooltip ')) return `${selector}${studioExclusion}`;
    if (selector === '.landscape-hint' || selector.startsWith('.landscape-hint ')) return `${selector}${studioExclusion}`;
    if (selector === '#wallet' || selector.startsWith('#wallet ')) return `#masthead ${selector}${studioExclusion}`;
    return `#pages ${selector}${studioExclusion}`;
  }).join(', ');
}

const rules = order.map((id) => {
  const prefix = `--type-${id}`;
  const specimen = `#typography-studio [data-type-sample=${id}]`;
  return `
  ${active} :is(${scoped(roles[id].selectors)}), ${specimen} {
    font-family: var(--font) !important;
    font-size: var(${prefix}-size) !important;
    font-weight: var(${prefix}-weight) !important;
    letter-spacing: var(${prefix}-spacing) !important;
    line-height: var(${prefix}-leading) !important;
    color: var(--pirate-type-color-${roles[id].color}, var(${prefix}-color)) !important;
    text-shadow: var(--${prefix}-shadow) !important;
    -webkit-text-stroke: var(${prefix}-outline) #150e0d !important;
    paint-order: stroke fill;
    font-synthesis: none;
  }`;
}).join('');

export function createTypographyPreview() {
  const html = document.documentElement;
  const style = document.createElement('style');
  style.textContent = `${active} ${scope} {
      font-family: var(--font) !important;
      font-synthesis: none !important;
      text-shadow: none !important;
    }
    ${rules}
    ${active} #pages :is(button:disabled, select:disabled, [aria-disabled=true])${studioExclusion} { color: var(--pirate-type-color-inactive, var(--type-color-inactive)) !important; }
    ${active} #pages :is([role=alert], .raid-damage-pop[data-tone=party])${studioExclusion}, #typography-studio [data-tone=warning] { color: var(--type-color-warning) !important; }
    ${active} #pages .raid-damage-pop[data-tone=heal]${studioExclusion}, #typography-studio [data-tone=heal] { color: var(--type-color-heal) !important; }
    ${active} #pages :is(.exp-title h1, #dungeon-room, .facility-guide-name, .exp-roster-copy strong)${studioExclusion} { overflow-wrap: anywhere; }
    ${active} #pages :is(.raid-damage-pop, .exp-title h1, #dungeon-room, #hud-time)${studioExclusion} { font-variant-numeric: tabular-nums; }
    ${active} #pages :is([data-rarity] .equipment-rank, [data-rarity] .item-set-name, .equipment-slot[data-rarity] strong)${studioExclusion} { color: var(--rarity) !important; }
    @media (max-width: 640px), (max-height: 480px) {
      ${order.map((id) => `${active} :is(${scoped(roles[id].selectors)}) { font-size: var(--type-${id}-compact) !important; }`).join('\n')}
      ${order.map((id) => `#typography-studio [data-type-sample=${id}] { font-size: var(--type-${id}-compact) !important; }`).join('\n')}
    }`;
  document.head.append(style);
  function apply(settings: Settings) {
    const css = html.style;
    html.toggleAttribute('data-typography-preview', settings.enabled);
    for (const id of colorIds) {
      css.setProperty(`--type-color-${id}`, settings.colors[id]);
      css.setProperty(`--pirate-type-color-${id}`, settings.colors[id]);
    }
    for (const id of roleIds) {
      const spec = roles[id];
      const weight = nearestGalmuriWeight(settings.weights[spec.group] || spec.weight);
      const { size, spacing, leading } = settings.roles[id];
      const numeric = spec.group === 'numbers';
      const shadow = settings.shadow && spec.group === 'title' && settings.shadowStrength > 0
        ? `0 1px ${settings.shadowStrength}px #160d0c` : 'none';
      const prefix = `--type-${id}`;
      css.setProperty(`${prefix}-compact`, `${Math.round(size * settings.scale * spec.compact / spec.size)}px`);
      css.setProperty(`${prefix}-size`, `${Math.round(size * settings.scale)}px`);
      css.setProperty(`${prefix}-weight`, String(weight));
      css.setProperty(`${prefix}-spacing`, `${spacing}px`);
      css.setProperty(`${prefix}-leading`, String(leading));
      css.setProperty(`${prefix}-color`, settings.colors[spec.color]);
      css.setProperty(`${prefix}-shadow`, shadow);
      css.setProperty(`${prefix}-outline`, `${settings.outline && numeric ? settings.outlineWidth : 0}px`);
    }
    const canvas = (id: 'caption' | 'stage') => {
      const spec = roles[id];
      const weight = nearestGalmuriWeight(settings.weights[spec.group] || spec.weight);
      return { weight, scale: settings.scale * settings.roles[id].size / spec.size, spacing: settings.roles[id].spacing,
        color: settings.colors[spec.color], shadow: settings.shadow ? settings.shadowStrength : 0,
        outline: settings.outline ? settings.outlineWidth : 0 };
    };
    setTypographyPreview(settings.enabled ? { caption: canvas('caption'), stage: canvas('stage') } : undefined);
  }

  return { apply };
}

let sharedPreview: ReturnType<typeof createTypographyPreview> | undefined;
export function getTypographyPreview() {
  return sharedPreview ??= createTypographyPreview();
}
