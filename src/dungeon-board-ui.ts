import { cardIds, cards, elements, emptyBoard, neededElements, placeRecipe, recipeFor, targetNames, type Board, type CardId, type RecipeId } from './game/dungeon/cards';
import type { CrewId } from './game/dungeon/chapter';
import { favoriteLimit, presetLimit, type DungeonProgress } from './game/dungeon/progress';
import { availableCards, mayEditBoard, rowAt, type DungeonRun, type Fighter } from './game/dungeon/run';
import { elementIcon } from './dungeon-hero-art';
import { cooldownTicks, secondsFor } from './game/dungeon/combat-state';
import { skillRanges } from './game/dungeon/skill-combat';

export const actionButton = (action: string, label: string, attrs = '') =>
  `<button type="button" id="dungeon-${action}" data-dungeon-action="${action}" ${attrs}>${label}</button>`;

export function escapeMarkup(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

export function cardIcon(card: CardId) {
  const { element, power } = cards[card];
  return `<img class="dungeon-element" data-refined="${Boolean(power)}" style="--element:${elements[element].color}"
    src="${elementIcon(element)}" width="48" height="53" alt="" draggable="false" />`;
}

const cellNames = ['위 왼쪽', '위 가운데', '위 오른쪽', '중간 왼쪽', '중앙', '중간 오른쪽', '아래 왼쪽', '아래 가운데', '아래 오른쪽'];

export function boardMarkup(run: DungeonRun, fighter: Fighter, progress: DungeonProgress, cell: number, selected?: CardId) {
  const readyIn = Math.max(0, fighter.boardReady - run.tick);
  const known = progress.discovered;
  const inBattle = run.phase === 'fighting';
  const canEdit = mayEditBoard(run, fighter);
  const active = new Set(fighter.skills.flatMap(({ cells }) => cells));
  const cells = fighter.board.map((card, index) => actionButton(`cell-${index}`,
    card ? `${cardIcon(card)}<span>${cards[card].name}</span>` : '<span aria-hidden="true">·</span>',
    `class="dungeon-cell" aria-label="${cellNames[index]} · ${card ? cards[card].name : '빈 칸'}" aria-pressed="${cell === index}"
      data-linked="${active.has(index)}" ${card ? 'draggable="true"' : ''}`)).join('');
  const inventory = cardIds.filter((id) => fighter.stock[id]).map((id) => {
    const available = availableCards(fighter, id);
    return actionButton(`card-${id}`, `${cardIcon(id)}<span>${cards[id].name}</span><small>${available} / ${fighter.stock[id]}장 · 배치 ${(fighter.stock[id] ?? 0) - available}</small>`,
      `class="dungeon-stock" aria-pressed="${selected === id}" ${available ? 'draggable="true"' : 'disabled'}`);
  }).join('');
  const activeSkills = fighter.skills.map(({ id }) => {
    const discovered = known.includes(id);
    const recipe = recipeFor(id);
    const remaining = Math.max(0, (fighter.ready[id] ?? run.tick + cooldownTicks(recipe.cooldown)) - run.tick);
    return `<li ${discovered ? `style="--element:${elements[recipe.element].color}"` : ''}><strong>${discovered ? recipe.name : '미발견 조합'}</strong>
      <span data-skill-timer="${id}">${inBattle ? (remaining ? `${secondsFor(remaining)}초` : '준비') : discovered ? `쿨타임 ${secondsFor(cooldownTicks(recipe.cooldown))}초` : '첫 발동 대기'}</span></li>`;
  }).join('');
  return `<section class="dungeon-board-panel" aria-label="3×3 원소 보드">
      <h2>원소 보드 <small data-board-timer>${inBattle ? readyIn ? `변경 대기 ${secondsFor(readyIn)}초` : '변경 가능' : ''}</small></h2>
      <div class="dungeon-cells" role="group" aria-label="원소 보드 칸">${cells}</div>
      <div class="dungeon-board-actions">${actionButton('remove', '칸 비우기', `class="dungeon-tool" ${fighter.board[cell] && canEdit ? '' : 'disabled'}`)}
      ${actionButton('reset-board', '전체 비우기', `class="dungeon-tool" ${fighter.board.some(Boolean) && canEdit ? '' : 'disabled'}`)}
      ${actionButton('presets', '프리셋', 'class="dungeon-tool"')}</div>
      <div class="dungeon-active-list"><h2>활성 스킬</h2>${activeSkills ? `<ul>${activeSkills}</ul>` : '<p>카드를 배치해 조합을 만드세요.</p>'}</div>
    </section>
    <section class="dungeon-inventory" aria-label="카드 인벤토리"><h2>원소 카드</h2>
      <p>카드를 고른 뒤 칸을 탭하거나, PC에서 끌어 놓으세요.</p>
      <div class="dungeon-stocks">${inventory}</div>
    </section>
    <section class="dungeon-skills" aria-label="발견한 조합"><h2>발견한 조합</h2>
      ${bookMarkup(progress, fighter.crew, fighter, run, true)}
    </section>`;
}

export function quickMarkup(run: DungeonRun, fighter: Fighter, progress: DungeonProgress) {
  const favorites = progress.favorites[fighter.crew] ?? [];
  return Array.from({ length: favoriteLimit }, (_, index) => {
    const id = favorites[index];
    const label = id ? recipeFor(id).name : '빈 슬롯';
    const active = fighter.skills.some((skill) => skill.id === id);
    const missing = id ? neededElements(id, fighter.stock) : [];
    return actionButton(`quick-${index}`, `<kbd>${index + 1}</kbd><span>${label}</span><small>${id ? active ? '활성' : missing.length ? missingText(missing) : '조합 가능' : ''}</small>`,
      `class="dungeon-quick" aria-keyshortcuts="${index + 1}" ${id && !active && mayEditBoard(run, fighter) && !missing.length ? '' : 'disabled'}`);
  }).join('');
}

function missingText(missing: ReturnType<typeof neededElements>) {
  return missing.map(({ element, count }) => `${elements[element].name} ${count}장 부족`).join(' · ');
}

export function bookMarkup(progress: DungeonProgress, crew: CrewId, fighter?: Fighter, run?: DungeonRun, embedded = false) {
  const favoriteIds = progress.favorites[crew] ?? [];
  return `${embedded ? '' : `<div class="dungeon-panel-heading"><h2>스킬북</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>`}
    ${progress.discovered.length ? `<ul class="dungeon-known">${progress.discovered.map((id) => {
      const recipe = recipeFor(id);
      const pattern = emptyBoard().map((_, index) => {
        const slot = recipe.cells.indexOf(index);
        const card = recipe.required[slot];
        return `<span>${card ? cardIcon(card) : '·'}</span>`;
      }).join('');
      const counts = [...new Set(recipe.required)].map((element) => `${elements[element].name} ${recipe.required.filter((value) => value === element).length}장`).join(' · ');
      const missing = fighter ? neededElements(id, fighter.stock) : [];
      const placement = fighter && !missing.length ? placeRecipe(id, fighter.board, fighter.stock, rowAt(fighter.slot)) : undefined;
      const note = missing.length ? missingText(missing) : fighter && !placement ? '사용 가능한 배치 없음' : '';
      const favorite = favoriteIds.includes(id);
      const editing = Boolean(run && fighter && mayEditBoard(run, fighter));
      return `<li class="dungeon-known-entry"><div class="dungeon-pattern" aria-label="${counts}">${pattern}</div>
        <div><h3 style="--element:${elements[recipe.element].color}">${cardIcon(recipe.element)} ${recipe.name}</h3>
        <p>${counts} · ${secondsFor(cooldownTicks(recipe.cooldown))}초 · ${targetNames[recipe.target]} · 사거리 ${Math.round(skillRanges[id].reach * 100)}%</p><p>${recipe.description} <small>${recipe.row === 'front' ? '전열' : recipe.row === 'back' ? '후열' : '모든 진형'} · 선원 공용</small></p>
        ${note ? `<p class="dungeon-missing">${note}</p>` : ''}</div>
        <div class="dungeon-book-actions">
          ${actionButton(`favorite-${id}`, favorite ? '★ 해제' : '☆ 등록', `class="dungeon-tool" aria-pressed="${favorite}" ${!favorite && favoriteIds.length >= favoriteLimit ? 'disabled' : ''}`)}
          ${fighter ? actionButton(`auto-${id}`, '자동 조합', `class="dungeon-tool" ${editing && placement ? '' : 'disabled'}`) : ''}
        </div></li>`;
    }).join('')}</ul>` : '<p>실제 전투에서 처음 스킬을 발동하면 스킬북에 기록됩니다.</p>'}`;
}

export function presetsMarkup(progress: DungeonProgress, fighter: Fighter) {
  const presets = progress.presets[fighter.crew] ?? [];
  return `<div class="dungeon-panel-heading"><h2>보드 프리셋</h2>${actionButton('close-panel', '닫기', 'class="dungeon-tool"')}</div>
    <div class="dungeon-preset-save"><label for="dungeon-preset-name">이름</label>
      <input id="dungeon-preset-name" type="text" maxlength="24" placeholder="예: 화염 공격형" />
      ${actionButton('save-preset', '현재 배치 저장', `class="dungeon-tool" ${presets.length >= presetLimit || !fighter.board.some(Boolean) ? 'disabled' : ''}`)}</div>
    ${presets.length ? `<ul class="dungeon-preset-list">${presets.map(({ name, board }, index) => `<li><strong>${escapeMarkup(name)}</strong>
      <span class="dungeon-preset-icons">${board.map((card) => card ? cardIcon(card) : '·').join('')}</span>
      ${actionButton(`load-${index}`, '불러오기', 'class="dungeon-tool"')}
      ${actionButton(`delete-${index}`, '삭제', 'class="dungeon-tool"')}</li>`).join('')}</ul>` : '<p>저장한 프리셋이 없습니다.</p>'}`;
}

export function missingPreset(board: Board, fighter: Fighter) {
  return cardIds.flatMap((id) => {
    const missing = board.filter((card) => card === id).length - (fighter.stock[id] ?? 0);
    return missing > 0 ? [`${cards[id].name} ${missing}장 부족`] : [];
  }).join(' · ');
}
