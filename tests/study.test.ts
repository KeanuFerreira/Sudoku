import { describe, expect, it } from "vitest";
import type { CellDigit } from "../src/engine/board";
import { CELLS, digitsIn, DIGITS } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { exerciseFor } from "../src/engine/learn/exercise";
import { isRuledOutBy } from "../src/engine/learn/ways";
import type { Way } from "../src/engine/learn/ways";
import { inputOf, isDone, isLastStage, isOwnFind, newStudy, reduceStudy, searchOf, stageOf } from "../src/game/study";
import type { Study, StudyAction } from "../src/game/study";
import { canAllBeRight } from "./helpers";

const led = (lesson: Lesson, index = 0) => newStudy(exerciseFor(lesson, index), { mode: "led" });
const alone = (lesson: Lesson, index = 1) => newStudy(exerciseFor(lesson, index));
const run = (study: Study, ...actions: StudyAction[]) => actions.reduce(reduceStudy, study);
/** Goes through the stages by button, up to where only the answer is left. */
const untilTurn = (study: Study) => {
  const count = study.exercise.explanation.stages.length;
  for (let i = 0; i <= count && !isLastStage(study); i++) study = run(study, { type: "next" });
  expect(isLastStage(study)).toBe(true);
  return study;
};

/** Crosses notes out by taking their digit in hand. */
const cross = (notes: readonly CellDigit[]) =>
  notes.flatMap(({ cell, digit }): StudyAction[] => [{ type: "let-go" }, { type: "press", digit }, { type: "tap", cell }]);
const notesOn = ({ exercise: { board } }: Study): CellDigit[] =>
  CELLS.flatMap((cell) => digitsIn(board.candidates[cell]).map((digit) => ({ cell, digit })));
/** Notes that the pattern leaves alone. */
const safeNotes = (study: Study) => {
  const { board, ways } = study.exercise;
  return notesOn(study).filter((note) => ways.some((way) => !isRuledOutBy(way, note, board)));
};
const isRight = (way: Way, note: CellDigit) => way.some(({ cell, digit }) => cell === note.cell && digit === note.digit);
/** An exercise with more to cross out than it takes to show that you know. */
const large = () => alone("jellyfish");

describe("being led through a lesson", () => {
  it.each(LESSONS)("%s goes from stage to stage with a button, up to the player's turn, and back", (lesson) => {
    const start = led(lesson);
    const { stages, turn } = start.exercise.explanation;
    let study = start;
    for (const stage of stages) {
      expect(stageOf(study)).toBe(stage);
      expect(inputOf(study)).toBe(stage.search ? "search" : null);
      study = run(study, { type: "next" });
    }
    expect(stageOf(study)).toBe(turn);
    expect(inputOf(study)).toBe(turn.cases.length ? "cells" : "digits");
    expect(isLastStage(study)).toBe(true);
    expect(reduceStudy(study, { type: "next" })).toBe(study);
    for (const stage of [...stages].reverse()) {
      study = run(study, { type: "back" });
      expect(stageOf(study)).toBe(stage);
    }
    expect(reduceStudy(study, { type: "back" })).toBe(study);
  });

  it("doesn't take taps while it only shows something", () => {
    const study = led("x-wing");
    for (const action of [{ type: "tap", cell: 40 }, { type: "press", digit: 1 }, { type: "move", direction: "up" }, { type: "show" }] as const) {
      expect(reduceStudy(study, action)).toBe(study);
    }
  });

  it("shows one case at a time, and starts each stage with the first", () => {
    const { stages } = led("xy-wing").exercise.explanation;
    let study = led("xy-wing");
    while (!stageOf(study)!.cases.length) study = run(study, { type: "next" });
    expect(study.stage).toBe(stages.length);
    const other = run(study, { type: "choose-case", index: 1 });
    expect(other.case).toBe(1);
    expect(run(other, { type: "next" }).case).toBe(0);
  });
});

