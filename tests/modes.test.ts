import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import { DIFFICULTIES } from "../src/engine/difficulty";
import { bit, CELLS, formatGrid, HOUSES, maskOf, parseGrid } from "../src/engine/grid";
import { solveByLogic } from "../src/engine/logic";
import { clueConflicts } from "../src/engine/modes/clues";
import type { Clue } from "../src/engine/modes/clues";
import { explainTwist } from "../src/engine/modes/explain";
import { generateTwist } from "../src/engine/modes/generate";
import { bendBoxes, DIAGONAL_RULES, jigsawRules, KNIGHT_RULES, WINDOWS_RULES } from "../src/engine/modes/layouts";
import { MODES } from "../src/engine/modes/modes";
import { rulesFor } from "../src/engine/modes/rulesFor";
import { searchWithRules } from "../src/engine/modes/search";
import { TWIST_FINDERS } from "../src/engine/modes/techniques";
import { CLASSIC, conflictsIn, digitsSeenBy, makeRules } from "../src/engine/rules";
import type { Rules } from "../src/engine/rules";
import { hasUniqueSolution } from "../src/engine/search";
import { GIVENS, SOLUTION } from "./helpers";

const TWISTS = MODES.filter((mode) => mode !== "classic");

/** Repeatable random numbers. */
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x297a2d39) | 0;
    return (Math.imul(seed ^ (seed >>> 12), 0x297a2d39) >>> 0) / 2 ** 32;
  };
}

const EMPTY = CELLS.map(() => 0);
const withDigits = (digits: Record<number, number>) => EMPTY.map((_, cell) => digits[cell] ?? 0);
const withClues = (...clues: Clue[]) => makeRules({ mode: "thermo", houses: HOUSES, clues });
/** The digits still possible in a cell, going by the digits on the board. */
const possible = (cell: number, digits: Record<number, number>, rules: Rules) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !(digitsSeenBy(cell, withDigits(digits), rules) & bit(digit)));

describe("rules", () => {
  it("adds the diagonals", () => {
    expect(DIAGONAL_RULES.sees(0, 80)).toBe(true);
    expect(DIAGONAL_RULES.sees(8, 72)).toBe(true);
    expect(DIAGONAL_RULES.sees(1, 79)).toBe(false);
    expect(DIAGONAL_RULES.houseName(27)).toBe("the diagonal from the top left");
  });
  it("adds four windows that cross the boxes", () => {
    expect(WINDOWS_RULES.houses[27]).toEqual([10, 11, 12, 19, 20, 21, 28, 29, 30]);
    expect(WINDOWS_RULES.houses).toHaveLength(31);
    expect(WINDOWS_RULES.sees(10, 30)).toBe(true);
    expect(CLASSIC.sees(10, 30)).toBe(false);
  });
  it("adds the knight's moves", () => {
    const fromCenter = KNIGHT_RULES.peers[40].filter((cell) => !CLASSIC.sees(40, cell));
    expect(fromCenter).toEqual([21, 23, 29, 33, 47, 51, 57, 59]);
    // From a corner, both moves end outside the box.
    expect(KNIGHT_RULES.peers[0].filter((cell) => !CLASSIC.sees(0, cell))).toEqual([]);
    expect(KNIGHT_RULES.sees(2, 13)).toBe(true);
  });
  it("bends the boxes into nine connected shapes and forgets the usual boxes", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const regions = bendBoxes(seeded(seed));
      const rules = jigsawRules(regions);
      for (const shape of rules.houses.slice(18)) {
        expect(shape).toHaveLength(9);
        const reached = new Set([shape[0]]);
        for (const cell of reached) {
          for (const next of shape) {
            const isBeside = Math.abs(next - cell) === 9 || (Math.abs(next - cell) === 1 && Math.floor(next / 9) === Math.floor(cell / 9));
            if (isBeside) reached.add(next);
          }
        }
        expect(reached.size).toBe(9);
      }
      expect(CELLS.some((a) => CELLS.some((b) => CLASSIC.sees(a, b) && !rules.sees(a, b)))).toBe(true);
    }
  });
});

