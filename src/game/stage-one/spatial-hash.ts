export interface Bounds { left: number; top: number; right: number; bottom: number }

export class SpatialHash<T> {
  private readonly cells = new Map<string, T[]>();

  constructor(private readonly cellSize = 128) {}

  private visit({ left, top, right, bottom }: Bounds, use: (key: string) => boolean) {
    for (let y = Math.floor(top / this.cellSize); y <= Math.floor(bottom / this.cellSize); y++) {
      for (let x = Math.floor(left / this.cellSize); x <= Math.floor(right / this.cellSize); x++) {
        if (use(`${x},${y}`)) return true;
      }
    }
    return false;
  }

  add(value: T, bounds: Bounds) {
    this.visit(bounds, (key) => {
      const cell = this.cells.get(key);
      if (cell) cell.push(value);
      else this.cells.set(key, [value]);
      return false;
    });
  }

  some(bounds: Bounds, test: (value: T) => boolean) {
    return this.visit(bounds, (key) => this.cells.get(key)?.some(test) === true);
  }

  query(bounds: Bounds) {
    const result = new Set<T>();
    this.visit(bounds, (key) => {
      for (const item of this.cells.get(key) ?? []) result.add(item);
      return false;
    });
    return result;
  }
}
