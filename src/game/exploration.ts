import type { Point } from './stages';

export const explorationCellSize = 64;
const sightRadius = 384;

export type ChartGround = 0 | 1 | 2 | 3;
export interface ExploredCell extends Point { ground: readonly ChartGround[] }
type Survey = (x: number, y: number) => ChartGround | undefined;

const samples = [[16, 16], [48, 16], [16, 48], [48, 48]] as const;
const grid = (value: number) => Math.floor(value / explorationCellSize);
const key = (x: number, y: number) => `${x},${y}`;

export class Exploration {
  readonly cells = new Map<string, ExploredCell>();
  private center?: Point;

  reveal(point: Point, survey: Survey) {
    const step = explorationCellSize;
    const center = { x: (grid(point.x) + .5) * step, y: (grid(point.y) + .5) * step };
    if (this.center?.x === center.x && this.center.y === center.y) return;
    this.center = center;

    for (let row = grid(center.y - sightRadius); row <= grid(center.y + sightRadius); row++) {
      for (let col = grid(center.x - sightRadius); col <= grid(center.x + sightRadius); col++) {
        const x = col * step;
        const y = row * step;
        const id = key(col, row);
        if (this.cells.has(id) || !this.visible({ x: x + step / 2, y: y + step / 2 })) continue;
        const middle = survey(x + step / 2, y + step / 2);
        if (middle === undefined) continue;
        this.cells.set(id, { x, y, ground: samples.map(([dx, dy]) => survey(x + dx, y + dy) ?? middle) });
      }
    }
  }

  seen(point: Point) {
    return this.cells.has(key(grid(point.x), grid(point.y)));
  }

  visible(point: Point) {
    const center = this.center;
    return Boolean(center && (point.x - center.x) ** 2 + (point.y - center.y) ** 2 <= sightRadius ** 2);
  }
}
