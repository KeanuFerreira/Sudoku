import { describe, expect, it } from "vitest";
import { Board, makeStep } from "../src/engine/board";
import { DIFFICULTIES, TECHNIQUE_IDS } from "../src/engine/difficulty";
import type { Technique } from "../src/engine/difficulty";
import { ALL_DIGITS, bit, CELLS, columnOf, DIGITS, formatGrid, maskOf, parseGrid, rowOf } from "../src/engine/grid";
import type { Cell, Digit } from "../src/engine/grid";
import { FINDERS, nextStep, solveByLogic, techniquesFor } from "../src/engine/logic";
import type { Clue } from "../src/engine/modes/clues";
import { explainTwist } from "../src/engine/modes/explain";
import { generateTwist } from "../src/engine/modes/generate";
import { DIAGONAL_RULES, KNIGHT_RULES } from "../src/engine/modes/layouts";
import { TWIST_MODES } from "../src/engine/modes/modes";
import { rulesFor } from "../src/engine/modes/rulesFor";
import { searchWithRules } from "../src/engine/modes/search";
import { CLASSIC, conflictsIn } from "../src/engine/rules";
import type { Rules } from "../src/engine/rules";
import { hasUniqueSolution } from "../src/engine/search";
import { decorateWithTip, plainLook } from "../src/game/session";
import { TECHNIQUE_TEXTS } from "../src/ui/guide/content";
import { GIVENS, isBeside, isConnected, randomFrom, SOLUTION, withClues, withDigits } from "./helpers";

