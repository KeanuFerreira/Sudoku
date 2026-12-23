import type { Random } from "../generate";
import { ALL_DIGITS, bit, CELLS, digitsIn, sizeOf } from "../grid";
import type { Cell, Mask, Values } from "../grid";
import type { Rules } from "../rules";
import { highest, narrow } from "./clues";

interface SearchOptions {
  /** Stops after this many solutions. */
  limit?: number;
  /** Tries digits in random order, for making a grid from nothing. */
  random?: Random;
  /** Gives up after this many guesses. */
  maxGuesses?: number;
}

interface SearchResult {
  solutions: number[][];
  /** False when the search gave up, so there may be more solutions. */
  isComplete: boolean;
}

/**
 * Finds solutions under any rules. Slower than the classic search in ../search, but still around a tenth of a
 * millisecond for a typical puzzle, because it draws all simple conclusions before it guesses.
 */
export const searchWithRules = (grid: Values, rules: Rules, options?: SearchOptions): SearchResult =>
  search(Uint16Array.from(grid, (digit) => (digit ? bit(digit) : ALL_DIGITS)), rules, options);

/** True when the rest of the grid proves the digit in a cell. False also when that takes too long to find out. */
export function isImplied(grid: Values, cell: Cell, rules: Rules, maxGuesses: number): boolean {
  const options = Uint16Array.from(grid, (digit) => (digit ? bit(digit) : ALL_DIGITS));
  options[cell] = ALL_DIGITS & ~bit(grid[cell]);
  const { solutions, isComplete } = search(options, rules, { limit: 1, maxGuesses });
  return isComplete && !solutions.length;
}

function search(start: Uint16Array, rules: Rules, { limit = 2, random, maxGuesses = Infinity }: SearchOptions = {}): SearchResult {
  const solutions: number[][] = [];
  let guesses = 0;

  const explore = (options: Uint16Array, settled: Uint8Array) => {
    if (!conclude(options, settled, rules)) return;
    const cell = mostConstrained(options, settled, random);
    if (cell === undefined) {
      solutions.push(Array.from(options, highest));
      return;
    }
    const digits = digitsIn(options[cell]);
    for (const digit of random ? shuffled(digits, random) : digits) {
      if (++guesses > maxGuesses) return;
      const next = options.slice();
      next[cell] = bit(digit);
      explore(next, settled.slice());
      if (solutions.length >= limit) return;
    }
  };

  explore(start, new Uint8Array(81));
  return { solutions, isComplete: guesses <= maxGuesses };
}

/** Applies singles and clues until nothing changes. `settled` marks cells already dealt with. False on a dead end. */
function conclude(options: Uint16Array, settled: Uint8Array, rules: Rules): boolean {
  for (;;) {
    let changed = false;
    for (let cell = 0; cell < 81; cell++) {
      if (settled[cell]) continue;
      const mask = options[cell];
      if (!mask) return false;
      if (mask & (mask - 1)) continue;
      settled[cell] = 1;
      changed = true;
      for (const peer of rules.peers[cell]) if (!(options[peer] &= ~mask)) return false;
    }
    if (changed) continue;

    for (const clue of rules.clues) {
      const before = total(clue.cells, options);
      if (!narrow(clue, options)) return false;
      if (total(clue.cells, options) !== before) changed = true;
    }
    if (changed) continue;

    for (const house of rules.houses) {
      let once = 0;
      let twice = 0;
      for (const cell of house) {
        twice |= once & options[cell];
        once |= options[cell];
      }
      if (once !== ALL_DIGITS) return false;
      const single = once & ~twice;
      for (const cell of house) {
        const mask = options[cell] & single;
        if (!mask || mask === options[cell]) continue;
        if (mask & (mask - 1)) return false; // Two digits with this cell as their only spot.
        options[cell] = mask;
        changed = true;
      }
    }
    if (!changed) return true;
  }
}

/** Options only ever shrink, so a clue changed something exactly when this sum did. */
function total(cells: readonly number[], options: Uint16Array) {
  let sum = 0;
  for (const cell of cells) sum += options[cell];
  return sum;
}

function mostConstrained(options: Uint16Array, settled: Uint8Array, random?: Random): number | undefined {
  let best: number | undefined;
  let fewest = 10;
  for (const cell of CELLS) {
    if (settled[cell]) continue;
    const size = sizeOf(options[cell] as Mask);
    if (size < fewest || (random && size === fewest && random() < 0.3)) [best, fewest] = [cell, size];
  }
  return best;
}

export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