describe("searching for the pattern", () => {
  const start = run(led("x-wing"), { type: "next" });
  const { targets, objection } = searchOf(start)!;
  const wrong = CELLS.find((cell) => objection(cell, []))!;

  it("says why a tap is wrong, and goes on", () => {
    const study = run(start, { type: "tap", cell: wrong });
    expect(study.verdict).toEqual({ kind: "not-it", objection: objection(wrong, []) });
    expect(study).toMatchObject({ stage: start.stage, found: [] });
    // The next touch clears the message.
    expect(run(study, { type: "let-go" }).verdict).toBeNull();
  });

  it("opens the next stage once everything is found, in any order", () => {
    for (const [first, second] of [[0, 1], [1, 0]]) {
      const half = run(start, { type: "tap", cell: wrong }, { type: "tap", cell: targets[first][3] });
      expect(half).toMatchObject({ stage: start.stage, found: [first], verdict: { kind: "found", left: 1 } });
      // A second tap in the same row is still right, and finds nothing more.
      expect(run(half, { type: "tap", cell: targets[first][5] })).toEqual(half);
      expect(run(half, { type: "tap", cell: wrong }, { type: "tap", cell: targets[first][5] })).toEqual(half);
      expect(run(half, { type: "tap", cell: wrong }).verdict?.kind).toBe("not-it");
      const study = run(half, { type: "tap", cell: targets[second][0] });
      expect(study).toMatchObject({ stage: start.stage + 1, found: [], verdict: { kind: "found", left: 0 } });
      expect(inputOf(study)).toBeNull();
    }
  });

  it("starts again after a look back", () => {
    const study = run(start, { type: "tap", cell: targets[0][0] }, { type: "back" }, { type: "next" });
    expect(study).toMatchObject({ stage: start.stage, found: [], verdict: null });
  });

  it("follows a chain from cell to cell, and takes no other order", () => {
    const chain = run(led("xy-chain"), { type: "next" });
    const cells = searchOf(chain)!.targets.map(([cell]) => cell);
    expect(run(chain, { type: "tap", cell: cells[1] }).verdict?.kind).toBe("not-it");
    const study = run(chain, ...cells.map((cell): StudyAction => ({ type: "tap", cell })));
    expect(study.stage).toBe(chain.stage + 1);
  });

  it("is over after four finds, however large the pattern is", () => {
    let study = led("simple-coloring");
    while (!searchOf(study)) study = run(study, { type: "next" });
    const { stage } = study;
    const search = searchOf(study)!;
    expect(search.targets.length).toBeGreaterThan(4);
    for (let i = 0; i < 4; i++) {
      expect(study.stage).toBe(stage);
      const cell = search.targets.flat().find((cell) => !study.found.some((i) => search.targets[i].includes(cell)) && !search.objection(cell, study.found))!;
      study = run(study, { type: "tap", cell });
    }
    expect(study.stage).toBe(stage + 1);
  });

  it("only happens in a walkthrough", () => {
    const { mode, exercise } = alone("x-wing");
    expect(mode).toBe("alone");
    let study = newStudy(exercise);
    for (let i = 0; i < exercise.explanation.stages.length; i++) expect(searchOf((study = run(study, { type: "next" })))).toBeNull();
  });

  it("can be done with arrow keys", () => {
    let study = run(start, { type: "move", direction: "up" });
    expect(study.selected).toBe(40);
    for (let i = 0; i < 9; i++) study = run(study, { type: "move", direction: "up" }, { type: "move", direction: "left" });
    expect(study.selected).toBe(0);
    for (let i = 0; i < 9; i++) study = run(study, { type: "move", direction: "down" }, { type: "move", direction: "right" });
    expect(study.selected).toBe(80);
    // The keyboard focus stays where it is when a tip lets go of the selected cell.
    expect(run(start, { type: "move", direction: "right", from: 10 }).selected).toBe(11);
    // A digit key has no part in this.
    expect(reduceStudy(study, { type: "press", digit: 5 })).toBe(study);
  });
});

describe("crossing out", () => {
  const start = large();
  const { board, answer: [first, second] } = start.exercise;
  const without = CELLS.find((cell) => !board.values[cell] && !board.allows(cell, first.digit))!;

  it("takes a digit in hand, then taps on cells, and judges each tap at once", () => {
    const study = run(start, { type: "press", digit: first.digit }, { type: "tap", cell: first.cell });
    expect(study).toMatchObject({ held: first.digit, crossed: [first], verdict: { kind: "right", left: start.exercise.answer.length - 1 } });
    expect(run(study, { type: "tap", cell: second.cell }).crossed).toEqual([first, second]);
    // Many tap twice. The second time, it is still right, and doesn't count again.
    expect(run(study, { type: "tap", cell: first.cell })).toEqual(study);
  });

  it("never judges a key, or a cell without a digit in hand", () => {
    const looks = run(start, { type: "tap", cell: first.cell });
    expect(looks).toMatchObject({ selected: first.cell, crossed: [], verdict: null });
    expect(run(looks, { type: "press", digit: first.digit })).toMatchObject({ held: first.digit, crossed: [], verdict: null });
    expect(run(looks, { type: "tap", cell: first.cell }).selected).toBeNull();
  });

  it("leaves cells alone that don't have the note", () => {
    const study = run(start, { type: "press", digit: first.digit }, { type: "tap", cell: without });
    expect(study).toMatchObject({ crossed: [], verdict: null, refused: [] });
  });

  it("takes a digit on the board for its key", () => {
    const given = CELLS.find((cell) => board.values[cell] && notesOn(start).some(({ digit }) => digit === board.values[cell]))!;
    const held = run(start, { type: "tap", cell: given });
    expect(held.held).toBe(board.values[given]);
    expect(run(held, { type: "tap", cell: given }).held).toBeNull();
    expect(run(held, { type: "press", digit: board.values[given] }).held).toBeNull();
  });

  it("has no use for a digit that is noted nowhere", () => {
    const study = LESSONS.map((lesson) => alone(lesson)).find((study) => DIGITS.some((digit) => !notesOn(study).some((note) => note.digit === digit)))!;
    const digit = DIGITS.find((digit) => !notesOn(study).some((note) => note.digit === digit))!;
    expect(run(study, { type: "press", digit }).held).toBeNull();
  });

  it("means the notes that the cases are about when it taps a cell between them", () => {
    let study = untilTurn(led("naked-pair"));
    expect(inputOf(study)).toBe("cells");
    const cells = [...new Set(study.exercise.answer.map(({ cell }) => cell))];
    for (const cell of cells) study = run(study, { type: "tap", cell });
    expect(isDone(study)).toBe(true);
  });
});