const EMPTY = CELLS.map(() => 0);
/** True for two cells that share a side or a corner. */
const touches = (a: Cell, b: Cell) =>
  a !== b && Math.abs(rowOf(a) - rowOf(b)) < 2 && Math.abs(columnOf(a) - columnOf(b)) < 2;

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
  it("leave out what only holds in classic sudoku, and the guide says so", () => {
    const inTwists = techniquesFor(DIAGONAL_RULES);
    const classicOnly = techniquesFor(CLASSIC).filter((id) => !inTwists.includes(id));
    expect(classicOnly).toEqual(["unique-rectangle", "bug-plus-one"]);
    expect(TECHNIQUE_IDS.filter((id) => TECHNIQUE_TEXTS[id].limit)).toEqual(classicOnly);
  });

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
    const thermo = withClues({ kind: "thermo", cells: [0, 10, 20] });
    const step = stepWith("thermometer", thermo, { 0: [4, 6], 10: [2, 3, 5, 7], 20: [8, 9] });
    expect(step.eliminations).toEqual([{ cell: 10, digit: 2 }, { cell: 10, digit: 3 }]);
    expect(step.explanation).toBe("Digits rise from the bulb. Row 1, column 1 is at least 4, so row 2, column 2 has to be higher.");
  });
  it("follows a thermometer from the limit that the notes show", () => {
    const thermo = withClues({ kind: "thermo", cells: [0, 10, 20] });
    // The 8 goes from the second cell, and with it the 7 from the first. Only the reason for the 8 can be seen.
    expect(stepWith("thermometer", thermo, { 0: [3, 7], 10: [4, 6, 8], 20: [6, 8] }).explanation).toBe(
      "Digits rise from the bulb. Row 3, column 3 is at most 8, so row 2, column 2 has to be lower. " +
      "The other crossed-out note doesn't fit either.",
    );
    expect(stepWith("thermometer", thermo, { 0: [3, 4], 10: [2, 3, 5], 20: [4, 5, 6] }).explanation).toBe(
      "Digits rise from the bulb. Row 1, column 1 is at least 3, so row 2, column 2 has to be higher. " +
      "The other crossed-out notes don't fit either.",
    );
  });
  it.each<[string, Record<Cell, Digit[]>, string]>([
    ["all of them, up to the limit", { 0: [4, 6], 10: [2, 4, 5, 7], 20: [8, 9] }, ""],
    ["all of them, down to the limit", { 0: [1, 2], 10: [3, 5, 6], 20: [5] }, ""],
    ["not the one at the other end of the cell", { 0: [4], 10: [3, 5, 8], 20: [6, 8] }, "note doesn't"],
    ["not the one in another cell", { 0: [4], 10: [3, 5], 20: [3, 6] }, "note doesn't"],
    ["not the two in another cell", { 0: [4], 10: [3, 5], 20: [3, 4, 6] }, "notes don't"],
  ])("knows which crossed-out notes a limit on a thermometer explains: %s", (_, notes, others) => {
    const { explanation } = stepWith("thermometer", withClues({ kind: "thermo", cells: [0, 10, 20] }), notes);
    expect(explanation.split(/(?:higher|lower)\./)[1]).toBe(others && ` The other crossed-out ${others} fit either.`);
  });
  it("uses the notes beside a dot", () => {
    const dot = withClues({ kind: "dot", cells: [0, 1] });
    const reason =
      "The digits beside a dot are one apart. If row 1, column 1 were 6, the cell across the dot would have to be 5 or 7, " +
      "which it can't be.";
    const step = stepWith("dot", dot, { 0: [2, 6], 1: [3, 8] });
    expect(step.eliminations).toEqual([{ cell: 0, digit: 6 }, { cell: 1, digit: 8 }]);
    expect(step.explanation).toBe(`${reason} The other crossed-out note doesn't fit either.`);
    expect(stepWith("dot", dot, { 0: [2, 6], 1: [3] }).explanation).toBe(reason);
  });
  it("uses the notes in a cage", () => {
    const cage = withClues({ kind: "cage", cells: [0, 1], sum: 10 });
    const reason = "These 2 cells add up to 10 with no repeats. With the notes left, that only works with 4 and 6.";
    const step = stepWith("cage", cage, { 0: [1, 4], 1: [6, 8] });
    expect(step.eliminations).toEqual([{ cell: 0, digit: 1 }, { cell: 1, digit: 8 }]);
    expect(step.explanation).toBe(`${reason} The crossed-out notes don't fit.`);
    expect(stepWith("cage", cage, { 0: [1, 4], 1: [6] }).explanation).toBe(`${reason} The crossed-out note doesn't fit.`);
  });
  it.each<[string, Cell[], number, Record<Cell, Digit[]>, string]>([
    ["the other cell of two", [0, 1], 8, { 0: [3, 5], 1: [3, 6] },
      "These 2 cells add up to 8 with no repeats. If row 1, column 1 were 3, the other cell would have to be 5, " +
      "which it can't be. The other crossed-out note doesn't fit either."],
    ["a repeat among the others", [0, 1, 2], 13, { 0: [2, 4], 1: [7, 9], 2: [2, 3] },
      "These 3 cells add up to 13 with no repeats. If row 1, column 1 were 2, the others would have to add up to 11, " +
      "which they can't without a repeat. The other crossed-out notes don't fit either."],
    ["one note when there are many ways", [0, 1, 2], 15, { 0: [1, 2, 3, 4, 5], 1: [2, 3, 4, 5], 2: [6, 7, 8] },
      "These 3 cells add up to 15 with no repeats. If row 1, column 1 were 1, the others would have to add up to 14, " +
      "which they can't."],
  ])("explains a crossed-out digit that fits elsewhere in the cage: %s", (_, cells, sum, notes, words) => {
    const step = stepWith("cage", withClues({ kind: "cage", cells, sum }), notes);
    expect(step.explanation).toBe(words);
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
  it("names the digits that the twist rules out in a cell", () => {
    const board = Board.from(withDigits({ 3: 1, 4: 2, 5: 3, 27: 4, 36: 5, 40: 6, 50: 7, 60: 8 }), undefined, DIAGONAL_RULES);
    const told = explainTwist(FINDERS["naked-single"](board)!, board);
    expect(told.explanation).toBe(
      "Row 1, column 1 can only be 9. Its row, column and box already have 1 to 5. " +
      "The diagonal from the top left already has 6 to 8.",
    );
    expect(told.area).toEqual([40, 50, 60]);
    // Shading them would give the move away.
    const backgroundOf = (stage: "nudge" | "full") =>
      decorateWithTip(EMPTY.map(() => plainLook(0, false)), { tip: { kind: "step", step: told, candidates: board.candidates }, stage }, board.rules)[60].background;
    expect([backgroundOf("nudge"), backgroundOf("full")]).toEqual(["plain", "tip-area"]);
  });
  it("tells which cells of a house the twist rules out, and what is behind the others", () => {
    const shaded = withClues(...[1, 2].map((cell): Clue => ({ kind: "even", cells: [cell] })));
    const limits = CELLS.map((cell) => (cell === 3 ? ALL_DIGITS & ~bit(5) : ALL_DIGITS));
    const [fives, step] = [{ 13: 5, 25: 5, 35: 5 }, makeStep({
      technique: "hidden-single", placements: [{ cell: 0, digit: 5 }], houses: [0], nudge: "", explanation: "",
    })];
    // Of the cells 3 to 8, the 5s see all but 7 and 8 as it stands here.
    const wordsWith = (digits: Record<Cell, Digit>, notes = limits) =>
      explainTwist(step, Board.from(withDigits(digits), notes, shaded)).explanation;
    expect(wordsWith(fives)).toBe(
      "In row 1, the only place for 5 is column 1. Row 1, column 2 and row 1, column 3 are shaded, so they only take even " +
      "digits. The others have a 5 in their row, column or box.",
    );
    expect(wordsWith({ 25: 5 })).toBe(
      "In row 1, the only place for 5 is column 1. Row 1, column 2 and row 1, column 3 are shaded, so they only take even " +
      "digits. Others have a 5 in their row, column or box. The notes rule out the rest.",
    );
  });
  describe("speak of the twist's way to see only where the argument needs it", () => {
    const wordsFor = (technique: Technique, rules: Rules, key: Cell[], other: Cell[], out: Cell) => {
      const notes = (cells: Cell[]) => cells.map((cell) => ({ cell, digit: 1 }));
      const step = makeStep({
        technique, key: notes(key), other: notes(other), eliminations: notes([out]), nudge: "", explanation: "So it goes.",
      });
      return explainTwist(step, Board.from(EMPTY, undefined, rules)).explanation;
    };
    it("in a Shared View", () => {
      const wordsOn = (spots: Cell[], out: Cell) => wordsFor("shared-view", DIAGONAL_RULES, spots, [], out);
      expect(wordsOn([1, 9], 80)).toBe("So it goes.");
      expect(wordsOn([40, 72], 80)).toBe("So it goes. Cells on the same diagonal see each other too.");
      // The two spots share a diagonal, but the note that goes sees them by its row and its column.
      expect(wordsOn([8, 72], 0)).toBe("So it goes.");
    });
    it("in a W-Wing", () => {
      const wordsWith = (links: Cell[], wings: Cell[], out: Cell) => wordsFor("w-wing", KNIGHT_RULES, links, wings, out);
      // Row 6, column 7 is a knight's move from one wing, but it sees the other along the row, and that is enough.
      expect(wordsWith([51, 60], [48, 58], 57)).toBe("So it goes.");
      expect(wordsWith([60, 51], [48, 58], 57)).toBe("So it goes.");
      expect(wordsWith([65, 66], [48, 58], 57)).toBe("So it goes. Cells a knight's move apart see each other too.");
    });
  });
});

