import { ALL_DIGITS, bit, digitsIn } from "../grid";
import type { Cell, Digit, Mask, Values } from "../grid";

/** A clue printed on the board. Plain data, so it can be saved with its puzzle. */
export type Clue =
  /** A shaded cell, which holds an even digit. Each one is a clue of its own, as they say nothing about one another. */
  | { readonly kind: "even"; readonly cells: readonly Cell[] }
  /** Digits rise from the first cell, the bulb, to the last. */
  | { readonly kind: "thermo"; readonly cells: readonly Cell[] }
  /** Two touching cells whose digits are one apart. */
  | { readonly kind: "dot"; readonly cells: readonly Cell[] }
  /** Different digits that add up to `sum`. */
  | { readonly kind: "cage"; readonly cells: readonly Cell[]; readonly sum: number };

/** The digits possible in each of the 81 cells. */
export type Options = { [cell: number]: Mask };

const EVEN_DIGITS: Mask = 0b010101010;
/** The digits one above or one below any digit of a set. */
export const neighborsOf = (mask: Mask): Mask => ((mask << 1) | (mask >> 1)) & ALL_DIGITS;
const above = (digit: Digit): Mask => (ALL_DIGITS << digit) & ALL_DIGITS;
const below = (digit: Digit): Mask => (1 << (digit - 1)) - 1;
export const lowest = (mask: Mask): Digit => 32 - Math.clz32(mask & -mask);
export const highest = (mask: Mask): Digit => 32 - Math.clz32(mask);

/**
 * Drops every digit that no filling of the clue can use, in place.
 * Returns false when the clue can't be filled at all; the options are then of no use.
 */
export function narrow(clue: Clue, options: Options): boolean {
  const { cells } = clue;
  switch (clue.kind) {
    case "even":
      return cells.every((cell) => (options[cell] &= EVEN_DIGITS) !== 0);
    case "dot": {
      const [a, b] = cells;
      options[a] &= neighborsOf(options[b]);
      options[b] &= neighborsOf(options[a]);
      return options[a] !== 0;
    }
    case "thermo": {
      for (let i = 1; i < cells.length; i++) {
        if (!(options[cells[i]] &= above(lowest(options[cells[i - 1]])))) return false;
      }
      for (let i = cells.length - 2; i >= 0; i--) {
        if (!(options[cells[i]] &= below(highest(options[cells[i + 1]])))) return false;
      }
      return true;
    }
    case "cage":
      return narrowCage(cells, clue.sum, options);
  }
}

function narrowCage(cells: readonly Cell[], sum: number, options: Options): boolean {
  const usable = cells.map(() => 0);
  const fill = (index: number, used: Mask, left: number): boolean => {
    if (index === cells.length) return left === 0;
    let fits = false;
    for (const digit of digitsIn(options[cells[index]] & ~used)) {
      if (digit > left) break;
      if (!fill(index + 1, used | bit(digit), left - digit)) continue;
      usable[index] |= bit(digit);
      fits = true;
    }
    return fits;
  };
  if (!fill(0, 0, sum)) return false;
  cells.forEach((cell, index) => (options[cell] = usable[index]));
  return true;
}

const scratch: Options = new Array<Mask>(81).fill(0);

/**
 * True when the clue can still be filled around the digits on the board, whatever the notes say.
 * `without` leaves one cell's digit out. Afterwards `scratch` holds the digits each cell of the clue could take.
 */
function canBeMet(clue: Clue, values: Values, without?: Cell): boolean {
  for (const cell of clue.cells) scratch[cell] = cell !== without && values[cell] ? bit(values[cell]) : ALL_DIGITS;
  return narrow(clue, scratch);
}

/**
 * Digits that a clue rules out in one of its cells, going by the other digits on the board.
 * When those already break the clue among themselves, this cell is not to blame and nothing is ruled out.
 */
export const ruledOutByClue = (clue: Clue, cell: Cell, values: Values): Mask =>
  canBeMet(clue, values, cell) ? ALL_DIGITS & ~scratch[cell] : 0;

/**
 * The filled cells to blame when the digits on the board break a clue. Empty while the clue can still be met.
 * The printed `givens` are always right, so they are never to blame.
 */
export function clueConflicts(clue: Clue, values: Values, givens?: Values): Cell[] {
  if (canBeMet(clue, values)) return [];
  const suspects = clue.cells.filter((cell) => values[cell] && !givens?.[cell]);
  const culprits = suspects.filter((cell) => canBeMet(clue, values, cell));
  return culprits.length ? culprits : suspects;
}

/** The cell of a cage that shows the sum: the first in reading order. */
export const sumCell = (cells: readonly Cell[]): Cell => Math.min(...cells);

/** Every mix of digits that fills a cage from the options given, each as a set. */
export function cageMixes(cells: readonly Cell[], sum: number, options: Options): Mask[] {
  const mixes = new Set<Mask>();
  const fill = (index: number, used: Mask, left: number) => {
    if (index === cells.length) {
      if (left === 0) mixes.add(used);
      return;
    }
    for (const digit of digitsIn(options[cells[index]] & ~used)) {
      if (digit > left) break;
      fill(index + 1, used | bit(digit), left - digit);
    }
  };
  fill(0, 0, sum);
  return [...mixes];
}
