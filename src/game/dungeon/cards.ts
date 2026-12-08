export const elements = {
  fire: { name: '화염', glyph: '✦', color: '#ffab76' },
  water: { name: '물', glyph: '◆', color: '#8bd5ff' },
  wind: { name: '바람', glyph: '≋', color: '#aee6b7' },
  lightning: { name: '번개', glyph: 'ϟ', color: '#ffdb72' },
  earth: { name: '대지', glyph: '⬟', color: '#e2b587' },
  shadow: { name: '암흑', glyph: '☾', color: '#d4adf5' },
} as const;

export type Element = keyof typeof elements;
export type CardId = Element | `fine-${Element}`;
export type Board = (CardId | null)[];
export type Stock = Partial<Record<CardId, number>>;
export type Row = 'front' | 'back';

export const elementIds = Object.keys(elements) as Element[];
export const cardIds = elementIds.flatMap<CardId>((id) => [id, `fine-${id}`]);
export const cards = Object.fromEntries(cardIds.map((id) => {
  const fine = id.startsWith('fine-');
  const element = (fine ? id.slice(5) : id) as Element;
  return [id, { element, name: fine ? `정제 ${elements[element].name}` : elements[element].name, power: fine ? 2 : 0 }];
})) as Record<CardId, { element: Element; name: string; power: number }>;

export const boardSize = 9;
export const emptyBoard = (): Board => Array(boardSize).fill(null);
const line = [0, 1, 2];
const ring = [0, 1, 2, 5, 8, 7, 6, 3];
const cross = [1, 3, 4, 5, 7];
const corners = [0, 2, 4, 6, 8];
const bend = [0, 3, 6, 7];
type Status = 'burn' | 'wet' | 'weak' | 'root';
export type Target = 'front' | 'back' | 'lowest' | 'line' | 'all' | 'ally';

interface Recipe {
  name: string;
  description: string;
  element: Element;
  cells: readonly number[];
  required: readonly Element[];
  cooldown: number;
  target: Target;
  rotate?: boolean;
  reflect?: boolean;
  diagonal?: boolean;
  row?: Row;
  damage?: number;
  heal?: number;
  shield?: number;
  status?: Status;
  shareCells?: boolean;
}

export const recipes = {
  fireball: { name: '홍련 대화구', description: '선두에 화구를 떨어뜨려 주변 적들에게 화상을 남깁니다.', element: 'fire', cells: ring, required: ['fire', 'fire', 'fire', 'fire', 'fire', 'fire', 'fire', 'fire'], cooldown: 6, damage: 62, target: 'front', status: 'burn' },
  tempest: { name: '뇌우 결계', description: '최대 일곱 적에게 연쇄 낙뢰를 내리고 약화시킵니다.', element: 'lightning', cells: corners, required: ['lightning', 'lightning', 'water', 'lightning', 'lightning'], cooldown: 5, damage: 24, target: 'all', status: 'weak', row: 'back' },
  sanctuary: { name: '산호 성채', description: '체력 비율이 가장 낮은 아군에게 회복과 보호막을 부여합니다.', element: 'earth', cells: cross, required: ['earth', 'earth', 'water', 'earth', 'earth'], cooldown: 5, heal: 18, shield: 30, target: 'ally' },
  wildfire: { name: '잔불 돌풍', description: '불길을 전열에 퍼뜨리고 화상을 남깁니다.', element: 'fire', cells: bend, required: ['fire', 'fire', 'fire', 'wind'], rotate: true, reflect: true, cooldown: 4, damage: 22, target: 'line', status: 'burn' },
  prison: { name: '흑철 속박', description: '암흑 결계를 남겨 들어온 적의 이동과 공격을 막습니다.', element: 'shadow', cells: bend, required: ['shadow', 'earth', 'earth', 'shadow'], rotate: true, reflect: true, cooldown: 5, damage: 22, target: 'back', status: 'root' },
  vapor: { name: '증기 포격', description: '증기 장판을 남겨 적들에게 지속 피해와 둔화를 줍니다.', element: 'water', cells: line, required: ['fire', 'water', 'fire'], rotate: true, diagonal: true, cooldown: 4, damage: 16, target: 'all', status: 'wet' },
  flame: { name: '불꽃 일격', description: '전방 부채꼴에 불꽃을 휘둘러 여러 적에 화상을 남깁니다.', element: 'fire', cells: line, required: ['fire', 'fire', 'fire'], rotate: true, diagonal: true, cooldown: 3, damage: 29, target: 'front', status: 'burn' },
  tide: { name: '치유의 물결', description: '파티를 회복합니다. 체력이 가장 낮은 아군을 더 크게 회복시킵니다.', element: 'water', cells: line, required: ['water', 'water', 'water'], rotate: true, diagonal: true, cooldown: 3, heal: 23, target: 'ally' },
  gust: { name: '순풍 연격', description: '약한 적을 향해 관통하는 바람을 보내고 적들을 밀어냅니다.', element: 'wind', cells: line, required: ['wind', 'wind', 'wind'], rotate: true, diagonal: true, cooldown: 2, damage: 11, target: 'lowest' },
  bolt: { name: '쇄도하는 번개', description: '멀리 있는 적부터 최대 다섯 적에게 번개가 이어집니다.', element: 'lightning', cells: line, required: ['lightning', 'lightning', 'lightning'], rotate: true, diagonal: true, cooldown: 3, damage: 32, target: 'back' },
  shield: { name: '대지의 방패', description: '자신의 보호막을 두르고 적 전열을 흔듭니다.', element: 'earth', cells: line, required: ['earth', 'earth', 'earth'], rotate: true, diagonal: true, cooldown: 3, damage: 16, shield: 24, target: 'line' },
  leech: { name: '심연의 매듭', description: '약한 적에게서 생기를 빼앗아 자신을 회복합니다.', element: 'shadow', cells: line, required: ['shadow', 'shadow', 'shadow'], rotate: true, diagonal: true, cooldown: 4, damage: 25, heal: 13, target: 'lowest', status: 'weak' },
} as const satisfies Record<string, Recipe>;

