import { describe, expect, it } from "vitest";
import { CELLS, digitsIn, formatGrid } from "../src/engine/grid";
import { ADVANCED, BASICS, LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { canGo } from "../src/engine/learn/exercise";
import { GOAL, hasMix, isLearned, isReady, Learning, LEARNING_KEY, mixIn, nextCourse, nextLesson, progressIn } from "../src/game/learning";
import type { Learned } from "../src/game/learning";
import { inputOf, isDone } from "../src/game/study";
import { randomFrom } from "./helpers";

class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
}

const setUp = (progress?: Learned["progress"], last: Lesson | null = null) => {
  const storage = new MemoryStorage();
  if (progress) storage.setItem(LEARNING_KEY, JSON.stringify({ version: 1, progress, last }));
  const open = () => new Learning(storage);
  return { storage, open, learning: open() };
};
const learned = (...lessons: Lesson[]) => Object.fromEntries(lessons.map((lesson) => [lesson, { seen: 9, found: GOAL }]));
/** What a lesson leaves behind: the last find is up to the mix. */
const ready = (...lessons: Lesson[]) => Object.fromEntries(lessons.map((lesson) => [lesson, { seen: 9, found: GOAL - 1 }]));
const progressOf = (learning: Learning, lesson: Lesson) => progressIn(learning.getState(), lesson);
const studyOf = (learning: Learning) => learning.getState().study!;

/** Crosses out what the exercise on screen asks for, without a tip. */
function solve(learning: Learning) {
  while (!["digits", "cells"].includes(inputOf(studyOf(learning))!)) {
    const study = studyOf(learning);
    learning.act({ type: "next" });
    expect(studyOf(learning)).not.toBe(study);
  }
  for (const { cell, digit } of studyOf(learning).exercise.answer) {
    if (inputOf(studyOf(learning)) === "digits") learning.act({ type: "let-go" });
    if (inputOf(studyOf(learning)) === "digits") learning.act({ type: "press", digit });
    learning.act({ type: "tap", cell });
  }
  expect(isDone(studyOf(learning))).toBe(true);
}

