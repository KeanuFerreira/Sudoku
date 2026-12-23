import { describe, expect, it } from "vitest";
import { Board, makeStep } from "../src/engine/board";
import { DIFFICULTIES } from "../src/engine/difficulty";
import type { Technique } from "../src/engine/difficulty";
import { ALL_DIGITS, bit, CELLS, formatGrid, HOUSES, maskOf, parseGrid } from "../src/engine/grid";
import type { Cell, Digit } from "../src/engine/grid";
import { FINDERS, solveByLogic, techniquesFor } from "../src/engine/logic";
import type { Clue } from "../src/engine/modes/clues";
import { explainTwist } from "../src/engine/modes/explain";
import { generateTwist } from "../src/engine/modes/generate";
import { DIAGONAL_RULES, KNIGHT_RULES } from "../src/engine/modes/layouts";
import { MODES } from "../src/engine/modes/modes";
import { rulesFor } from "../src/engine/modes/rulesFor";
import { searchWithRules } from "../src/engine/modes/search";
import { CLASSIC, conflictsIn, makeRules } from "../src/engine/rules";
import type { Rules } from "../src/engine/rules";
import { hasUniqueSolution } from "../src/engine/search";
import { GIVENS, randomFrom, SOLUTION } from "./helpers";

const TWISTS = MODES.filter((mode) => mode !== "classic");
const EMPTY = CELLS.map(() => 0);
const withDigits = (digits: Record<Cell, Digit>) => CELLS.map((cell) => digits[cell] ?? 0);
const withClues = (...clues: Clue[]) => makeRules({ mode: "thermo", houses: HOUSES, clues });

describe("search with rules", () => {
  it("agrees with the classic search", () => {
    const { solutions, isComplete } = searchWithRules(parseGrid(GIVENS), CLASSIC);
    expect(solutions.map(formatGrid)).toEqual([SOLUTION]);
    expect(isComplete).toBe(true);
  });
  it("finds nothing for a grid that breaks the rules", () => {
    expect(searchWithRules(withDigits({ 0: 5, 80: 5 }), CLASSIC, { limit: 1 }).solutions).toHaveLength(1);
    expect(searchWithRules(withDigits({ 0: 5, 80: 5 }), DIAGONAL_RULES, { limit: 1 }).solutions).toEqual([]);
  });
  it("says so when it gives up", () => {
    expect(searchWithRules(EMPTY, KNIGHT_RULES, { limit: 1000, maxGuesses: 30 }).isComplete).toBe(false);
  });
});

