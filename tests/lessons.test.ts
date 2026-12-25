import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { CellDigit, Step } from "../src/engine/board";
import { CLASSIC_TECHNIQUES } from "../src/engine/difficulty";
import { bit, CELLS, digitsIn, formatGrid, has, HOUSES, parseGrid, sizeOf } from "../src/engine/grid";
import { isLesson, LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { exerciseFor } from "../src/engine/learn/exercise";
import { explain } from "../src/engine/learn/explain";
import { POSITIONS } from "../src/engine/learn/positions";
import { redraw } from "../src/engine/learn/redraw";
import { isRuledOutBy, waysOf } from "../src/engine/learn/ways";
import { FINDERS, nextStep } from "../src/engine/logic";
import { findSolutions } from "../src/engine/search";
import { GIVENS, randomFrom, SOLUTION } from "./helpers";

it("has a lesson for every technique that needs notes, and for no other", () => {
  const singles = ["full-house", "hidden-single", "naked-single"];
  expect([...LESSONS].sort()).toEqual(CLASSIC_TECHNIQUES.filter((id) => !singles.includes(id)).sort());
  expect(isLesson("x-wing")).toBe(true);
  expect(isLesson("naked-single")).toBe(false);
});

describe("redraw", () => {
  it("keeps the rules: a solved grid stays one", () => {
    const values = redraw(parseGrid(SOLUTION), randomFrom(1));
    expect(HOUSES.filter((house) => new Set(house.map((cell) => values[cell])).size !== 9)).toEqual([]);
  });
  it("keeps the puzzle: as many givens, and one solution", () => {
    const values = redraw(parseGrid(GIVENS), randomFrom(2));
    expect(values.filter(Boolean)).toHaveLength(parseGrid(GIVENS).filter(Boolean).length);
    expect(findSolutions(values)).toHaveLength(1);
  });
  it("looks different every time", () => {
    const random = randomFrom(3);
    const looks = Array.from({ length: 20 }, () => formatGrid(redraw(parseGrid(GIVENS), random)));
    expect(new Set(looks).size).toBe(20);
  });
});

const notesOn = (board: Board): CellDigit[] =>
  CELLS.flatMap((cell) => digitsIn(board.candidates[cell]).map((digit) => ({ cell, digit })));
const idOf = ({ cell, digit }: CellDigit) => cell * 10 + digit;
const sorted = (notes: readonly CellDigit[]) => notes.map(idOf).sort((a, b) => a - b);
/** All that a step rules out, which can be more than the step says. */
const outBy = (step: Step, board: Board) => {
  const ways = waysOf(step, board);
  return notesOn(board).filter((note) => ways.every((way) => isRuledOutBy(way, note, board)));
};

/** All that any XY-Chain rules out. */
function outByChains(board: Board): CellDigit[] {
  const { candidates } = board;
  const pairs = CELLS.filter((cell) => sizeOf(candidates[cell]) === 2);
  const out = new Map<number, CellDigit>();
  for (const start of pairs) for (const digit of digitsIn(candidates[start])) {
    const chain = [start];
    const extend = (from: number) => {
      const last = chain.at(-1)!;
      const forced = candidates[last] & ~from;
      if (chain.length > 1 && forced === bit(digit)) {
        for (const cell of CELLS) {
          if (chain.includes(cell) || !board.allows(cell, digit) || !board.sees(cell, start) || !board.sees(cell, last)) continue;
          out.set(idOf({ cell, digit }), { cell, digit });
        }
      }
      for (const next of pairs) {
        if (chain.includes(next) || !(candidates[next] & forced) || !board.sees(last, next)) continue;
        chain.push(next);
        extend(forced);
        chain.pop();
      }
    };
    extend(bit(digit));
  }
  return [...out.values()];
}

/** Every board of a lesson, as it is and redrawn. */
function* boardsFor(lesson: Lesson, which: ("led" | "practice")[] = ["led", "practice"], redraws = 2) {
  const random = randomFrom(LESSONS.indexOf(lesson) + 1);
  for (const position of which.flatMap((part) => POSITIONS[lesson][part])) {
    const values = parseGrid(position);
    yield Board.from(values);
    for (let i = 0; i < redraws; i++) yield Board.from(redraw(values, random));
  }
}

describe.each(LESSONS)("the boards for %s", (lesson) => {
  it("are all different, with one solution each", () => {
    const { led, practice } = POSITIONS[lesson];
    expect(practice.length).toBeGreaterThanOrEqual(6);
    expect(new Set([...led, ...practice]).size).toBe(led.length + practice.length);
    expect([...led, ...practice].filter((position) => findSolutions(parseGrid(position)).length !== 1)).toEqual([]);
  });

  it("come up once each, and then again in another look", () => {
    const { led, practice } = POSITIONS[lesson];
    const count = led.length + practice.length;
    const boardAt = (index: number) => formatGrid(exerciseFor(lesson, index).board.values);
    const boards = Array.from({ length: count + practice.length }, (_, index) => boardAt(index));
    expect(boards.slice(0, count).sort()).toEqual([...led, ...practice].sort());
    expect(new Set(boards).size).toBe(boards.length);
    expect(boardAt(count)).toBe(boards[count]);
  });

  it("are others in the mix", () => {
    const boardsOf = (isMixed: boolean) =>
      Array.from({ length: 30 }, (_, index) => formatGrid(exerciseFor(lesson, index, isMixed).board.values));
    expect(new Set([...boardsOf(false), ...boardsOf(true)]).size).toBe(60);
  });

  it("have the technique as the easiest step, however they are drawn", () => {
    for (const board of boardsFor(lesson)) expect(nextStep(board)!.technique).toBe(lesson);
  });

  // Where only one cell has a third note left, there always is a chain, too.
  it.skipIf(lesson === "bug-plus-one")("leave nothing else to find in practice", () => {
    for (const board of boardsFor(lesson, ["practice"])) {
      const answer = new Set(outBy(nextStep(board)!, board).map(idOf));
      const steps = LESSONS.map((technique) => FINDERS[technique](board)).filter((step) => step !== null);
      expect(steps.flatMap((step) => outBy(step, board)).filter((note) => !answer.has(idOf(note)))).toEqual([]);
    }
  });

  // The finder stops at the shortest chain, but a player may find any.
  it.skipIf(lesson === "bug-plus-one")("leave no other XY-Chain to find in practice, however long", () => {
    for (const board of boardsFor(lesson, ["practice"], 0)) {
      const answer = new Set(outBy(nextStep(board)!, board).map(idOf));
      expect(outByChains(board).filter((note) => !answer.has(idOf(note)))).toEqual([]);
    }
  });

  it("have one answer in practice, however they are drawn", () => {
    // With a second place for the technique, some drawings would lead to that one first.
    for (const position of POSITIONS[lesson].practice) {
      const random = randomFrom(5);
      const sizes = Array.from({ length: 12 }, () => nextStep(Board.from(redraw(parseGrid(position), random)))!.eliminations.length);
      expect(new Set(sizes).size).toBe(1);
    }
  });
});

it("Simple Coloring practices each of its two rules right after the walkthrough", () => {
  const { led, practice } = POSITIONS["simple-coloring"];
  const isClashOn = (position: string) => isClash(nextStep(Board.from(parseGrid(position)))!);
  expect(led.map(isClashOn)).toEqual([false, true]);
  expect(practice.slice(0, 2).map(isClashOn)).toEqual([false, true]);
});

/** The step of a lesson on many boards, with everything the lesson makes of it. */
function* stepsFor(lesson: Lesson) {
  for (const board of boardsFor(lesson)) {
    const step = FINDERS[lesson](board)!;
    const [solution] = findSolutions(board.values, 1);
    const isRight = ({ cell, digit }: CellDigit) => solution[cell] === digit;
    yield { board, step, isRight, ways: waysOf(step, board), ...explain(step, board) };
  }
}
const isClash = ({ technique, houses }: Step) => technique === "simple-coloring" && houses.length > 0;

describe.each(LESSONS)("the explanation of %s", (lesson) => {
  it("looks first, then shows the pattern, says why it works and leaves the conclusion for last", () => {
    for (const { step, stages, turn, result } of stepsFor(lesson)) {
      expect(stages.map(({ beat }) => beat).join(" ")).toMatch(/^look( look)*( pattern)+( why)+$/);
      expect([...stages, turn].flatMap(({ eliminations }) => eliminations)).toEqual([]);
      if (lesson !== "bug-plus-one") expect(result.eliminations).toEqual(step.eliminations);
    }
  });

  it("only says and shows what is true", () => {
    for (const { board, step, stages, turn, result, isRight } of stepsFor(lesson)) {
      for (const { text, key, other, eliminations, lines, cases } of [...stages, turn, result]) {
        for (const said of [text, ...cases.map((shown) => shown.text)]) expect(said).not.toMatch(/undefined|null|NaN| {2}|\d\d/);
        const shown = [...key, ...other, ...eliminations, ...lines.flatMap(({ from, to }) => [from, to]), ...cases.flatMap(({ right }) => right)];
        expect(shown.filter(({ cell, digit }) => !has(board.candidates[cell], digit))).toEqual([]);
        expect(eliminations.filter(isRight)).toEqual([]);
        for (const { kind, from, to } of lines) {
          const right = [from, to].filter(isRight).length;
          if (kind === "one") expect(right).toBe(1);
          else expect(right < 2 && from.digit === to.digit && board.sees(from.cell, to.cell)).toBe(true);
        }
        // The button of a case says what its text supposes.
        for (const { name, text } of cases) if (name.startsWith("It is ")) expect(text).toMatch(new RegExp(`Say [^.]* is ${name.slice(6)}\\.`));
        // The cases either are all the ways there are, or suppose something that can't be.
        if (!cases.length || cases[0].name === "One solution" || isClash(step)) continue;
        expect(cases.filter(({ right }) => right.every(isRight))).toHaveLength(1);
      }
    }
  });

  it("asks for the notes that are out in every case, or says which ones it means", () => {
    for (const { board, turn, result } of stepsFor(lesson)) {
      expect(turn.text).toMatch(turn.cases.length ? /crossed out (both|all three) ways\? Tap them\.$/ : /Cross out /);
      if (!turn.cases.length) continue;
      const digits = new Set(result.eliminations.map(({ digit }) => digit));
      const out = notesOn(board).filter((note) => digits.has(note.digit) && turn.cases.every(({ right }) => isRuledOutBy(right, note, board)));
      expect(sorted(out)).toEqual(sorted(result.eliminations));
    }
  });

  it("covers every way the pattern can turn out, and each rules out the same notes", () => {
    for (const { board, step, ways, result, isRight } of stepsFor(lesson)) {
      expect(ways.filter((way) => way.every(isRight)).length).toBeGreaterThan(0);
      const out = outBy(step, board);
      expect(out.filter(isRight)).toEqual([]);
      // A digit that is certain also clears its row, column and box, which is more than the lesson asks for.
      const isCertain = isClash(step) || lesson === "bug-plus-one";
      if (isCertain) expect(sorted(out)).toEqual(expect.arrayContaining(sorted(result.eliminations)));
      else expect(sorted(out)).toEqual(sorted(result.eliminations));
    }
  });
});

it("counts the digits in a cell and in its sight as ruled out", () => {
  const board = Board.from(CELLS.map(() => 0));
  const way = [{ cell: 0, digit: 5 }];
  expect(isRuledOutBy(way, { cell: 0, digit: 3 }, board)).toBe(true);
  expect(isRuledOutBy(way, { cell: 8, digit: 5 }, board)).toBe(true);
  expect(isRuledOutBy(way, { cell: 8, digit: 3 }, board)).toBe(false);
  expect(isRuledOutBy(way, { cell: 0, digit: 5 }, board)).toBe(false);
});
