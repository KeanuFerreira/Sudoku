import type { Puzzle } from "../src/engine/generate";
import { formatGrid, parseGrid } from "../src/engine/grid";
import { findSolutions } from "../src/engine/search";

/** A well-known easy puzzle with one solution. */
export const GIVENS = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
export const SOLUTION = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
export const samplePuzzle: Puzzle = { id: "sample", givens: GIVENS, solution: SOLUTION, difficulty: "easy" };

export const puzzleFrom = (givens: string): Puzzle => ({
  id: givens, givens, solution: formatGrid(findSolutions(parseGrid(givens))[0]), difficulty: "easy",
});

/** The same numbers for the same seed every time (mulberry32). */
export const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