describe("clues", () => {
  const thermo = withClues({ kind: "thermo", cells: [0, 10, 20, 30] });
  const dot = withClues({ kind: "dot", cells: [40, 41] });
  const cage = withClues({ kind: "cage", cells: [0, 1, 9], sum: 9 });

  it("leaves room for the rest of a thermometer", () => {
    expect(possible(0, {}, thermo)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(possible(30, {}, thermo)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(possible(20, { 10: 5 }, thermo)).toEqual([6, 7, 8]);
    expect(possible(0, { 20: 4 }, thermo)).toEqual([1, 2]);
  });
  it("keeps the digits beside a dot one apart", () => {
    expect(possible(41, { 40: 5 }, dot)).toEqual([4, 6]);
    expect(possible(41, { 40: 9 }, dot)).toEqual([8]);
    expect(possible(41, {}, dot)).toHaveLength(9);
  });
  it("only allows digits that can still add up to the cage's sum", () => {
    expect(possible(0, {}, cage)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(possible(0, { 1: 5 }, cage)).toEqual([1, 3]);
    expect(possible(9, { 0: 2, 1: 4 }, cage)).toEqual([3]);
  });
  it("never repeats a digit in a cage that crosses a box", () => {
    const rules = withClues({ kind: "cage", cells: [2, 3, 11, 12], sum: 20 });
    expect(rules.sees(2, 12)).toBe(true);
    expect(possible(12, { 2: 7 }, rules)).not.toContain(7);
  });
  it("allows even digits only in shaded cells", () => {
    const rules = withClues({ kind: "even", cells: [4, 60] });
    expect(possible(60, {}, rules)).toEqual([2, 4, 6, 8]);
    expect(possible(4, { 5: 2 }, rules)).toEqual([4, 6, 8]);
  });
  it("blames the digits that break a clue, and nothing while it can still be met", () => {
    const [line] = thermo.clues;
    expect(clueConflicts(line, withDigits({ 0: 2, 20: 7 }))).toEqual([]);
    expect(clueConflicts(line, withDigits({ 0: 2, 10: 3, 20: 1 }))).toEqual([20]);
    expect(clueConflicts(line, withDigits({ 10: 6, 20: 5 }))).toEqual([10, 20]);
    expect(conflictsIn(withDigits({ 40: 3, 41: 7 }), dot)).toEqual([40, 41]);
    expect(conflictsIn(withDigits({ 0: 1, 1: 2, 9: 3 }), cage)).toEqual([0, 1, 9]);
    // Changing the 1 or the 2 alone can't mend this one.
    expect(conflictsIn(withDigits({ 0: 1, 1: 2, 9: 7 }), cage)).toEqual([9]);
  });
});

describe("search with rules", () => {
  it("agrees with the classic search", () => {
    const { solutions, isComplete } = searchWithRules(parseGrid(GIVENS), CLASSIC);
    expect(solutions.map(formatGrid)).toEqual([SOLUTION]);
    expect(isComplete).toBe(true);
  });
  it("says so when it gives up", () => {
    expect(searchWithRules(EMPTY, KNIGHT_RULES, { limit: 1000, maxGuesses: 30 }).isComplete).toBe(false);
  });
});

describe("twist techniques", () => {
  it("finds a cell that sees every spot for a digit", () => {
    // Three cells below see one spot in the usual way and are a knight's move from the other, or from both.
    const limits = CELLS.map((cell) => (cell < 9 && cell !== 1 && cell !== 3 ? 0x1ff & ~bit(5) : 0x1ff));
    const step = TWIST_FINDERS["shared-view"](Board.from(EMPTY, limits, KNIGHT_RULES))!;
    expect(step.eliminations.map(({ cell }) => cell)).toEqual([10, 12, 20]);
    expect(step.explanation).toBe(
      "In row 1, 5 only fits in column 2 or 4. " +
      "The cells with a struck-out 5 see both of them, counting the knight's move, so they can't hold it.",
    );
  });
  it("uses notes on a thermometer, beside a dot and in a cage", () => {
    const limit = (cells: Record<number, number[]>) => CELLS.map((cell) => (cells[cell] ? maskOf(cells[cell]) : 0x1ff));
    const removed = (rules: Rules, technique: keyof typeof TWIST_FINDERS, notes: Record<number, number[]>) =>
      TWIST_FINDERS[technique](Board.from(EMPTY, limit(notes), rules))?.eliminations;

    expect(removed(withClues({ kind: "thermo", cells: [0, 10, 20] }), "thermometer", { 0: [4, 6], 10: [2, 5, 7], 20: [8, 9] }))
      .toEqual([{ cell: 10, digit: 2 }]);
    expect(removed(withClues({ kind: "dot", cells: [0, 1] }), "dot", { 0: [2, 6], 1: [3, 8] }))
      .toEqual([{ cell: 0, digit: 6 }, { cell: 1, digit: 8 }]);
    expect(removed(withClues({ kind: "cage", cells: [0, 1], sum: 10 }), "cage", { 0: [1, 4], 1: [6, 8] }))
      .toEqual([{ cell: 0, digit: 1 }, { cell: 1, digit: 8 }]);
  });
  it("explains a single by the twist that proves it, and shades the evidence", () => {
    // In the top-left box the 7 can't go on the diagonal, which has one in the opposite corner.
    const digits = withDigits({ 80: 7, 12: 7, 1: 1, 2: 2, 18: 3, 19: 4 });
    const board = Board.from(digits, undefined, DIAGONAL_RULES);
    const step = {
      technique: "hidden-single" as const, placements: [{ cell: 6, digit: 7 }], eliminations: [], key: [], other: [],
      houses: [0], nudge: "Look at row 1.", explanation: "",
    };
    const told = explainTwist(step, board);
    expect(told.nudge).toBe("Look at row 1, and mind the diagonals.");
    expect(told.explanation).toContain("Row 1, column 1 is on the diagonal from the top left, which already has a 7.");
    expect(told.area).toEqual([80]);
  });
});

describe.each(TWISTS)("a %s puzzle", (mode) => {
  it.each(DIFFICULTIES)("made for %s has one solution, needs exactly that level, and needs the twist", (difficulty) => {
    const puzzle = generateTwist(mode, difficulty, seeded(3));
    const rules = rulesFor(puzzle);
    const givens = parseGrid(puzzle.givens);
    expect(searchWithRules(givens, rules).solutions.map(formatGrid)).toEqual([puzzle.solution]);
    expect(conflictsIn(parseGrid(puzzle.solution), rules)).toEqual([]);
    expect(hasUniqueSolution(givens)).toBe(false);

    const path = solveByLogic(givens, "master", rules);
    expect(path.difficulty).toBe(difficulty);
    expect(formatGrid(path.board.values)).toBe(puzzle.solution);
    // Saved games keep the puzzle as text, clues included.
    expect(conflictsIn(parseGrid(puzzle.solution), rulesFor(JSON.parse(JSON.stringify(puzzle))))).toEqual([]);
  });
});
