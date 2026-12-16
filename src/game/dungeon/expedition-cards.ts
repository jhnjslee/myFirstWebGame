import type { CrewId } from './chapter';
import type { Element } from './elements';
import { traitTuning } from './expedition-balance';

export type Weapon = 'blade' | 'gun' | 'anchor' | 'cannon' | 'element' | 'summon' | 'medicine';
export type Cast = 'melee' | 'bolt' | 'area' | 'summon' | 'heal' | 'shield' | 'buff';
type Art = 'sword' | 'pistol' | 'hammer' | 'cannon' | 'aim' | 'spark' | 'shield' | 'cross' | 'link' | 'wheel' | 'totem' | 'heart';
type Card = { name: string; art: Art; detail: string };
export type BaseCard = Card & { kind: 'base'; crew: CrewId; weapon: Weapon; cast: Cast; power: number; reach: number; cooldown: number; radius: number; element?: Element };
export type LinkCard = Card & { kind: 'link'; weapons: readonly Weapon[]; mode: 'repeat' | 'multishot' | 'wide' | 'pierce' | 'shock' | 'bounce' | 'explode' | 'track' | 'push' | 'duration'; power: number; result: string };
export type TraitCard = Card & { kind: 'trait'; element: Element };

const base = (crew: CrewId, name: string, weapon: Weapon, cast: Cast, power: number, reach: number, cooldown: number,
  radius: number, art: Art, detail: string, element?: Element): BaseCard => ({ kind: 'base', crew, name, weapon, cast, power, reach, cooldown, radius, art, detail, element });
const link = (name: string, mode: LinkCard['mode'], weapons: readonly Weapon[], power: number, result: string, detail: string): LinkCard =>
  ({ kind: 'link', art: 'link', name, mode, weapons, power, result, detail });
const trait = (name: string, art: Art, element: Element, detail: string): TraitCard => ({ kind: 'trait', name, art, element, detail });

export const baseCards = {
  slash: base('captain', '베기', 'blade', 'melee', 23, .16, .66, 0, 'sword', '가까운 적을 빠르게 벱니다.'),
  lunge: base('captain', '찌르기', 'blade', 'melee', 26, .21, .82, 0, 'sword', '정면으로 깊게 찌릅니다.'),
  cleave: base('captain', '내려찍기', 'blade', 'area', 32, .18, 1.24, .067, 'hammer', '검을 크게 내려 적과 주변을 타격합니다.'),
  rise: base('captain', '올려베기', 'blade', 'melee', 24, .17, .76, 0, 'sword', '아래에서 위로 베어 올립니다.'),
  sweep: base('captain', '횡베기', 'blade', 'area', 20, .17, .96, .10, 'sword', '전방의 적을 넓게 휩씁니다.'),
  shot: base('captain', '전방 사격', 'gun', 'bolt', 25, .49, 1.00, 0, 'pistol', '가까운 표적에게 탄환을 발사합니다.'),
  aim: base('captain', '정밀 사격', 'gun', 'bolt', 37, .61, 1.52, 0, 'aim', '먼 적에게 강한 탄환을 발사합니다.'),
  closeShot: base('captain', '근접 사격', 'gun', 'bolt', 33, .26, .95, 0, 'pistol', '근거리에서 화력을 집중합니다.'),
  anchor: base('giant', '닻 강타', 'anchor', 'area', 31, .182, 1.04, .105, 'hammer', '묵직한 닻으로 적 무리를 타격합니다.'),
  cannon: base('giant', '대포 포격', 'cannon', 'bolt', 33, .54, 1.56, .109, 'cannon', '포탄이 표적과 주변에서 폭발합니다.', 'fire'),
  hook: base('giant', '닻 밀치기', 'anchor', 'area', 25, .16, .89, .12, 'hammer', '큰 닻을 휘둘러 전방을 막습니다.', 'earth'),
  water: base('wanderer', '물 화살', 'element', 'bolt', 25, .43, .84, 0, 'totem', '물을 모아 표적에게 날립니다.', 'water'),
  fireOrb: base('wanderer', '화염 구슬', 'element', 'bolt', 29, .45, 1.17, .072, 'spark', '표적 근처에서 불꽃이 퍼집니다.', 'fire'),
  spirit: base('wanderer', '물 정령', 'summon', 'summon', 12, .45, 1.76, .125, 'totem', '표적 주변에 정령을 소환해 반복 공격합니다.', 'water'),
  ward: base('diva', '보호막', 'medicine', 'shield', 22, .33, 1.25, 0, 'shield', '피해가 집중된 아군에게 보호막을 부여합니다.'),
  remedy: base('diva', '회복약', 'medicine', 'heal', 24, .33, 1.48, 0, 'heart', '체력이 낮은 아군을 회복합니다.'),
  rally: base('diva', '기운 북돋기', 'medicine', 'buff', 16, .33, 1.61, 0, 'cross', '근처 아군의 피해량을 잠시 높입니다.', 'wind'),
  toxin: base('diva', '독병 투척', 'element', 'bolt', 18, .38, 1.18, .07, 'totem', '병을 던져 뭉친 적을 공격합니다.', 'shadow'),
};

