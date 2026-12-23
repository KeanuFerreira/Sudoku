import { describe, expect, it } from "vitest";
import { DIFFICULTIES, isHarder, TECHNIQUES } from "../src/engine/difficulty";
import type { Difficulty } from "../src/engine/difficulty";
import { generatePuzzle } from "../src/engine/generate";
import { CELLS, formatGrid, parseGrid } from "../src/engine/grid";
import { solveByLogic } from "../src/engine/logic";
import { findSolutions } from "../src/engine/search";
import { isSolved, newGame } from "../src/game/game";
import { applyTip, findTip } from "../src/game/tips";

/** The same numbers for the same seed every time (mulberry32). */
const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

const GIVENS: Record<Difficulty, [number, number]> = {
  easy: [36, 44], medium: [30, 36], hard: [26, 30], expert: [24, 28], master: [23, 28],
};
const LEAST_STEPS: Record<Difficulty, number> = { easy: 1, medium: 3, hard: 2, expert: 2, master: 2 };

describe.each(DIFFICULTIES)("a generated %s puzzle", (difficulty) => {
  const puzzles = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => generatePuzzle(difficulty, randomFrom(seed)));
  const grids = puzzles.map(({ givens }) => parseGrid(givens));

  it("has the promised solution and no other", () => {
    for (const { givens, solution } of puzzles) {
      expect(findSolutions(parseGrid(givens)).map(formatGrid)).toEqual([solution]);
    }
  });
  it("can be solved by logic, needing that difficulty and nothing harder", () => {
    for (const [i, grid] of grids.entries()) {
      const path = solveByLogic(grid);
      expect(path.difficulty).toBe(difficulty);
      expect(formatGrid(path.board.values)).toBe(puzzles[i].solution);
      const atLevel = path.steps.filter(({ technique }) => TECHNIQUES[technique].difficulty === difficulty);
      expect(atLevel.length).toBeGreaterThanOrEqual(LEAST_STEPS[difficulty]);
    }
  });
  it("has a fitting number of givens, mirrored through the center", () => {
    const [fewest, most] = GIVENS[difficulty];
    for (const grid of grids) {
      const count = grid.filter(Boolean).length;
      expect(count).toBeGreaterThanOrEqual(fewest);
      expect(count).toBeLessThanOrEqual(most);
      expect(CELLS.filter((cell) => !grid[cell] !== !grid[80 - cell])).toEqual([]);
    }
  });
  it("depends only on the random numbers", () => {
    expect(generatePuzzle(difficulty, randomFrom(1))).toEqual(puzzles[0]);
    expect(new Set(puzzles.map(({ id }) => id)).size).toBe(puzzles.length);
  });
});

// Without a check for it, tips got stuck in the puzzles made from expert 130 and 172 and master 492, and needed
// a harder technique in the one from expert 14.
it.each<[Difficulty, number]>([["expert", 14], ["expert", 130], ["expert", 172], ["master", 492], ["hard", 1]])(
  "tips alone solve %s puzzle %i without going beyond its difficulty",
  (difficulty, seed) => {
    let game = newGame(generatePuzzle(difficulty, randomFrom(seed)));
    while (!isSolved(game)) {
      const tip = findTip(game)!;
      if (tip.kind !== "step") throw new Error(`Got stuck: ${tip.kind}`);
      expect(isHarder(TECHNIQUES[tip.step.technique].difficulty, difficulty)).toBe(false);
      game = applyTip(game, tip, true);
    }
  },
);
