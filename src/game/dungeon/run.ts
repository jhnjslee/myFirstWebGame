import { boardFits, cards, elementIds, emptyBoard, recipeFor, resolveBoard, type Board, type CardId, type Element, type RecipeId, type Row, type Skill, type Stock, type Target } from './cards';
import { crewStats, enemyFor, rooms, type CrewId, type EnemyId, type Formation } from './chapter';

export const boardChangeCooldown = 2;
export const rowAt = (slot: number): Row => slot < 2 ? 'front' : 'back';
const statusName = { burn: '화상', wet: '젖음', weak: '약화', root: '속박' } as const;
const rowNames = { front: '전열', back: '후열' };
type Status = keyof typeof statusName;
type RunPhase = 'prepare' | 'fighting' | 'won-room' | 'cleared' | 'defeat' | 'retreated';

interface Unit {
  slot: number;
  hp: number;
  maxHp: number;
  damage: number;
  armor: number;
  shield: number;
  statuses: Partial<Record<Status, number>>;
}

export interface Fighter extends Unit {
  crew: CrewId;
  owner: string;
  stock: Stock;
  board: Board;
  skills: Skill[];
  ready: Partial<Record<RecipeId, number>>;
  boardReady: number;
}
export interface Opponent extends Unit { kind: EnemyId; footprint: number[] }

export interface CombatEvent {
  side: 'party' | 'enemy';
  slot: number;
  kind: 'attack' | 'skill' | 'damage' | 'heal' | 'shield' | 'discovery';
  amount?: number;
  element?: Element;
  label?: string;
}

export interface DungeonRun {
  party: Fighter[];
  enemies: Opponent[];
  room: number;
  tick: number;
  combatTicks: number;
  phase: RunPhase;
  gold: number;
  events: CombatEvent[];
  log: string[];
  drops: { crew: CrewId; card: CardId }[];
  discoveries: RecipeId[];
}

export function createDungeonRun(formation: Formation, known: readonly RecipeId[]): DungeonRun {
  const party = formation.flatMap((crew, slot): Fighter[] => {
    if (!crew) return [];
    const stats = crewStats[crew];
    return [{ crew, slot, owner: 'local', hp: stats.hp, maxHp: stats.hp, damage: stats.damage, armor: stats.armor, shield: 0,
      statuses: {}, stock: { ...stats.starter }, board: emptyBoard(), skills: [], ready: {}, boardReady: 0 }];
  });
  return {
    party, enemies: [], room: 0, tick: 0, combatTicks: 0, phase: 'prepare', gold: 0, events: [], log: [], drops: [], discoveries: [...known],
  };
}

export function mayEditBoard(run: DungeonRun, fighter: Fighter, owner = 'local') {
  return owner === fighter.owner && (run.phase === 'prepare' || run.phase === 'won-room'
    || (run.phase === 'fighting' && fighter.hp > 0 && run.tick >= fighter.boardReady));
}

export function changeBoard(run: DungeonRun, fighter: Fighter, board: Board, owner = 'local') {
  if (!mayEditBoard(run, fighter, owner) || !boardFits(board, fighter.stock)
    || board.every((card, index) => card === fighter.board[index])) return false;
  fighter.board = [...board];
  fighter.skills = resolveBoard(board, rowAt(fighter.slot));
  if (run.phase === 'fighting') {
    fighter.boardReady = run.tick + boardChangeCooldown;
    for (const { id } of fighter.skills) fighter.ready[id] ??= run.tick + recipeFor(id).cooldown;
  }
  return true;
}

export function availableCards(fighter: Fighter, id: CardId) {
  return (fighter.stock[id] ?? 0) - fighter.board.filter((card) => card === id).length;
}

function log(run: DungeonRun, entry: string) {
  run.log = [entry, ...run.log].slice(0, 8);
}

function awardCard(run: DungeonRun, fighter: Fighter, random: () => number, refined: boolean) {
  const affinity = crewStats[fighter.crew].affinity;
  const element = random() < .32 ? affinity : elementIds[Math.min(elementIds.length - 1, Math.floor(random() * elementIds.length))];
  const quality = random() < (refined ? .42 : .12 + .025 * run.room);
  const card: CardId = quality ? `fine-${element}` : element;
  fighter.stock[card] = (fighter.stock[card] ?? 0) + 1;
  run.drops.push({ crew: fighter.crew, card });
}