describe("a lesson", () => {
  it("starts with a walkthrough, then asks", () => {
    const { learning } = setUp();
    learning.open("x-wing");
    expect(learning.getState()).toMatchObject({ course: "x-wing", study: { mode: "led", stage: 1 } });
    solve(learning);
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 1, found: 0 });
    learning.openNext();
    expect(studyOf(learning)).toMatchObject({ mode: "alone", stage: 0, isNamed: true });
  });

  it("leads through every rule of a technique, with practice in between", () => {
    const { learning } = setUp();
    const modes = Array.from({ length: 8 }, () => {
      learning.openNext("unique-rectangle");
      const { mode } = studyOf(learning);
      solve(learning);
      return mode;
    });
    expect(modes).toEqual(["led", "alone", "led", "alone", "led", "alone", "alone", "alone"]);
  });

  it("gives two finds without help, and leaves the third to the mix", () => {
    const { learning } = setUp({ "x-wing": { seen: 1, found: 0 }, ...learned("skyscraper") });
    for (let count = 1; count <= 3; count++) {
      learning.openNext("x-wing");
      solve(learning);
      expect(progressOf(learning, "x-wing")).toEqual({ seen: count + 1, found: Math.min(2, count) });
      // Only the last find that it took is news.
      expect(learning.getState().isNews).toBe(count === 2);
    }
    expect(isReady(learning.getState(), "x-wing")).toBe(true);
    expect(isLearned(learning.getState(), "x-wing")).toBe(false);
    for (let i = 0; i < 30 && !isLearned(learning.getState(), "x-wing"); i++) {
      learning.openNext("mix");
      const { technique } = studyOf(learning).exercise;
      solve(learning);
      expect(learning.getState().isNews).toBe(technique === "x-wing");
    }
    expect(isLearned(learning.getState(), "x-wing")).toBe(true);
    // More practice in the lesson takes nothing back.
    learning.openNext("x-wing");
    solve(learning);
    expect(isLearned(learning.getState(), "x-wing")).toBe(true);
    expect(learning.getState().isNews).toBe(false);
  });

  it("gives all three finds where the technique can't be mixed", () => {
    const { learning } = setUp({ "bug-plus-one": { seen: 1, found: 0 } });
    for (let i = 0; i < 3; i++) {
      learning.openNext("bug-plus-one");
      solve(learning);
    }
    expect(isLearned(learning.getState(), "bug-plus-one")).toBe(true);
    expect(learning.getState().isNews).toBe(true);
  });

  it("isn't over before every rule had its turn", () => {
    const { learning } = setUp({ "unique-rectangle": { seen: 4, found: 2 } }, "unique-rectangle");
    expect(nextCourse(learning.getState())).toBe("unique-rectangle");
    for (const isOver of [false, true]) {
      learning.openNext("unique-rectangle");
      solve(learning);
      expect(isReady(learning.getState(), "unique-rectangle")).toBe(isOver);
      expect(learning.getState().isNews).toBe(isOver);
    }
  });

  it("can leave out a walkthrough", () => {
    const { learning, open } = setUp();
    learning.open("x-wing");
    learning.skip();
    expect(studyOf(learning)).toMatchObject({ mode: "alone", stage: 0 });
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 1, found: 0 });
    expect(nextCourse(open().getState())).toBe("x-wing");
    // Then there is nothing more to leave out.
    const study = studyOf(learning);
    learning.skip();
    expect(studyOf(learning)).toBe(study);
  });

  it("can leave out the walkthrough of each further rule, too", () => {
    const { learning } = setUp({ "unique-rectangle": { seen: 2, found: 1 } });
    learning.open("unique-rectangle");
    expect(learning.getState()).toMatchObject({ canSkip: true, study: { mode: "led" } });
    learning.skip();
    expect(studyOf(learning).mode).toBe("alone");
    expect(progressOf(learning, "unique-rectangle")).toEqual({ seen: 3, found: 1 });
  });

  it("can only leave it out at the very start, as the button for that has the place of Back", () => {
    const { learning } = setUp();
    learning.open("x-wing");
    for (const type of ["next", "back"] as const) learning.act({ type });
    const study = studyOf(learning);
    expect(study).toMatchObject({ mode: "led", stage: 1 });
    learning.skip();
    expect(studyOf(learning)).toBe(study);
  });

  it("doesn't count finds with a tip, or an answer that was given away", () => {
    const { learning } = setUp({ "x-wing": { seen: 1, found: 0 } });
    learning.openNext("x-wing");
    learning.act({ type: "next" });
    solve(learning);
    learning.openNext();
    learning.act({ type: "show" });
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 3, found: 0 });
  });

  it("counts an exercise once, also when the player goes over it again", () => {
    const { learning } = setUp({ "x-wing": { seen: 1, found: 0 } });
    learning.openNext("x-wing");
    solve(learning);
    learning.act({ type: "review" });
    for (const type of ["back", "back", "next", "next", "next"] as const) learning.act({ type });
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 2, found: 1 });
  });

  it("goes on where it was left, unless it is done", () => {
    const { learning } = setUp();
    learning.open("x-wing");
    learning.act({ type: "next" });
    const study = studyOf(learning);
    learning.open("x-wing");
    expect(studyOf(learning)).toBe(study);
    learning.open("swordfish");
    expect(studyOf(learning).exercise.technique).toBe("swordfish");
    solve(learning);
    learning.open("swordfish");
    expect(studyOf(learning)).toMatchObject({ mode: "alone", verdict: null });
  });

  it("never runs out of boards, and shows the same one after a reload", () => {
    const { learning, open } = setUp({ jellyfish: { seen: 1000, found: 1 } });
    learning.open("jellyfish");
    const again = open();
    again.open("jellyfish");
    expect(studyOf(again).exercise.board.values).toEqual(studyOf(learning).exercise.board.values);
    learning.openNext();
    solve(learning);
    learning.openNext();
    expect(studyOf(learning).exercise.board.values).not.toEqual(studyOf(again).exercise.board.values);
  });
});

describe("the next lesson", () => {
  const next = (progress: Learned["progress"], last: Lesson | null = null) => nextLesson({ progress, last });

  it("is the first of the advanced ones to begin with", () => {
    expect(next({})).toBe("x-wing");
    expect(next(learned("x-wing"))).toBe("skyscraper");
  });

  it("is the last one until it is learned, then the first one that isn't, as those bring the most", () => {
    expect(next({ "xy-wing": { seen: 2, found: 1 } }, "xy-wing")).toBe("xy-wing");
    expect(next(learned("xy-wing"), "xy-wing")).toBe("x-wing");
    expect(next(learned("x-wing", "xy-wing"), "x-wing")).toBe("skyscraper");
  });

  it("only goes through the basics for a player who is at them", () => {
    expect(next(learned(BASICS[0]), BASICS[0])).toBe(BASICS[1]);
    expect(next(learned(BASICS[2]), BASICS[2])).toBe(BASICS[0]);
    expect(next(learned(...BASICS), BASICS.at(-1))).toBe(ADVANCED[0]);
    expect(next(learned(...ADVANCED), ADVANCED[3])).toBeNull();
    expect(next(learned(...LESSONS), BASICS[0])).toBeNull();
  });

  it("isn't changed by the mix", () => {
    const { learning } = setUp(learned("x-wing", "xy-wing"), "xy-wing");
    for (let i = 0; i < 6; i++) {
      learning.openNext("mix");
      solve(learning);
      expect(learning.getState().last).toBe("xy-wing");
    }
  });
});

