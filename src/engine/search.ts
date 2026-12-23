import { ALL_DIGITS, boxOf, columnOf, digitsIn, rowOf, sizeOf } from "./grid";
import type { Values } from "./grid";

/**
 * Finds up to `limit` solutions by search rather than human logic. Used to prove that a puzzle has exactly one.
 * Always fills the most constrained cell next, which keeps a uniqueness check well under a millisecond.
 */
export function findSolutions(grid: Values, limit = 2): number[][] {
  const values = [...grid];
  const rows = new Array<number>(9).fill(0);
  const columns = new Array<number>(9).fill(0);
  const boxes = new Array<number>(9).fill(0);
  const empty: number[] = [];
  const solutions: number[][] = [];

  for (let cell = 0; cell < 81; cell++) {
    if (!values[cell]) {
      empty.push(cell);
      continue;
    }
    const mask = 1 << (values[cell] - 1);
    if ((rows[rowOf(cell)] | columns[columnOf(cell)] | boxes[boxOf(cell)]) & mask) return [];
    rows[rowOf(cell)] |= mask;
    columns[columnOf(cell)] |= mask;
    boxes[boxOf(cell)] |= mask;
  }

  // Cells before `depth` in `empty` are filled; the rest are still open.
  const search = (depth: number) => {
    if (depth === empty.length) {
      solutions.push([...values]);
      return;
    }
    let best = depth;
    let bestOptions = 0;
    let bestCount = 10;
    for (let k = depth; k < empty.length && bestCount > 1; k++) {
      const cell = empty[k];
      const options = ALL_DIGITS & ~(rows[rowOf(cell)] | columns[columnOf(cell)] | boxes[boxOf(cell)]);
      const count = sizeOf(options);
      if (count < bestCount) [best, bestOptions, bestCount] = [k, options, count];
    }
    if (bestCount === 0) return;

    const cell = empty[best];
    [empty[best], empty[depth]] = [empty[depth], cell];
    const [r, c, b] = [rowOf(cell), columnOf(cell), boxOf(cell)];
    for (const digit of digitsIn(bestOptions)) {
      const mask = 1 << (digit - 1);
      values[cell] = digit;
      rows[r] |= mask;
      columns[c] |= mask;
      boxes[b] |= mask;
      search(depth + 1);
      rows[r] ^= mask;
      columns[c] ^= mask;
      boxes[b] ^= mask;
      if (solutions.length >= limit) break;
    }
    values[cell] = 0;
    [empty[best], empty[depth]] = [empty[depth], empty[best]];
  };

  search(0);
  return solutions;
}

export const hasUniqueSolution = (grid: Values) => findSolutions(grid, 2).length === 1;