describe("answers", () => {
  it.each(LESSONS)("%s is done as soon as everything that can go is crossed out", (lesson) => {
    const start = alone(lesson);
    const { answer, explanation } = start.exercise;
    const enough = Math.min(3, answer.length);
    const almost = run(start, ...cross(answer.slice(0, enough - 1)));
    expect(isDone(almost)).toBe(false);
    // Three right answers are proof. The rest crosses itself out.
    const study = run(almost, ...cross([answer[enough - 1]]));
    expect(study).toMatchObject({ verdict: { kind: "done", isShown: false }, hadTip: false, held: null, selected: null });
    expect(study.crossed).toHaveLength(answer.length);
    expect(stageOf(study)).toBe(explanation.result);
    expect(inputOf(study)).toBeNull();
    expect(isOwnFind(study)).toBe(true);
  });

  it.each(LESSONS)("%s refuses a wrong one, and proves that it can stay", (lesson) => {
    const start = alone(lesson);
    const { board, ways } = start.exercise;
    for (const note of safeNotes(start)) {
      const study = run(start, ...cross([note]));
      expect(study).toMatchObject({ verdict: { kind: "wrong", note }, refused: [note], crossed: [] });
      const asked = run(study, { type: "ask-why" });
      expect(inputOf(asked)).toBeNull();
      expect(ways).toContain(asked.counter);
      expect(isRuledOutBy(asked.counter!, note, board)).toBe(false);
      // The best proof there is: a way in which the note is right, or else one in which nothing speaks against it.
      const good = ways.filter((way) => canAllBeRight([...way, note], board));
      if (good.length) expect(good).toContain(asked.counter);
      if (good.some((way) => isRight(way, note))) expect(isRight(asked.counter!, note)).toBe(true);
      expect(run(asked, { type: "resume" })).toMatchObject({ counter: null, verdict: null, held: note.digit });
    }
  });

  it("answers a wrong tap between cases with a case in which the note stays", () => {
    for (const lesson of LESSONS) {
      const start = untilTurn(led(lesson));
      if (inputOf(start) !== "cells") continue;
      const { board, explanation: { turn }, answer } = start.exercise;
      const digits = new Set(answer.map(({ digit }) => digit));
      const cells = new Set(safeNotes(start).filter(({ digit }) => digits.has(digit)).map(({ cell }) => cell));
      for (const { cell } of answer) cells.delete(cell);
      for (const cell of cells) for (const index of turn.cases.keys()) {
        const study = run(start, { type: "choose-case", index }, { type: "tap", cell });
        if (study.verdict?.kind !== "wrong") throw new Error(`${lesson} takes a wrong answer`);
        const { note } = study.verdict;
        const { right } = turn.cases[study.case];
        expect(isRuledOutBy(right, note, board)).toBe(false);
        const good = turn.cases.filter((shown) => canAllBeRight([...shown.right, note], board));
        if (good.length) expect(good).toContain(turn.cases[study.case]);
        // The case on the board stays there when it will do.
        if (good.includes(turn.cases[index])) expect(study.case).toBe(index);
        // The reply is about that case, so it goes away with it.
        expect(run(study, { type: "choose-case", index: 1 - Math.min(1, study.case) }).verdict).toBeNull();
      }
    }
  });

  it("doesn't count a find after asking why a note stays, as that shows the pattern", () => {
    const start = alone("skyscraper");
    const asked = run(start, ...cross([safeNotes(start)[0]]), { type: "ask-why" }, { type: "resume" });
    expect(asked.hadTip).toBe(true);
    expect(isOwnFind(run(asked, ...cross(start.exercise.answer)))).toBe(false);
  });

  it("counts a find with one slip, but not with two, and not with a tip", () => {
    const start = alone("skyscraper");
    const solve = (study: Study) => run(study, ...cross(study.exercise.answer));
    const [wrong, another] = safeNotes(start);
    expect(isOwnFind(solve(run(start, ...cross([wrong]))))).toBe(true);
    expect(isOwnFind(solve(run(start, ...cross([wrong, another]))))).toBe(false);
    // Many tap twice because they think that the first tap was missed.
    expect(isOwnFind(solve(run(start, ...cross([wrong, wrong]))))).toBe(true);
    expect(isOwnFind(solve(run(start, { type: "next" })))).toBe(false);
    expect(isOwnFind(solve(untilTurn(led("skyscraper"))))).toBe(false);
  });

  it("accepts what follows from a digit that is certain", () => {
    const start = alone("bug-plus-one");
    const { board, answer, ways: [[placement]] } = start.exercise;
    const beside = board.peers[placement.cell].filter((cell: Cell) => board.allows(cell, placement.digit)).map((cell) => ({ cell, digit: placement.digit }));
    expect(beside.length).toBeGreaterThan(0);
    expect(run(start, ...cross([beside[0]])).verdict?.kind).toBe("right");
    expect(isDone(run(start, ...cross([beside[0], ...answer])))).toBe(true);
  });

  it("can be asked for, and explained once more", () => {
    const shown = run(large(), { type: "show" });
    expect(shown).toMatchObject({ verdict: { kind: "done", isShown: true }, hadTip: true });
    expect(shown.crossed).toHaveLength(shown.exercise.answer.length);
    const { stages } = shown.exercise.explanation;
    let study = run(shown, { type: "review" });
    // It starts with the reason, and the way back leads to the beginning.
    for (const stage of [...stages].reverse()) {
      expect(stageOf(study)).toBe(stage);
      expect(inputOf(study)).toBeNull();
      expect(study.crossed).toEqual(shown.crossed);
      study = run(study, { type: "back" });
    }
    expect(study.stage).toBe(1);
  });
});