describe("the way on", () => {
  const next = (progress: Learned["progress"], last: Lesson | null = null) => nextCourse({ progress, last });

  it("goes from the lesson to the mix, and from there to the next lesson", () => {
    expect(next({})).toBe("x-wing");
    expect(next({ "x-wing": { seen: 2, found: 1 } }, "x-wing")).toBe("x-wing");
    // One technique alone is no mix.
    expect(next(ready("x-wing"), "x-wing")).toBe("skyscraper");
    expect(next(ready("x-wing", "skyscraper"), "skyscraper")).toBe("mix");
    expect(next({ ...learned("x-wing"), ...ready("skyscraper") }, "skyscraper")).toBe("mix");
    expect(next(learned("x-wing", "skyscraper"), "skyscraper")).toBe("two-string-kite");
    expect(next({ ...learned("x-wing", "skyscraper"), "two-string-kite": { seen: 1, found: 0 } }, "two-string-kite")).toBe("two-string-kite");
  });

  it("ends in the mix, which keeps everything fresh", () => {
    expect(next(learned(...ADVANCED), ADVANCED.at(-1))).toBe("mix");
  });

  it("leads a player who follows it through every technique", () => {
    const { learning } = setUp();
    let count = 0;
    while (ADVANCED.some((lesson) => !isLearned(learning.getState(), lesson))) {
      learning.openNext(nextCourse(learning.getState())!);
      solve(learning);
      expect(++count).toBeLessThan(120);
    }
  });
});

describe("the mix", () => {
  it("needs two learned techniques", () => {
    expect(hasMix(setUp(learned("x-wing")).learning.getState())).toBe(false);
    // The boards of BUG+1 always have an XY-Chain, too.
    expect(hasMix(setUp(learned("x-wing", "bug-plus-one")).learning.getState())).toBe(false);
    const state = setUp(learned("x-wing", "bug-plus-one", "xy-wing")).learning.getState();
    expect(hasMix(state)).toBe(true);
    expect([...mixIn(state)].sort()).toEqual(["x-wing", "xy-wing"]);
    const { learning } = setUp();
    learning.open("mix");
    expect(learning.getState().study).toBeNull();
  });

  it("brings back a technique that waits for its last find soon, but not at a time that the player could tell", () => {
    const waits = Array.from({ length: 40 }, (_, i) => {
      const { learning } = setUp({ ...learned(...ADVANCED.slice(0, 5)), "xy-chain": { seen: 9 + i, found: 2 } });
      for (let count = 1; ; count++) {
        learning.openNext("mix");
        const { technique } = studyOf(learning).exercise;
        solve(learning);
        if (technique === "xy-chain") return count;
      }
    });
    expect(waits.reduce((sum, count) => sum + count, 0) / waits.length).toBeLessThan(4);
    expect(new Set(waits).size).toBeGreaterThan(3);
  });

  it("asks for one of them without its name or a walkthrough, in an order that gives nothing away", () => {
    const known: Lesson[] = ["pointing", "x-wing", "unique-rectangle"];
    const { learning } = setUp(Object.fromEntries(known.map((lesson) => [lesson, { seen: 9, found: GOAL }])));
    const asked = Array.from({ length: 24 }, () => {
      learning.openNext("mix");
      expect(studyOf(learning)).toMatchObject({ isNamed: false, mode: "alone" });
      const { technique } = studyOf(learning).exercise;
      solve(learning);
      return technique;
    });
    expect([...new Set(asked)].sort()).toEqual([...known].sort());
    expect(asked.slice(0, 12)).not.toEqual(asked.slice(12));
    expect(asked.some((technique, i) => technique === asked[i + 1])).toBe(true);
  });
});

const known: Lesson[] = ["x-wing", "xy-wing", "w-wing"];
const boardOf = (learning: Learning) => formatGrid(studyOf(learning).exercise.board.values);

describe("a board with a name", () => {
  it("never comes up in the mix, where nothing would be left to find out", () => {
    const random = randomFrom(1);
    const pickFrom = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
    const { open } = setUp(learned(...known));
    let learning = open();
    const named = new Set<string>();
    let mixed = 0;
    learning.open("mix");
    for (let step = 0; step < 400; step++) {
      const { course } = learning.getState();
      const before = studyOf(learning);
      pickFrom([
        () => learning.open(pickFrom(known)),
        () => learning.open("mix"),
        () => learning.act({ type: "next" }),
        () => (isDone(before) ? learning.openNext() : solve(learning)),
        () => {
          learning = open();
          learning.open(course!);
        },
      ])();
      const study = studyOf(learning);
      if (study.isNamed) named.add(boardOf(learning));
      else if (study !== before) {
        expect(named).not.toContain(boardOf(learning));
        mixed++;
      }
    }
    expect(mixed).toBeGreaterThan(100);
  });

  it("comes back in the lesson until it is solved", () => {
    const { learning } = setUp(learned(...known));
    learning.open("x-wing");
    const board = boardOf(learning);
    learning.act({ type: "next" });
    learning.open("xy-wing");
    learning.open("x-wing");
    expect(boardOf(learning)).toBe(board);
  });
});