export const linkCards = {
  repeat: link('연속 공격', 'repeat', ['blade', 'anchor'], .68, '연속 {base}', '공격을 두 번 나누어 발동합니다.'),
  multishot: link('다중 발사', 'multishot', ['gun', 'cannon'], .58, '삼연발 {base}', '최대 세 대상에 발사합니다.'),
  wide: link('범위 확장', 'wide', ['blade', 'anchor', 'cannon', 'element', 'summon'], .091, '광역 {base}', '공격이 표적 주변까지 닿습니다.'),
  pierce: link('관통', 'pierce', ['blade', 'gun', 'element'], 1, '관통 {base}', '표적의 뒤쪽에 있는 적도 타격합니다.'),
  shock: link('충격파', 'shock', ['blade', 'anchor', 'cannon'], .115, '지면 강타', '공격이 충격파를 일으킵니다.'),
  bounce: link('도탄', 'bounce', ['gun', 'element'], .68, '튕기는 {base}', '첫 표적에서 주변 적 하나로 튕깁니다.'),
  explode: link('폭발', 'explode', ['gun', 'cannon', 'element'], .135, '폭발 {base}', '표적 부근에 폭발 피해를 입힙니다.'),
  track: link('추적', 'track', ['gun', 'cannon', 'element'], .14, '추적 {base}', '탄환이 사라진 표적을 대신할 적을 추적합니다.'),
  push: link('밀쳐내기', 'push', ['blade', 'anchor', 'cannon'], .065, '격퇴 {base}', '피격된 적을 오른쪽으로 밀어냅니다.'),
  duration: link('지속 연장', 'duration', ['summon', 'medicine'], 1.6, '지속 {base}', '정령과 강화 시간이 늘고 회복·보호 효과가 커집니다.'),
};

export const traitCards = {
  ember: trait('불의 기운', 'spark', 'fire', '공격 시 화상을 적용할 수 있습니다.'),
  tide: trait('물의 기운', 'totem', 'water', '공격 시 적의 이동을 둔화할 수 있습니다.'),
  gale: trait('바람의 기운', 'wheel', 'wind', '장착자의 공격 간격을 줄입니다.'),
  storm: trait('번개의 기운', 'spark', 'lightning', '공격이 주변 적에게 연쇄 번개를 일으킬 수 있습니다.'),
  venom: trait('독의 기운', 'totem', 'shadow', '공격 시 중첩되는 독을 적용할 수 있습니다.'),
  stone: trait('대지의 기운', 'shield', 'earth', '방어력을 올리며 공격 시 적을 경직시킬 수 있습니다.'),
  dawn: trait('빛의 기운', 'heart', 'wind', '공격 시 가장 체력이 낮은 근처 아군을 회복하고 보호할 수 있습니다.'),
  dusk: trait('어둠의 기운', 'aim', 'shadow', '공격 시 생명력을 흡수하고 표적을 약화할 수 있습니다.'),
};

export type BaseId = keyof typeof baseCards;
export type LinkId = keyof typeof linkCards;
export type TraitId = keyof typeof traitTuning;
export type CardId = BaseId | LinkId | TraitId;
export const expeditionCards = { ...baseCards, ...linkCards, ...traitCards };
export const cardIds = Object.keys(expeditionCards) as CardId[];
export const cardFor = (id: CardId): BaseCard | LinkCard | TraitCard => expeditionCards[id];
export const isExpeditionCard = (value: string): value is CardId => Object.hasOwn(expeditionCards, value);

export const expeditionJobs = {
  captain: { name: '검사', pace: .188, guard: .153, icon: 'sword', starter: 'slash' },
  giant: { name: '전사', pace: .163, guard: .171, icon: 'hammer', starter: 'anchor' },
  wanderer: { name: '소환수', pace: .166, guard: .385, icon: 'totem', starter: 'water' },
  diva: { name: '약사', pace: .157, guard: .282, icon: 'cross', starter: 'ward' },
} as const satisfies Record<CrewId, { name: string; pace: number; guard: number; icon: Art; starter: BaseId }>;

export const startingCards: Partial<Record<CardId, number>> = {
  slash: 1, shot: 1, repeat: 1, anchor: 1, cannon: 1, shock: 1, water: 1, spirit: 1, track: 1,
  ward: 1, remedy: 1, duration: 1, ember: 1, tide: 1,
};
