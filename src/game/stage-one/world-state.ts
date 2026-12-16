import type { RegionId, WorldProp } from './layout';
import { stageOneSeed } from './layout';
import { stageOneWorldConfig } from './world-config';

export class WorldState {
  readonly generatorVersion = stageOneWorldConfig.generatorVersion;
  readonly opened = new Set<string>();
  readonly destroyed = new Set<string>();
  readonly defeatedBosses = new Set<string>();
  readonly events = new Set<string>();
  readonly discovered = new Set<RegionId>();
  readonly rewards = new Set<string>();
  private readonly propDamage = new Map<string, number>();

  constructor(readonly seed: number = stageOneSeed) {}

  hitProp(prop: WorldProp, damage: number) {
    if (!['crate', 'barrel', 'stacked_crates'].includes(prop.art) || this.destroyed.has(prop.id)) return false;
    const total = (this.propDamage.get(prop.id) ?? 0) + damage;
    if (total < 35) {
      this.propDamage.set(prop.id, total);
      return false;
    }
    this.propDamage.delete(prop.id);
    this.destroyed.add(prop.id);
    return true;
  }
}
