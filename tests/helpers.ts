import type { Board, CellDigit } from "../src/engine/board";
import type { Puzzle } from "../src/engine/generate";
import { boxOf, CELLS, columnOf, DIGITS, formatGrid, houseName, HOUSES, parseGrid, rowOf } from "../src/engine/grid";
import type { Cell, Digit, House, Mask } from "../src/engine/grid";
import type { Clue } from "../src/engine/modes/clues";
import { makeRules } from "../src/engine/rules";
import { findSolutions } from "../src/engine/search";

/** A well-known easy puzzle with one solution. */
export const GIVENS = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
export const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
export const samplePuzzle: Puzzle = { id: "sample", givens: GIVENS, solution: SOLUTION, difficulty: "easy" };

export const puzzleFrom = (givens: string): Puzzle => ({
  id: givens, givens, solution: formatGrid(findSolutions(parseGrid(givens))[0]), difficulty: "easy",
});

/** A board with just these digits. */
export const withDigits = (digits: Record<Cell, Digit>) => CELLS.map((cell) => digits[cell] ?? 0);
/** Classic sudoku with these clues on top. */
export const withClues = (...clues: Clue[]) => makeRules({ mode: "thermo", houses: HOUSES, clues });

/** The 20 cells that share a row, column or box with each cell. */
export const PEERS = CELLS.map((a) =>
  CELLS.filter((b) => a !== b && (rowOf(a) === rowOf(b) || columnOf(a) === columnOf(b) || boxOf(a) === boxOf(b))),
);

/** True for two cells that share a side. */
export const isBeside = (a: Cell, b: Cell) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(columnOf(a) - columnOf(b)) === 1;

/** True for cells in one piece. */
export function isConnected(cells: readonly Cell[]) {
  const reached = new Set([cells[0]]);
  for (const cell of reached) for (const next of cells) if (isBeside(cell, next)) reached.add(next);
  return reached.size === cells.length;
}

/** The same numbers for the same seed every time (mulberry32). */
export const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

/** Whether all of these can be right at once, as far as one look tells: every other cell keeps a note, every digit a place. */
export function canAllBeRight(notes: readonly CellDigit[], board: Board) {
  const next = board.clone();
  for (const { cell, digit } of notes) {
    if (next.values[cell] ? next.values[cell] !== digit : !next.allows(cell, digit)) return false;
    if (!next.values[cell]) next.place(cell, digit);
  }
  return CELLS.every((cell) => next.values[cell] || next.candidates[cell])
    && HOUSES.every((cells) => DIGITS.every((digit) => cells.some((cell) => next.values[cell] === digit || next.allows(cell, digit))));
}

// For tests that read sentences back

export const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
/** The row, column or box that goes by this name, also at the start of a sentence. */
export const houseNamed = (name: string): House => [...HOUSES.keys()].find((house) => houseName(house) === name[0].toLowerCase() + name.slice(1))!;
export const placesFor = (board: Board, digit: Digit, house: House) => HOUSES[house].filter((cell) => board.allows(cell, digit));
export const unionOf = (masks: readonly Mask[]) => masks.reduce((union, mask) => union | mask, 0);

/** Every way to pick so many of these. */
export function choose<T>(items: readonly T[], count: number): T[][] {
  if (!count) return [[]];
  return items.flatMap((item, i) => choose(items.slice(i + 1), count - 1).map((rest) => [item, ...rest]));
}
