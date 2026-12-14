import atlas from './assets/dungeon-rpg/ui/icons.png';

const icons = ['wheel', 'crew', 'sword', 'link', 'bag', 'book', 'map', 'menu', 'gold', 'plus', 'rest', 'chest', 'boss', 'event', 'check',
  'pistol', 'shield', 'spark', 'hammer', 'cannon', 'aim', 'cross', 'heart', 'arrow', 'star', 'pause', 'play', 'sound', 'totem', 'swap'] as const;
export type DungeonIcon = typeof icons[number];

export function pixelIcon(name: DungeonIcon) {
  const index = icons.indexOf(name);
  const left = index % 8 / 7 * 100;
  const top = Math.floor(index / 8) / 3 * 100;
  return `<span class="raid-pixel" aria-hidden="true" style="background-image:url('${atlas}');background-position:${left}% ${top}%"></span>`;
}