export type RecipeId = keyof typeof recipes;
export const recipeIds = Object.keys(recipes) as RecipeId[];
export const recipeFor = (id: RecipeId): Recipe => recipes[id];
export const targetNames: Record<Target, string> = { front: '적 전열 우선', back: '적 후열 우선', lowest: '가장 약한 적', line: '적 전열 전체', all: '모든 적', ally: '가장 지친 아군' };

function placements(recipe: Recipe) {
  const result: number[][] = [];
  const add = (cells: number[]) => {
    if (cells.every((cell) => cell >= 0 && cell < boardSize) && !result.some((entry) => entry.join() === cells.join())) result.push(cells);
  };
  for (const reflected of recipe.reflect ? [false, true] : [false]) {
    for (let rotation = 0; rotation < (recipe.rotate ? 4 : 1); rotation++) {
      const points = recipe.cells.map((index) => {
        let x = index % 3;
        let y = Math.floor(index / 3);
        if (reflected) x = 2 - x;
        for (let step = 0; step < rotation; step++) [x, y] = [2 - y, x];
        return { x, y };
      });
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 2; dy++) {
          if (points.every(({ x, y }) => x + dx >= 0 && x + dx < 3 && y + dy >= 0 && y + dy < 3)) {
            add(points.map(({ x, y }) => (y + dy) * 3 + x + dx));
          }
        }
      }
    }
  }
  if (recipe.diagonal) {
    add([0, 4, 8]);
    add([2, 4, 6]);
  }
  return result;
}

const variants = Object.fromEntries(recipeIds.map((id) => [id, placements(recipeFor(id))])) as Record<RecipeId, number[][]>;

export interface Skill { id: RecipeId; cells: readonly number[]; power: number }

export function resolveBoard(board: readonly (CardId | null)[], row?: Row): Skill[] {
  const skills: Skill[] = [];
  const occupied = new Set<number>();
  for (const id of recipeIds) {
    const recipe = recipeFor(id);
    if (recipe.row && row && recipe.row !== row) continue;
    const positions = variants[id].filter((cells) => cells.every((cell, index) =>
      (recipe.shareCells || !occupied.has(cell)) && board[cell] && cards[board[cell]!].element === recipe.required[index]));
    const powerOf = (cells: number[]) => cells.reduce((sum, cell) => sum + cards[board[cell]!].power, 0);
    const cells = positions.sort((a, b) => powerOf(b) - powerOf(a))[0];
    if (!cells) continue;
    skills.push({ id, cells, power: powerOf(cells) });
    if (!recipe.shareCells) for (const cell of cells) occupied.add(cell);
  }
  return skills;
}

export function neededElements(id: RecipeId, stock: Stock) {
  const required = recipeFor(id).required;
  return elementIds.flatMap((element) => {
    const have = (stock[element] ?? 0) + (stock[`fine-${element}`] ?? 0);
    const count = required.filter((value) => value === element).length - have;
    return count > 0 ? [{ element, count }] : [];
  });
}

export function boardFits(board: Board, stock: Stock) {
  return board.length === boardSize && cardIds.every((id) => board.filter((card) => card === id).length <= (stock[id] ?? 0));
}

export function placeRecipe(id: RecipeId, board: Board, stock: Stock, row?: Row) {
  const before = resolveBoard(board, row).map((skill) => skill.id);
  if (before.includes(id)) return { board: [...board], lost: [], gained: [] };
  if (neededElements(id, stock).length) return;
  const recipe = recipeFor(id);
  const candidates = [];
  for (const positions of variants[id]) {
    const next = emptyBoard();
    const remaining = { ...stock };
    const use = (position: number, card: CardId) => {
      next[position] = card;
      remaining[card] = (remaining[card] ?? 0) - 1;
    };
    positions.forEach((cell, index) => {
      const original = board[cell];
      if (original && cards[original].element === recipe.required[index]) use(cell, original);
    });
    positions.forEach((cell, index) => {
      if (next[cell]) return;
      const element = recipe.required[index];
      use(cell, remaining[element] ? element : `fine-${element}`);
    });
    const left = board.flatMap((card, index) => !next[index] && card ? [{ index, card }] : []);
    // Keep every unaffected card where possible. Test small subsets when those cards complete an overlapping recipe.
    for (let mask = 0; mask < 1 << left.length; mask++) {
      const candidate = [...next];
      left.forEach(({ index, card }, bit) => { if (!(mask & (1 << bit))) candidate[index] = card; });
      if (!boardFits(candidate, stock)) continue;
      const after = resolveBoard(candidate, row).map((skill) => skill.id);
      if (!after.includes(id)) continue;
      const lost = before.filter((skill) => !after.includes(skill));
      const gained = after.filter((skill) => !before.includes(skill));
      const changed = board.filter((card, index) => card !== candidate[index]).length;
      candidates.push({ board: candidate, lost, gained, changed });
    }
  }
  return candidates.sort((a, b) => a.lost.length - b.lost.length || a.changed - b.changed || b.gained.length - a.gained.length)[0];
}