function winRoom(run: DungeonRun, random: () => number, refined = false) {
  const room = rooms[run.room];
  run.gold += room.gold;
  for (const fighter of run.party) if (random() < room.drop) awardCard(run, fighter, random, refined);
  run.phase = run.room === rooms.length - 1 ? 'cleared' : 'won-room';
  log(run, `${room.name} · 확보`);
}

function beginCombat(run: DungeonRun) {
  const room = rooms[run.room];
  run.enemies = (room.enemies ?? []).flatMap((kind, slot): Opponent[] => {
    if (!kind) return [];
    const stats = enemyFor(kind);
    return [{ kind, slot, footprint: stats.large ? [slot, slot + 1] : [slot], hp: stats.hp, maxHp: stats.hp, damage: stats.damage,
      armor: stats.armor, shield: 0, statuses: {} }];
  });
  run.events = [];
  run.combatTicks = 0;
  run.phase = 'fighting';
  for (const fighter of run.party) {
    fighter.statuses = {};
    fighter.shield = 0;
    for (const { id } of fighter.skills) fighter.ready[id] ??= run.tick + recipeFor(id).cooldown;
  }
  log(run, `${room.name} · 전투 개시`);
}

export function enterRoom(run: DungeonRun, investigate: boolean, random = Math.random) {
  if (run.phase !== 'prepare') return;
  const room = rooms[run.room];
  run.drops = [];
  if (room.kind === 'combat' || (room.kind === 'event' && investigate && random() < .45)) {
    beginCombat(run);
    return;
  }
  run.events = [];
  if (room.kind === 'event' && !investigate) {
    run.phase = 'won-room';
    log(run, '감방을 지나갑니다.');
    return;
  }
  if (room.kind === 'rest') {
    for (const fighter of run.party) fighter.hp = Math.min(fighter.maxHp, fighter.hp + Math.ceil(fighter.maxHp * .48));
    log(run, '휴게실에서 파티 체력이 회복되었습니다.');
  }
  winRoom(run, random, room.kind === 'treasure' || room.kind === 'event');
}

export function advanceRoom(run: DungeonRun) {
  if (run.phase !== 'won-room') return;
  run.room++;
  run.phase = 'prepare';
  run.enemies = [];
  run.events = [];
  run.drops = [];
}

const living = <T extends Unit>(units: T[]) => units.filter(({ hp }) => hp > 0);

export function targetUnits<T extends Unit>(options: T[], target: Exclude<Target, 'ally'>) {
  const targets = living(options);
  if (target === 'all') return targets;
  if (target === 'lowest') return targets.sort((a, b) => a.hp - b.hp).slice(0, 1);
  const preferred = target === 'back' ? 'back' : 'front';
  const row = targets.filter(({ slot }) => rowAt(slot) === preferred);
  const eligible = row.length ? row : targets;
  return target === 'line' ? eligible : eligible.slice(0, 1);
}

function hit(run: DungeonRun, side: CombatEvent['side'], target: Unit, incoming: number, element?: Element) {
  const damage = Math.max(1, Math.round(incoming) - target.armor);
  const blocked = Math.min(target.shield, damage);
  const amount = Math.min(target.hp, damage - blocked);
  target.shield -= blocked;
  target.hp -= amount;
  run.events.push({ side, slot: target.slot, kind: 'damage', amount, element });
}

function heal(run: DungeonRun, target: Fighter, healAmount: number) {
  const amount = Math.min(target.maxHp - target.hp, healAmount);
  if (!amount) return;
  target.hp += amount;
  run.events.push({ side: 'party', slot: target.slot, kind: 'heal', amount });
}