it("throws away puzzles that don't need their twist", () => {
  // About one easy puzzle in twenty would be like that in these two modes.
  for (const mode of ["diagonal", "windows"] as const) {
    for (let seed = 0; seed < 40; seed++) {
      const { givens } = generateTwist(mode, "easy", randomFrom(seed));
      expect(hasUniqueSolution(parseGrid(givens)), `${mode} ${seed}`).toBe(false);
    }
  }
});

describe.each(TWIST_MODES)("a %s puzzle", (mode) => {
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

  it("always has five cells ready to be filled on easy, for a player who goes the way of the solver", () => {
    const board = Board.from(parseGrid(puzzles[0].givens), undefined, rulesFor(puzzles[0]));
    while (!board.isFull) {
      const only = board.houses.flatMap((_, house) => DIGITS.map((digit) => board.cellsFor(digit, house)).filter((spots) => spots.length === 1));
      const open = board.values.filter((value) => !value).length;
      expect(new Set(only.flat()).size).toBeGreaterThanOrEqual(Math.min(5, open));
      board.apply(nextStep(board, "easy")!);
    }
  });

  it("leads to a digit after three steps at most on medium", () => {
    const { givens, difficulty, ...twist } = puzzles[1];
    expect(difficulty).toBe("medium");
    const { steps } = solveByLogic(parseGrid(givens), "medium", rulesFor(twist));
    const kinds = steps.map(({ placements }) => (placements.length ? "digit" : "notes")).join(" ");
    expect(kinds).not.toContain("notes notes notes notes");
  });

  it("has clues that are drawn in one piece", () => {
    const clues = puzzles.flatMap((puzzle) => puzzle.clues ?? []);
    for (const { kind, cells } of clues) {
      if (kind === "dot" || kind === "cage") expect(isConnected(cells)).toBe(true);
      // Along a thermometer, only cells that follow one another touch. Otherwise nobody could tell where it runs.
      if (kind === "thermo") cells.forEach((a, i) => cells.forEach((b, j) => expect(touches(a, b)).toBe(Math.abs(i - j) === 1)));
    }
    for (const { clues = [] } of puzzles) {
      // One cell can have several dots, but it is only shaded once and only ever part of one thermometer or cage.
      const cells = clues.flatMap(({ kind, cells }) => (kind === "dot" ? [] : cells));
      expect(new Set(cells).size).toBe(cells.length);
      const steps = clues.flatMap(({ kind, cells }) => (kind === "thermo" ? cells.slice(1).map((cell, i) => [cells[i], cell]) : []));
      const middles = steps.filter(([a, b]) => !isBeside(a, b)).map(([a, b]) => a + b);
      expect(new Set(middles).size).toBe(middles.length); // Two diagonal steps that cross have the same middle.
    }
  });

  it("gets a reminder of the twist in the nudge whenever a tip speaks of it", () => {
    const reminders = new Set<string>();
    for (const puzzle of puzzles) {
      const rules = rulesFor(puzzle);
      const board = Board.from(parseGrid(puzzle.givens), undefined, rules);
      for (const step of solveByLogic(board.values, "master", rules).steps) {
        const { nudge, explanation } = explainTwist(step, board);
        if (step.placements.length && explanation !== step.explanation) reminders.add(nudge.slice(step.nudge.length));
        board.apply(step);
      }
    }
    // Jigsaws have rows, columns and boxes like any other sudoku.
    expect([...reminders]).toEqual(mode === "jigsaw" ? [] : [expect.stringMatching(/^ Mind the [a-z' ]+\.$/)]);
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
