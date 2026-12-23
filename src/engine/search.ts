import { ALL_DIGITS, bit, CELLS, columnHouse, digitsIn, rowHouse, sizeOf } from "./grid";
import type { Cell, Digit, House, Mask, Values } from "./grid";
import { boxes, CLASSIC, perRules } from "./rules";
import type { Rules } from "./rules";

// Looked up rather than worked out: making a puzzle asks for these millions of times.
const ROW = CELLS.map(rowHouse);
const COLUMN = CELLS.map(columnHouse);

/** What rules out digits in each cell besides its row, column and box. Null when nothing does, as in classic. */
const extrasOf = perRules((rules): { extras: { houses: House[]; peers: Cell[] }[] | null } => {
  const { houses, peers } = rules;
  const extras = CELLS.map((cell) => {
    const own = houses.flatMap((cells, house) => (cells.includes(cell) ? [house] : []));
    return {
      houses: own.filter((house) => house >= 27),
      peers: peers[cell].filter((peer) => !own.some((house) => houses[house].includes(peer))),
    };
  });
  return { extras: extras.some((extra) => extra.houses.length || extra.peers.length) ? extras : null };
});

/**
 * Finds up to `limit` solutions by search rather than human logic. Used to prove that a puzzle has exactly one.
 * Always fills the most constrained cell next, which keeps a uniqueness check well under a millisecond.
 * `inOrder` decides which digit to try first.
 */
export function findSolutions(
  grid: Values, limit = 2, rules: Rules = CLASSIC, inOrder: (digits: readonly Digit[]) => readonly Digit[] = (d) => d,
): number[][] {
  const box = boxes(rules);
  const { extras } = extrasOf(rules);
  const values = [...grid];
  /** The digits each house already has. */
  const used: Mask[] = rules.houses.map(() => 0);
  const empty: Cell[] = [];
  const solutions: number[][] = [];

  const optionsOf = (cell: Cell): Mask => {
    let seen = used[ROW[cell]] | used[COLUMN[cell]] | used[box[cell]];
    if (extras) {
      for (const house of extras[cell].houses) seen |= used[house];
      for (const peer of extras[cell].peers) if (values[peer]) seen |= bit(values[peer]);
    }
    return ALL_DIGITS & ~seen;
  };
  /** Adds a digit to the houses of a cell, or takes it out again. */
  const toggle = (cell: Cell, mask: Mask) => {
    used[ROW[cell]] ^= mask;
    used[COLUMN[cell]] ^= mask;
    used[box[cell]] ^= mask;
    if (extras) for (const house of extras[cell].houses) used[house] ^= mask;
  };

  for (let cell = 0; cell < 81; cell++) {
    if (!values[cell]) {
      empty.push(cell);
      continue;
    }
    const mask = bit(values[cell]);
    if (!(optionsOf(cell) & mask)) return [];
    toggle(cell, mask);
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
      const options = optionsOf(empty[k]);
      const count = sizeOf(options);
      if (count >= bestCount) continue;
      best = k;
      bestOptions = options;
      bestCount = count;
    }
    if (bestCount === 0) return;

    const cell = empty[best];
    empty[best] = empty[depth];
    empty[depth] = cell;
    for (const digit of inOrder(digitsIn(bestOptions))) {
      const mask = bit(digit);
      values[cell] = digit;
      toggle(cell, mask);
      search(depth + 1);
      toggle(cell, mask);
      if (solutions.length >= limit) break;
    }
    values[cell] = 0;
    empty[depth] = empty[best];
    empty[best] = cell;
  };

  search(0);
  return solutions;
}

export const hasUniqueSolution = (grid: Values, rules: Rules = CLASSIC) => findSolutions(grid, 2, rules).length === 1;
