import { shuffled } from "../generate";
import type { Random } from "../generate";
import { cellAt, CELLS, columnOf, DIGITS, rowOf } from "../grid";
import type { Values } from "../grid";

/**
 * The same position with another look. Rows and columns trade places within their three, the threes trade places, the
 * board may lie on its side, and the digits swap names. None of this changes what follows from the digits, so a
 * technique that applies still does, only somewhere else and with other digits.
 */
export function redraw(values: Values, random: Random): number[] {
  const lines = () => shuffled([0, 1, 2], random).flatMap((three) => shuffled([0, 1, 2], random).map((i) => three * 3 + i));
  const [rows, columns, isTurned] = [lines(), lines(), random() < 0.5];
  const names = [0, ...shuffled(DIGITS, random)];
  const next = CELLS.map(() => 0);
  for (const cell of CELLS) {
    const [row, column] = [rows[rowOf(cell)], columns[columnOf(cell)]];
    next[isTurned ? cellAt(column, row) : cellAt(row, column)] = names[values[cell]];
  }
  return next;
}

/** Numbers in no order, but the same ones for the same seed every time (mulberry32). */
export const randomFrom = (seed: number): Random => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
