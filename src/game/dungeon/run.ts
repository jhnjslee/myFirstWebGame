import { boardFits, emptyBoard, recipeFor, resolveBoard, type Board, type CardId, type RecipeId } from './cards';
import { crewStats, rooms, type CrewId } from './chapter';
import { cooldownTicks, expireStatuses, ticksFor, type DungeonRun, type Fighter, type RunPhase } from './combat-state';
import { formationPositions, formationSlots, rowAt, type Formation } from './formation';
import { EnemyGrid, moveEnemies, spawnEnemy } from './enemy-field';
import { awardCard, dropFromEnemy } from './loot';
import { actParty, moveEffects } from './skill-combat';
import { encounters, spawnOrder } from './waves';
import { boardIssue, floorPoint, putCrew, queueRaidReward, type RaidBoard } from './raid-board';

export type { CombatEvent, DungeonRun, Fighter } from './combat-state';
export { dungeonStepSeconds, secondsFor, statusLabels } from './combat-state';
export { rowAt } from './formation';

export const boardChangeCooldown = cooldownTicks(2);
const grids = new WeakMap<DungeonRun, EnemyGrid>();

function applyPositions(party: Fighter[]) {
  const points = formationPositions(party);
  for (const fighter of party) Object.assign(fighter, points.get(fighter.slot)!);
}

export function createDungeonRun(formation: Formation, known: readonly RecipeId[]): DungeonRun {
  const seen = new Set<CrewId>();
  const party = formation.slice(0, formationSlots).flatMap((crew, slot): Fighter[] => {
    if (!crew || seen.has(crew)) return [];
    seen.add(crew);
    const stats = crewStats[crew];
    return [{ crew, slot, x: 0, y: 0, owner: 'local', hp: stats.hp, maxHp: stats.hp, damage: stats.damage, armor: stats.armor,
      shield: 0, statuses: {}, stock: { ...stats.starter }, board: emptyBoard(), skills: [], ready: {}, boardReady: 0, attackReady: 0 }];
  });
  applyPositions(party);
  return {
    party, enemies: [], spareEnemies: [], room: 0, tick: 0, combatTicks: 0, phase: 'prepare', gold: 0,
    events: [], log: [], drops: [], discoveries: [...known], waves: encounters.entrance, wave: 0, spawn: { queue: [], cursor: 0, next: 0 },
    serial: 0, projectiles: [], zones: [], effects: [], auto: true, rules: { allowCombatEdits: true, pauseOnOverlay: false },
  };
}

export const mayReorganize = (run: DungeonRun) => run.phase === 'prepare' || run.phase === 'between-waves' || run.phase === 'won-room';

export function applyRaidPlacement(run: DungeonRun) {
  for (const fighter of run.party) {
    const cell = run.raid!.formation.indexOf(fighter.crew);
    const row = Math.floor(cell / 2);
    fighter.slot = row + (cell % 2 === 0 ? 4 : 0);
    Object.assign(fighter, floorPoint(cell % 2 + .5, row + .5));
  }
}

export function createRaidRun(board: RaidBoard) {
  const formation: Formation = Array(formationSlots).fill(null);
  board.formation.forEach((crew, cell) => { formation[Math.floor(cell / 2) + (cell % 2 === 0 ? 4 : 0)] = crew; });
  const run = createDungeonRun(formation, []);
  run.raid = board;
  run.rules.allowCombatEdits = false;
  applyRaidPlacement(run);
  return run;
}

export function moveRaidFighter(run: DungeonRun, crew: CrewId, slot: number) {
  if (!run.raid || !mayReorganize(run) || !run.party.some((fighter) => fighter.crew === crew)
    || !putCrew(run.raid, crew, slot)) return false;
  applyRaidPlacement(run);
  return true;
}

export function moveFighter(run: DungeonRun, crew: CrewId, slot: number, owner = 'local') {
  if (run.raid || !mayReorganize(run) || !Number.isInteger(slot) || slot < 0 || slot >= formationSlots) return false;
  const fighter = run.party.find((member) => member.crew === crew && member.owner === owner);
  if (!fighter || fighter.slot === slot) return false;
  const displaced = run.party.find((member) => member.slot === slot);
  if (displaced && displaced.owner !== owner) return false;
  if (displaced) {
    displaced.slot = fighter.slot;
    displaced.skills = resolveBoard(displaced.board, rowAt(displaced.slot));
  }
  fighter.slot = slot;
  fighter.skills = resolveBoard(fighter.board, rowAt(slot));
  applyPositions(run.party);
  return true;
}

export function mayEditBoard(run: DungeonRun, fighter: Fighter, owner = 'local') {
  return !run.raid && owner === fighter.owner && run.party.includes(fighter) && (mayReorganize(run)
    || (run.rules.allowCombatEdits && run.phase === 'fighting' && fighter.hp > 0 && run.tick >= fighter.boardReady));
}