describe("tips", () => {
  it.each(LESSONS)("for %s open the explanation bit by bit, and count as help", (lesson) => {
    let study = alone(lesson);
    expect(stageOf(study)).toBeNull();
    for (const stage of study.exercise.explanation.stages) {
      if (isLastStage(study)) break;
      study = run(study, { type: "next" });
      expect(stageOf(study)).toBe(stage);
      expect(study.hadTip).toBe(true);
      // The answer can be given at any time, except while the board shows something that isn't certain.
      expect(inputOf(study)).toBe(!stage.cases.length ? "digits" : isLastStage(study) ? "cells" : null);
    }
    expect(inputOf(untilTurn(study))).not.toBeNull();
  });

  it("put the digit in hand that they speak of, and take it back where the cases show what is meant", () => {
    const study = run(alone("x-wing"), { type: "next" }, { type: "next" });
    expect(study.held).toBe(study.exercise.answer[0].digit);
    expect(untilTurn(study).held).toBeNull();
  });

  it.each(LESSONS)("for %s never bring a digit to hand that has to stay", (lesson) => {
    for (let index = 1; index < 16; index++) {
      let study = alone(lesson, index);
      while (!isLastStage(study)) {
        study = run(study, { type: "next" });
        if (!study.held) continue;
        expect(study.exercise.answer.map(({ digit }) => digit)).toContain(study.held);
        // Before the last one, no tip gives away more than the digit that it speaks of.
        if (!isLastStage(study)) expect(study.held).toBe(stageOf(study)!.focus);
      }
    }
  });

  it("put down any other digit, as it would fade the notes that they are about", () => {
    for (const lesson of LESSONS) {
      const start = alone(lesson);
      for (const digit of DIGITS) {
        const study = run(start, { type: "press", digit }, { type: "next" });
        expect(study.held).toBe(run(start, { type: "next" }).held);
      }
    }
  });

  it("keep what is crossed out already", () => {
    const start = large();
    const [note] = start.exercise.answer;
    expect(run(start, ...cross([note]), { type: "next" }, { type: "next" }).crossed).toEqual([note]);
  });

  it("start with the name when the player doesn't know it", () => {
    const start = newStudy(exerciseFor("x-wing", 1), { isNamed: false });
    const named = run(start, { type: "next" });
    expect(named).toMatchObject({ isNamed: true, stage: 0, hadTip: true });
    expect(run(named, { type: "next" }).stage).toBe(1);
    // It comes with the answer, too.
    expect(run(start, ...cross(start.exercise.answer))).toMatchObject({ isNamed: true, hadTip: false });
  });
});
