import { describe, expect, it, test } from "vitest";
import { Board } from "../src/engine/board";
import { generatePuzzle } from "../src/engine/generate";
import { bit, cellAt, CELLS, columnOf, has, houseName, HOUSES, parseGrid, PEERS, rowOf } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { FINDERS, solveByLogic } from "../src/engine/logic";
import { boxes, CLASSIC, conflictsIn, digitsSeenBy } from "../src/engine/rules";
import type { Rules } from "../src/engine/rules";
import { findSolutions, hasUniqueSolution } from "../src/engine/search";
import { randomFrom } from "./helpers";

/** Rules in which cells also clash when they share one of the houses, or when `clash` says so. */
const layout = (houses: readonly (readonly Cell[])[], clash = (_a: Cell, _b: Cell) => false): Rules => ({
  houses,
  peers: CELLS.map((a) =>
    CELLS.filter((b) => a !== b && (clash(a, b) || houses.some((cells) => cells.includes(a) && cells.includes(b)))),
  ),
  houseName: (house) => (house < 27 ? houseName(house) : `extra ${house - 26}`),
});

/** Boxes that trade two cells with their neighbor on the right, so they share more or fewer than three with a line. */
const wobblyBoxes = () => {
  const box = CELLS.map((cell) => 3 * Math.floor(rowOf(cell) / 3) + Math.floor(columnOf(cell) / 3));
  for (const row of [0, 3, 6]) {
    for (const column of [2, 5]) {
      const [a, b] = [cellAt(row + 2, column), cellAt(row, column + 1)];
      [box[a], box[b]] = [box[b], box[a]];
    }
  }
  return HOUSES.slice(18).map((_, i) => CELLS.filter((cell) => box[cell] === i));
};

const isKnightMove = (a: Cell, b: Cell) => Math.abs((rowOf(a) - rowOf(b)) * (columnOf(a) - columnOf(b))) === 2;
const LAYOUTS: Record<string, Rules> = {
  diagonals: layout([
    ...HOUSES,
    CELLS.filter((cell) => rowOf(cell) === columnOf(cell)),
    CELLS.filter((cell) => rowOf(cell) + columnOf(cell) === 8),
  ]),
  "knight's moves": layout(HOUSES, isKnightMove),
  "irregular boxes": layout([...HOUSES.slice(0, 18), ...wobblyBoxes()]),
};

test("the test layout with nothing added is the classic one", () => {
  expect(layout(HOUSES).peers).toEqual(PEERS);
  expect(boxes(CLASSIC)).toEqual(CELLS.map((cell) => HOUSES.findIndex((cells, house) => house >= 18 && cells.includes(cell))));
});

describe.each(Object.entries(LAYOUTS))("%s", (_, rules) => {
  const puzzles = [1, 2, 3].map((seed) => generatePuzzle("easy", randomFrom(seed), rules));
  /** The same solutions with as few givens as the search allows, down to 24, so that harder techniques get a turn. */
  const sparse = puzzles.map(({ solution }) => {
    const grid = parseGrid(solution);
    for (const cell of CELLS.map((_, i) => (i * 31) % 81)) {
      if (grid.filter(Boolean).length === 24) break;
      const digit = grid[cell];
      grid[cell] = 0;
      if (!hasUniqueSolution(grid, rules)) grid[cell] = digit;
    }
    return { givens: grid, right: parseGrid(solution) };
  });

  it("generates puzzles that keep to the rules and have one solution", () => {
    for (const { givens, solution } of puzzles) {
      expect(conflictsIn(parseGrid(solution), rules)).toEqual([]);
      expect(findSolutions(parseGrid(givens), 2, rules)).toEqual([parseGrid(solution)]);
    }
  });

  it("needs its own rules: under the classic ones some of the puzzles no longer have one solution", () => {
    expect(sparse.some(({ givens }) => !hasUniqueSolution(givens))).toBe(true);
  });

  it("has no solution for a grid that breaks one of its own rules", () => {
    const [a, b] = CELLS.flatMap((a) => rules.peers[a].filter((b) => !PEERS[a].includes(b)).map((b) => [a, b]))[0];
    const grid = CELLS.map((cell) => (cell === a || cell === b ? 5 : 0));
    expect(findSolutions(grid, 1, rules)).toEqual([]);
    expect(conflictsIn(grid, rules)).toEqual([a, b]);
    expect(findSolutions(grid, 1)).toHaveLength(1);
  });

  it("never loses the solution, whichever technique is tried", () => {
    const tried = new Set<string>();
    for (const { givens, right } of sparse) {
      const board = Board.from(givens, undefined, rules);
      const { steps } = solveByLogic(givens, "master", rules);
      for (const step of steps) {
        for (const [technique, find] of Object.entries(FINDERS)) {
          // These two rest on there being nothing but rows, columns and square boxes, so the solver leaves them out.
          if (technique === "unique-rectangle" || technique === "bug-plus-one") continue;
          const found = find(board);
          if (found) tried.add(technique);
          for (const { cell, digit } of found?.placements ?? []) expect(right[cell], technique).toBe(digit);
          for (const { cell, digit } of found?.eliminations ?? []) expect(right[cell], technique).not.toBe(digit);
        }
        board.apply(step);
      }
      expect(steps.map((step) => step.technique)).not.toContain("unique-rectangle");
      expect(steps.map((step) => step.technique)).not.toContain("bug-plus-one");
    }
    // Otherwise this would prove little.
    expect(tried.size).toBeGreaterThan(8);
  });

  it("clears a placed digit from everything the cell sees", () => {
    const board = Board.from(CELLS.map(() => 0), undefined, rules);
    board.place(40, 5);
    for (const cell of CELLS) {
      if (cell === 40) continue;
      expect(has(board.candidates[cell], 5)).toBe(!rules.peers[40].includes(cell));
      expect(board.sees(40, cell)).toBe(rules.peers[40].includes(cell));
      expect(digitsSeenBy(cell, board.values, rules)).toBe(rules.peers[40].includes(cell) ? bit(5) : 0);
    }
    expect(board.clone().rules).toBe(rules);
  });
});