export function changeBoard(run: DungeonRun, fighter: Fighter, board: Board, owner = 'local') {
  if (!mayEditBoard(run, fighter, owner) || !boardFits(board, fighter.stock)
    || board.every((card, index) => card === fighter.board[index])) return false;
  fighter.board = [...board];
  fighter.skills = resolveBoard(board, rowAt(fighter.slot));
  if (run.phase === 'fighting') {
    fighter.boardReady = run.tick + boardChangeCooldown;
    for (const { id } of fighter.skills) fighter.ready[id] ??= run.tick + cooldownTicks(recipeFor(id).cooldown);
  }
  return true;
}

export function availableCards(fighter: Fighter, id: CardId) {
  return (fighter.stock[id] ?? 0) - fighter.board.filter((card) => card === id).length;
}

function log(run: DungeonRun, entry: string) {
  run.log = [entry, ...run.log].slice(0, 8);
}

function clearField(run: DungeonRun) {
  run.spareEnemies.push(...run.enemies);
  run.enemies.length = 0;
  run.projectiles = [];
  run.zones = [];
  run.effects = [];
  run.events = [];
}

function winRoom(run: DungeonRun, random: () => number, refined = false) {
  const room = rooms[run.room];
  run.gold += room.gold;
  if (run.raid) queueRaidReward(run.raid, random);
  else for (const fighter of run.party) if (random() < room.drop) awardCard(run, fighter, random, refined);
  run.phase = run.room === rooms.length - 1 ? 'cleared' : 'won-room';
  log(run, `${room.name} · 확보`);
}

function beginWave(run: DungeonRun) {
  clearField(run);
  run.spawn = { queue: spawnOrder(run.waves[run.wave]), cursor: 0, next: run.tick + ticksFor(.18) };
  run.combatTicks = 0;
  run.phase = 'fighting';
  for (const fighter of run.party) {
    fighter.statuses = {};
    for (const { id } of fighter.skills) fighter.ready[id] ??= run.tick + cooldownTicks(recipeFor(id).cooldown);
  }
  log(run, `${run.wave + 1} 웨이브 시작`);
}

export function nextWave(run: DungeonRun) {
  if (run.phase !== 'between-waves' || (run.raid && boardIssue(run.raid))) return;
  run.wave++;
  for (const fighter of run.party) {
    if (fighter.hp > 0) fighter.hp = Math.min(fighter.maxHp, fighter.hp + Math.ceil(fighter.maxHp * .17));
  }
  beginWave(run);
}

export function enterRoom(run: DungeonRun, investigate: boolean, random = Math.random) {
  if (run.phase !== 'prepare' || (run.raid && boardIssue(run.raid))) return;
  const room = rooms[run.room];
  run.drops = [];
  if ((room.kind === 'combat' || (room.kind === 'event' && investigate && random() < .45)) && room.encounters) {
    run.waves = encounters[room.encounters];
    run.wave = 0;
    beginWave(run);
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
  if (run.phase !== 'won-room' || run.raid?.reward.length) return;
  run.room++;
  run.phase = 'prepare';
  run.wave = 0;
  const encounter = rooms[run.room].encounters;
  run.waves = encounter ? encounters[encounter] : [];
  run.spawn = { queue: [], cursor: 0, next: 0 };
  run.drops = [];
  clearField(run);
}

export function dungeonTick(run: DungeonRun, random = Math.random): RunPhase {
  if (run.phase !== 'fighting') return run.phase;
  run.tick++;
  run.combatTicks++;
  run.events = [];
  spawnEnemy(run, random);
  let grid = grids.get(run);
  if (!grid) { grid = new EnemyGrid(); grids.set(run, grid); }
  grid.rebuild(run.enemies);
  for (const fighter of run.party) expireStatuses(fighter, run.tick);
  actParty(run, grid);
  moveEffects(run, grid);
  moveEnemies(run, grid);
  let alive = 0;
  for (const enemy of run.enemies) {
    if (enemy.hp > 0) run.enemies[alive++] = enemy;
    else {
      if (!run.raid) dropFromEnemy(run, enemy, random);
      run.spareEnemies.push(enemy);
    }
  }
  run.enemies.length = alive;

  if (!run.party.some(({ hp }) => hp > 0)) run.phase = 'defeat';
  else if (run.enemies.length === 0 && run.spawn.cursor === run.spawn.queue.length) {
    if (run.wave + 1 < run.waves.length) {
      run.phase = 'between-waves';
      log(run, `${run.wave + 1} 웨이브 방어 완료`);
    } else winRoom(run, random, run.waves[run.wave].groups.some(({ kind }) => kind === 'elite' || kind === 'jailer'));
  }
  return run.phase;
}

export function endDungeon(run: DungeonRun) {
  if (run.phase !== 'cleared' && run.phase !== 'defeat') run.phase = 'retreated';
}