describe("a board of the mix", () => {
  it("comes back after a look at a lesson and after a reload", () => {
    const { learning, open } = setUp(learned(...known));
    learning.open("mix");
    const board = boardOf(learning);
    learning.open("swordfish");
    learning.open("mix");
    expect(boardOf(learning)).toBe(board);
    const later = open();
    later.open("mix");
    expect(boardOf(later)).toBe(board);
  });

  it("counts once and doesn't come back after a tip, or after a look at why a note stays, as both give it away", () => {
    const askForTip = (learning: Learning) => learning.act({ type: "next" });
    const askWhy = (learning: Learning) => {
      const { exercise } = studyOf(learning);
      const notes = CELLS.flatMap((cell) => digitsIn(exercise.board.candidates[cell]).map((digit) => ({ cell, digit })));
      const { cell, digit } = notes.find((note) => !canGo(exercise, note))!;
      learning.act({ type: "press", digit });
      learning.act({ type: "tap", cell });
      learning.act({ type: "ask-why" });
      learning.act({ type: "resume" });
    };
    for (const spoil of [askForTip, askWhy]) {
      const { learning, open } = setUp(learned(...known));
      learning.open("mix");
      const board = boardOf(learning);
      const { technique } = studyOf(learning).exercise;
      const { seen } = progressOf(learning, technique);
      spoil(learning);
      expect(studyOf(learning).hadTip).toBe(true);
      expect(boardOf(learning)).toBe(board);
      const later = open();
      later.open("mix");
      expect(boardOf(later)).not.toBe(board);
      expect(studyOf(later)).toMatchObject({ isNamed: false, hadTip: false });
      solve(learning);
      expect(progressOf(learning, technique)).toEqual({ seen: seen + 1, found: GOAL });
    }
  });
});

describe("remembering", () => {
  it("survives closing the app, under a key of its own", () => {
    const { learning, open, storage } = setUp({ "x-wing": { seen: 1, found: 0 } });
    learning.open("x-wing");
    solve(learning);
    expect([...storage.items.keys()]).toEqual([LEARNING_KEY]);
    expect(open().getState()).toMatchObject({ progress: { "x-wing": { seen: 2, found: 1 } }, last: "x-wing" });
  });

  it("goes on with what another tab has learned", () => {
    const { learning, open } = setUp({ "x-wing": { seen: 1, found: 0 } });
    learning.open("x-wing");
    const other = open();
    for (let i = 0; i < 2; i++) {
      other.openNext("x-wing");
      solve(other);
    }
    solve(learning);
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 3, found: 2 });
    other.refresh();
    expect(progressOf(other, "x-wing")).toEqual({ seen: 3, found: 2 });
    // Without a sign from the browser, the next exercise is the time to look.
    other.openNext("w-wing");
    solve(other);
    learning.openNext("w-wing");
    expect(studyOf(learning)).toMatchObject({ mode: "alone" });
  });

  it.each([
    "nonsense", "null", "[]", '{"version":2,"progress":{"x-wing":{"seen":1,"found":1}},"last":"x-wing"}', '{"version":1}',
    '{"version":1,"progress":{"x-wing":{"seen":1.5,"found":1},"xy-wing":{"seen":-1,"found":0},"w-wing":7,"other":{"seen":1,"found":1}},"last":"other"}',
  ])("starts fresh when the storage holds %s", (text) => {
    const { storage, open } = setUp();
    storage.setItem(LEARNING_KEY, text);
    expect(open().getState()).toMatchObject({ progress: {}, last: null });
  });

  it("never counts more finds than it takes", () => {
    expect(progressOf(setUp({ "x-wing": { seen: 9, found: 9 } }).learning, "x-wing").found).toBe(GOAL);
  });

  it("works without storage, when it is blocked and when it is full", () => {
    const setItem = () => { throw new Error("full"); };
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem };
    const full = { getItem: () => JSON.stringify({ version: 1, progress: { "w-wing": { seen: 1, found: 0 } }, last: "w-wing" }), setItem };
    for (const [storage, seen] of [[null, 0], [blocked, 0], [full, 1]] as const) {
      const learning = new Learning(storage);
      for (const count of [1, 2]) {
        learning.openNext("w-wing");
        solve(learning);
        learning.refresh();
        expect(progressOf(learning, "w-wing").seen).toBe(seen + count);
      }
    }
  });
});
