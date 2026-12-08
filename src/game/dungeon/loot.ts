import { elementIds, type CardId } from './cards';
import { crewStats } from './chapter';
import { effect, type DungeonRun, type Fighter, type Opponent } from './combat-state';

export function awardCard(run: DungeonRun, fighter: Fighter, random: () => number, refined: boolean) {
  const affinity = crewStats[fighter.crew].affinity;
  const element = random() < .32 ? affinity : elementIds[Math.min(elementIds.length - 1, Math.floor(random() * elementIds.length))];
  const quality = random() < (refined ? .42 : .12 + .025 * run.room);
  const card: CardId = quality ? `fine-${element}` : element;
  fighter.stock[card] = (fighter.stock[card] ?? 0) + 1;
  run.drops.push({ crew: fighter.crew, card });
  return element;
}

export function pickDropRecipient(party: readonly Fighter[], random: () => number) {
  const living = party.filter(({ hp }) => hp > 0);
  const receivers = living.length ? living : party;
  return receivers[Math.min(receivers.length - 1, Math.floor(random() * receivers.length))];
}

export function dropFromEnemy(run: DungeonRun, enemy: Opponent, random: () => number) {
  if (random() >= enemy.stats.drop) return;
  const owner = pickDropRecipient(run.party, random);
  if (!owner) return;
  const element = awardCard(run, owner, random, enemy.stats.behavior === 'elite' || enemy.stats.behavior === 'boss');
  effect(run, 'drop', enemy, owner, .018, .92, element);
}
