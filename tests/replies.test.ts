import { describe, expect, it } from "vitest";
import type { CellDigit } from "../src/engine/board";
import { bit, cellName, CELLS, digitsIn, has } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { exerciseFor, rulesOf } from "../src/engine/learn/exercise";
import { digitsOf } from "../src/engine/learn/explain/stage";
import { isRuledOutBy } from "../src/engine/learn/ways";
import type { Way } from "../src/engine/learn/ways";
import type { Learned, LearningState } from "../src/game/learning";
import { inputOf, isLastStage, isPatternShown, newStudy, reduceStudy, searchOf, stageOf } from "../src/game/study";
import type { Study, StudyAction } from "../src/game/study";
import { pictureOf } from "../src/ui/learn/picture";
import { describePicture, hintOf, progressText, sayingOf } from "../src/ui/learn/words";
import { canAllBeRight } from "./helpers";

const run = (study: Study, ...actions: StudyAction[]) => actions.reduce(reduceStudy, study);
const cross = (study: Study, { cell, digit }: CellDigit) => run(study, { type: "let-go" }, { type: "press", digit }, { type: "tap", cell });
/** Every note that the pattern leaves alone. */
const staysIn = ({ exercise: { board, ways } }: Study) =>
  CELLS.flatMap((cell) => digitsIn(board.candidates[cell]).map((digit) => ({ cell, digit })))
    .filter((note) => ways.some((way) => !isRuledOutBy(way, note, board)));
/** A player who has done the lessons of these techniques. */
const after = (...lessons: Lesson[]): Learned =>
  ({ progress: Object.fromEntries(lessons.map((lesson) => [lesson, { seen: 9, found: 2 }])), last: null });