describe("twist techniques", () => {
  const stepWith = (technique: Technique, rules: Rules, notes: Record<Cell, Digit[]>) => {
    const limits = CELLS.map((cell) => (notes[cell] ? maskOf(notes[cell]) : ALL_DIGITS));
    return FINDERS[technique](Board.from(EMPTY, limits, rules))!;
  };

  it("finds a cell that sees every spot for a digit", () => {
    // Three cells below see one spot in the usual way and are a knight's move from the other, or from both.
    const limits = CELLS.map((cell) => (cell < 9 && cell !== 1 && cell !== 3 ? ALL_DIGITS & ~bit(5) : ALL_DIGITS));
    const board = Board.from(EMPTY, limits, KNIGHT_RULES);
    const step = FINDERS["shared-view"](board)!;
    expect(step.eliminations.map(({ cell }) => cell)).toEqual([10, 12, 20]);
    expect(explainTwist(step, board).explanation).toBe(
      "In row 1, the only places for 5 are the yellow notes. One of them has to be right, so any cell that sees both " +
      "can't be 5. Cells a knight's move apart see each other too.",
    );
  });
  it("uses the notes on a thermometer", () => {
    const step = stepWith("thermometer", withClues({ kind: "thermo", cells: [0, 10, 20] }), { 0: [4, 6], 10: [2, 5, 7], 20: [8, 9] });
    expect(step.eliminations).toEqual([{ cell: 10, digit: 2 }]);
    expect(step.explanation).toBe("Digits rise from the bulb. Row 1, column 1 is at least 4, so row 2, column 2 has to be higher.");
  });
  it("uses the notes beside a dot", () => {
    const step = stepWith("dot", withClues({ kind: "dot", cells: [0, 1] }), { 0: [2, 6], 1: [3, 8] });
    expect(step.eliminations).toEqual([{ cell: 0, digit: 6 }, { cell: 1, digit: 8 }]);
    expect(step.explanation).toBe(
      "The digits beside a dot are one apart. If row 1, column 1 were 6, the cell across the dot would have to be 5 or 7, " +
      "which it can't be. The other crossed-out notes don't fit either.",
    );
  });
  it("uses the notes in a cage", () => {
    const step = stepWith("cage", withClues({ kind: "cage", cells: [0, 1], sum: 10 }), { 0: [1, 4], 1: [6, 8] });
    expect(step.eliminations).toEqual([{ cell: 0, digit: 1 }, { cell: 1, digit: 8 }]);
    expect(step.explanation).toBe(
      "These 2 cells add up to 10. With the notes left, that only works with 4 and 6. The crossed-out notes don't fit.",
    );
  });
  it("explains a single by the twist that proves it, and shades the evidence", () => {
    // In row 1 the 7 can't go in the corner, because the diagonal has one at its other end.
    const board = Board.from(withDigits({ 80: 7, 12: 7, 1: 1, 2: 2, 18: 3, 19: 4 }), undefined, DIAGONAL_RULES);
    const step = makeStep({
      technique: "hidden-single", placements: [{ cell: 6, digit: 7 }], houses: [0], nudge: "Look at row 1.", explanation: "",
    });
    const told = explainTwist(step, board);
    expect(told.nudge).toBe("Look at row 1. Mind the diagonals.");
    expect(told.explanation).toContain("Row 1, column 1 is on the diagonal from the top left, which already has a 7.");
    expect(told.area).toEqual([80]);
  });
});

describe.each(TWISTS)("a %s puzzle", (mode) => {
  const puzzles = DIFFICULTIES.map((difficulty) => generateTwist(mode, difficulty, randomFrom(3)));

  it.each(puzzles)("made for $difficulty has one solution, needs exactly that level, and needs the twist", (puzzle) => {
    const rules = rulesFor(puzzle);
    const givens = parseGrid(puzzle.givens);
    expect(searchWithRules(givens, rules).solutions.map(formatGrid)).toEqual([puzzle.solution]);
    expect(conflictsIn(parseGrid(puzzle.solution), rules)).toEqual([]);
    expect(hasUniqueSolution(givens)).toBe(false);

    const path = solveByLogic(givens, "master", rules);
    expect(path.difficulty).toBe(puzzle.difficulty);
    expect(formatGrid(path.board.values)).toBe(puzzle.solution);
    // Saved games keep the puzzle as text, clues included.
    expect(conflictsIn(parseGrid(puzzle.solution), rulesFor(JSON.parse(JSON.stringify(puzzle))))).toEqual([]);
  });

  it("never loses the solution, whichever technique is tried", () => {
    const tried = new Set<Technique>();
    for (const puzzle of puzzles) {
      const rules = rulesFor(puzzle);
      const right = parseGrid(puzzle.solution);
      const board = Board.from(parseGrid(puzzle.givens), undefined, rules);
      for (const step of solveByLogic(board.values, "master", rules).steps) {
        for (const technique of techniquesFor(rules)) {
          const found = FINDERS[technique](board);
          if (found) tried.add(technique);
          for (const { cell, digit } of found?.placements ?? []) expect(right[cell], technique).toBe(digit);
          for (const { cell, digit } of found?.eliminations ?? []) expect(right[cell], technique).not.toBe(digit);
        }
        board.apply(step);
      }
    }
    // Otherwise this would prove little.
    expect(tried.size).toBeGreaterThan(12);
  });
});