function cast(run: DungeonRun, caster: Fighter, skill: Skill) {
  const recipe = recipeFor(skill.id);
  const weakest = living(run.party).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  const recipient = recipe.target === 'ally' ? weakest : caster;
  const row = rowAt(caster.slot);
  // Any sailor can specialize in either row. Raw damage favors the front and support the back.
  const attackScale = row === 'front' ? 1.12 : 1;
  const supportScale = row === 'back' ? 1.18 : 1;
  run.events.push({ side: 'party', slot: caster.slot, kind: 'skill', element: recipe.element, label: recipe.name });
  if (!run.discoveries.includes(skill.id)) {
    run.discoveries.push(skill.id);
    run.events.push({ side: 'party', slot: caster.slot, kind: 'discovery', element: recipe.element, label: recipe.name });
  }
  if (recipe.heal && recipient) heal(run, recipient, Math.round((recipe.heal + skill.power) * supportScale));
  if (recipe.shield && recipient) {
    const amount = Math.round((recipe.shield + skill.power) * supportScale);
    recipient.shield = Math.max(recipient.shield, amount);
    run.events.push({ side: 'party', slot: recipient.slot, kind: 'shield', amount });
  }
  if (recipe.damage && recipe.target !== 'ally') {
    const targets = targetUnits(run.enemies, recipe.target);
    for (const target of targets) {
      for (let index = 0; index < (recipe.hits ?? 1) && target.hp > 0; index++) {
        hit(run, 'enemy', target, (recipe.damage + skill.power) * attackScale, recipe.element);
      }
      if (recipe.status && target.hp > 0) target.statuses[recipe.status] = recipe.status === 'root' ? 1 : 2;
    }
  }
  log(run, `${rowNames[row]} · ${recipe.name}`);
}

function statusTick(run: DungeonRun, side: CombatEvent['side'], unit: Unit) {
  if (unit.statuses.burn) hit(run, side, unit, 7, 'fire');
  const canAct = unit.hp > 0 && !unit.statuses.root;
  for (const status of Object.keys(unit.statuses) as Status[]) {
    const next = (unit.statuses[status] ?? 0) - 1;
    if (next > 0) unit.statuses[status] = next;
    else delete unit.statuses[status];
  }
  return canAct;
}

export function statusLabels(unit: Unit) {
  return [...(unit.shield > 0 ? [`보호막 ${unit.shield}`] : []), ...Object.keys(unit.statuses).map((key) => statusName[key as Status])];
}

export function dungeonTick(run: DungeonRun, random = Math.random) {
  if (run.phase !== 'fighting') return;
  run.tick++;
  run.combatTicks++;
  run.events = [];
  const previouslyAlive = living(run.enemies);
  for (const fighter of living(run.party)) {
    if (!statusTick(run, 'party', fighter)) continue;
    const targets = living(run.enemies);
    if (!targets.length) break;
    const ready = fighter.skills.filter(({ id }) => run.tick >= (fighter.ready[id] ?? 0));
    if (ready.length) {
      for (const skill of ready) {
        if (!living(run.enemies).length) break;
        cast(run, fighter, skill);
        fighter.ready[skill.id] = run.tick + recipeFor(skill.id).cooldown;
      }
    } else {
      const target = targetUnits(targets, rowAt(fighter.slot) === 'front' ? 'front' : 'back')[0];
      run.events.push({ side: 'party', slot: fighter.slot, kind: 'attack' });
      hit(run, 'enemy', target, fighter.damage);
    }
  }
  for (const opponent of living(run.enemies)) {
    const weak = Boolean(opponent.statuses.weak);
    if (!statusTick(run, 'enemy', opponent)) continue;
    const enraged = opponent.kind === 'jailer' && opponent.hp <= opponent.maxHp / 2;
    const slam = enraged && run.combatTicks % 3 === 0;
    const targets = targetUnits(run.party, slam ? 'all' : enemyFor(opponent.kind).ranged ? 'back' : 'front');
    if (!targets.length) break;
    const skill = slam ? '형장의 강타' : enraged ? '쇠사슬 휩쓸기' : undefined;
    run.events.push({ side: 'enemy', slot: opponent.slot, kind: skill ? 'skill' : 'attack', label: skill });
    for (const target of targets) hit(run, 'party', target, (opponent.damage + (enraged ? 4 : 0)) * (weak ? .72 : 1) * (slam ? .72 : 1));
    if (skill) log(run, skill);
  }
  for (const { hp, kind } of previouslyAlive) {
    const chance = kind === 'jailer' ? 1 : kind === 'elite' ? .38 : .14;
    if (hp > 0 || random() >= chance) continue;
    const receiver = run.party[Math.min(run.party.length - 1, Math.floor(random() * run.party.length))];
    awardCard(run, receiver, random, kind === 'elite' || kind === 'jailer');
    log(run, `처치 보상 · ${cards[run.drops.at(-1)!.card].name}`);
  }
  if (!living(run.party).length) run.phase = 'defeat';
  else if (!living(run.enemies).length) winRoom(run, random, rooms[run.room].enemies?.includes('elite'));
}

export function endDungeon(run: DungeonRun) {
  if (run.phase !== 'cleared' && run.phase !== 'defeat') run.phase = 'retreated';
}