describe("the reply to a note that stays", () => {
  const repliesIn = (study: Study) => [...new Set(staysIn(study).map((note) => sayingOf(cross(study, note)).text.replace(/\d/, "#")))];

  it.each(LESSONS)("doesn't tell where the pattern is before it is shown, for %s", (lesson) => {
    expect(repliesIn(newStudy(exerciseFor(lesson, 1), { isNamed: false }))).toEqual(["The pattern you are looking for doesn't rule out this #."]);
    // Nor do the first tips, which only say where to look.
    let study = newStudy(exerciseFor(lesson, 1));
    for (; !isPatternShown(study); study = run(study, { type: "next" })) {
      expect(repliesIn(study)).toEqual(["The pattern doesn't rule out this #."]);
      expect(stageOf(study)?.beat ?? "look").toBe("look");
    }
    expect(stageOf(study)!.beat).toBe("pattern");
  });

  it("says more once the pattern is on the board", () => {
    let study = newStudy(exerciseFor("jellyfish", 1));
    while (!isPatternShown(study) || inputOf(study) !== "digits") study = run(study, { type: "next" });
    const { key } = study.exercise.explanation.stages.at(-1)!;
    expect(sayingOf(cross(study, key[0])).text).toMatch(/^This \d belongs to the pattern, which doesn't rule it out\.$/);
  });

  it("says when it is the very digit that goes there", () => {
    let study = newStudy(exerciseFor("bug-plus-one", 1));
    while (!isLastStage(study)) study = run(study, { type: "next" });
    const [[placement]] = study.exercise.ways;
    expect(sayingOf(cross(study, placement)).text).toBe(`This ${placement.digit} is the one that goes here.`);
  });

  it.each(LESSONS)("only calls it possible in a way that leaves it possible, for %s", (lesson) => {
    const isRight = (way: Way, note: CellDigit) => way.some(({ cell, digit }) => cell === note.cell && digit === note.digit);
    const start = newStudy(exerciseFor(lesson, 1));
    const { board, ways } = start.exercise;
    for (const note of staysIn(start)) {
      const asked = run(cross(start, note), { type: "ask-why" });
      const way = asked.counter!;
      const it = `this ${note.digit}`;
      const reply = isRight(way, note) ? `Then ${it} is right.` : canAllBeRight([...way, note], board) ? `Then ${it} is still possible.` : `That alone doesn't rule out ${it}.`;
      expect(sayingOf(asked).text).toBe(`${ways.length > 1 ? "Say it goes this way." : "This is how it goes."} ${reply}`);
    }
    // The same while the cases are on the board.
    let turn = newStudy(exerciseFor(lesson, 0), { mode: "led" });
    while (!isLastStage(turn)) turn = run(turn, { type: "next" });
    if (inputOf(turn) !== "cells") return;
    for (const { cell } of staysIn(turn)) {
      const study = run(turn, { type: "tap", cell });
      if (study.verdict?.kind !== "wrong") continue;
      const { note } = study.verdict;
      const { right } = stageOf(study)!.cases[study.case];
      const it = `this ${note.digit}`;
      const reply = isRight(right, note) ? `, ${it} is right.` : canAllBeRight([...right, note], turn.exercise.board) ? `, ${it} is still possible.` : ` alone doesn't rule out ${it}.`;
      expect(sayingOf(study).text).toBe(`This way${reply}`);
    }
  });
});

describe("the picture", () => {
  it.each(LESSONS)("keeps every note in ink that a question about %s speaks of", (lesson) => {
    let study = newStudy(exerciseFor(lesson, 0), { mode: "led" });
    for (; !isLastStage(study); study = run(study, { type: "next" })) {
      const search = searchOf(study);
      if (!search) continue;
      const { hasLens, looks } = pictureOf(study);
      const digits = (search.ask(0).match(/\d/g) ?? []).map(Number);
      for (const cell of search.targets.flat()) {
        const { notes, focusNotes, tipKey, tipOther } = looks[cell];
        const faded = digits.filter((digit) => has(notes, digit) && hasLens && !((focusNotes | tipKey | tipOther) & bit(digit)));
        expect(faded).toEqual([]);
      }
    }
  });
});

describe("the lines of a pattern", () => {
  it.each(LESSONS)("have nothing in ink below them that they could seem to cross out, for %s", (lesson) => {
    for (let index = 0; index < 2 * rulesOf(lesson); index++) {
      let study = newStudy(exerciseFor(lesson, index), { mode: "led" });
      for (; !isLastStage(study); study = run(study, { type: "next" })) {
        if (stageOf(study)!.beat !== "pattern") continue;
        const { lines, looks } = pictureOf(study);
        const digits = digitsOf(lines.flatMap(({ from, to }) => [from, to]));
        if (digits) expect(looks.filter(({ focusNotes }) => focusNotes & ~digits)).toEqual([]);
      }
    }
  });
});

describe("the picture of a case", () => {
  it.each(LESSONS)("writes its digits on the board and crosses nothing out below them, for %s", (lesson) => {
    let study = newStudy(exerciseFor(lesson, 0), { mode: "led" });
    for (; !isLastStage(study); study = run(study, { type: "next" })) {
      for (const [index, { right }] of stageOf(study)!.cases.entries()) {
        const { looks, supposed, passing } = pictureOf(run(study, { type: "choose-case", index }));
        expect(right.map(({ cell }) => looks[cell].digit)).toEqual(right.map(({ digit }) => digit));
        expect(passing.filter(({ cell }) => supposed.some((note) => note.cell === cell))).toEqual([]);
      }
    }
  });
});

describe("the line below the first text", () => {
  const hintFor = (lesson: Lesson, seen = 0) =>
    hintOf(newStudy(exerciseFor(lesson, seen), { mode: "led" }), { progress: { [lesson]: { seen, found: 0 } }, last: lesson });

  it("tells how a game helps to follow a digit", () => {
    const told = LESSONS.filter((lesson) => hintFor(lesson) === "In a game, hold a digit to light up every note of it.");
    expect(told).toEqual(["pointing", "claiming", "x-wing", "skyscraper", "two-string-kite", "simple-coloring", "swordfish", "jellyfish"]);
  });

  it("says that a further rule is another one, as it starts with the same words", () => {
    for (const lesson of LESSONS) {
      const starts = Array.from({ length: rulesOf(lesson) }, (_, rule) => {
        const study = newStudy(exerciseFor(lesson, 2 * rule), { mode: "led" });
        return `${sayingOf(study).text} ${hintFor(lesson, 2 * rule)}`;
      });
      const [{ text }] = exerciseFor(lesson, 0).explanation.stages;
      expect(starts.slice(1)).toEqual(starts.slice(1).map(() => `${text} It starts the same way, but this is another rule.`));
      expect(starts[0]).not.toContain("another rule");
    }
  });

  it("doesn't call the first rule another one when a second tab is ahead", () => {
    const study = newStudy(exerciseFor("x-wing", 0), { mode: "led" });
    expect(hintOf(study, { progress: { "x-wing": { seen: 3, found: 2 } }, last: "x-wing" })).toBe(hintFor("x-wing"));
  });

  it("warns of what only holds in classic sudoku", () => {
    const warned = LESSONS.filter((lesson) => hintFor(lesson)?.includes("classic"));
    expect(warned).toEqual(["unique-rectangle", "bug-plus-one"]);
  });

  it("says what it means for a cell to see another", () => {
    const told = LESSONS.filter((lesson) => hintFor(lesson) === "A cell sees all the others in its row, column and box.");
    expect(told).toEqual(["xy-wing", "xyz-wing", "xy-chain", "w-wing"]);
  });
});

describe("the line below", () => {
  const study = newStudy(exerciseFor("x-wing", 1));
  const [gone] = study.exercise.answer;
  const mixed = newStudy(study.exercise, { isNamed: false });

  it("tells how to cross a note out until the first answer, right or wrong", () => {
    const state = after("x-wing");
    expect(hintOf(study, state)).toBe("Press a digit, then tap a cell to cross it out.");
    expect(hintOf(run(study, { type: "press", digit: gone.digit }), state)).toBe(`Tap a cell to cross out its ${gone.digit}.`);
    expect(hintOf(run(study, { type: "tap", cell: gone.cell }), state)).toBe("It sees these cells. Press a digit first.");
    expect(hintOf(cross(study, gone), state)).toBeNull();
    expect(hintOf(cross(study, staysIn(study)[0]), state)).toBeNull();
    // A small phone has no room for it below a tip.
    expect(hintOf(run(study, { type: "next" }), state)).toBeNull();
  });

  it("tells it again at the last step, where a walkthrough takes digits for the first time", () => {
    let walk = newStudy(exerciseFor("hidden-pair", 0), { mode: "led" });
    const [note] = walk.exercise.answer;
    for (const { search } of walk.exercise.explanation.stages) {
      expect(hintOf(walk, after()) ?? "").not.toMatch(/cross/);
      walk = search ? run(walk, ...search.targets.map(([cell]): StudyAction => ({ type: "tap", cell }))) : run(walk, { type: "next" });
    }
    expect(stageOf(walk)).toBe(walk.exercise.explanation.turn);
    expect(hintOf(walk, after())).toBe("Press a digit, then tap a cell to cross it out.");
    expect(hintOf(run(walk, { type: "tap", cell: note.cell }), after())).toBe("It sees these cells. Press a digit first.");
    expect(hintOf(run(walk, { type: "press", digit: note.digit }), after())).toBe(`Tap a cell to cross out its ${note.digit}.`);
    expect(hintOf(cross(walk, note), after())).toBeNull();
  });

  it("tells a player in the mix where to look for what is in it", () => {
    expect(hintOf(mixed, after("x-wing", "skyscraper"))).toBe("Start with the digits missing most.");
    expect(hintOf(mixed, after("xy-wing", "w-wing"))).toBe("Start with the cells that have two notes.");
    expect(hintOf(mixed, after("x-wing", "xy-wing"))).toBe("Start with the digits missing most, then the cells with two notes.");
    expect(hintOf(mixed, after("naked-quad", "hidden-quad"))).toBeNull();
  });
});

describe("the line after an answer", () => {
  const start = newStudy(exerciseFor("x-wing", 1));
  const solve = (study: Study) => study.exercise.answer.reduce(cross, study);
  /** What it says to a player with so many finds, who is done with the lessons of some other techniques. */
  const says = (study: Study, found: number, rest: Partial<LearningState> = {}, ...others: Lesson[]) => {
    const { technique } = study.exercise;
    const progress = { ...after(...others).progress, [technique]: { seen: 9, found } };
    return progressText(study, { last: technique, course: technique, study, isNews: false, canSkip: false, ...rest, progress });
  };

  it("counts the finds, and says why one with two wrong notes doesn't count", () => {
    const [one, two] = staysIn(start);
    expect(says(solve(start), 1)).toBe("1 of 3 found without help.");
    expect(says(solve(cross(start, one)), 1)).toBe("1 of 3 found without help.");
    expect(says(solve(cross(cross(start, one), two)), 1)).toBe("One wrong note is fine, but not two. Still 1 of 3.");
    // After a tip, the wrong notes make no difference.
    expect(says(solve(cross(cross(run(start, { type: "next" }), one), two)), 1)).toBe("1 of 3 found without help.");
  });

  it("speaks of the third find where it can be made", () => {
    expect(says(solve(start), 2)).toBe("The third one comes in mixed practice. Learn one more technique, and it opens.");
    expect(says(solve(start), 2, { isNews: true }, "skyscraper")).toBe("The third one waits in mixed practice, where nothing tells you its name.");
    expect(says(solve(start), 2, {}, "skyscraper")).toBe("The third one waits in mixed practice.");
    expect(says(solve(start), 2, { course: "mix" }, "skyscraper")).toBe("2 of 3 found without help.");
    expect(says(solve(start), 3, { course: "mix", isNews: true }, "skyscraper")).toBe("Found without its name. That makes all three.");
    expect(says(solve(start), 3, { course: "mix" }, "skyscraper")).toBeNull();
  });

  it("has all three finds of BUG+1 in its lesson", () => {
    const study = solve(newStudy(exerciseFor("bug-plus-one", 1)));
    expect(says(study, 2, {}, "x-wing", "skyscraper")).toBe("2 of 3 found without help.");
    expect(says(study, 3, { isNews: true }, "x-wing", "skyscraper")).toBe("That makes three without help.");
    expect(says(study, 3, {}, "x-wing", "skyscraper")).toBeNull();
  });
});

describe("the description for players who listen", () => {
  it.each(LESSONS)("is enough to find what is crossed out in every case of %s", (lesson) => {
    let study = newStudy(exerciseFor(lesson, 0), { mode: "led" });
    while (!isLastStage(study)) study = run(study, { type: "next" });
    const passing = stageOf(study)!.cases.map((_, index) => {
      const shown = run(study, { type: "choose-case", index });
      return describePicture(shown, pictureOf(shown)).find(([name]) => name === "Crossed out in this case")![1].split("; ");
    });
    if (!passing.length) return;
    const always = passing[0].filter((place) => passing.every((places) => places.includes(place)));
    expect(always.sort()).toEqual(study.exercise.answer.map(({ cell, digit }) => `${digit} in ${cellName(cell)}`).sort());
  });

  it.each(LESSONS)("changes with each flip between the cases of %s", (lesson) => {
    let study = newStudy(exerciseFor(lesson, 0), { mode: "led" });
    while (!isLastStage(study)) {
      study = run(study, { type: "next" });
      const { cases } = stageOf(study)!;
      const told = cases.map((_, index) => {
        const shown = run(study, { type: "choose-case", index });
        return String(describePicture(shown, pictureOf(shown)));
      });
      expect(new Set(told).size).toBe(cases.length);
    }
  });
});
