import { describe, expect, it } from "vitest";
import { ADVANCED, BASICS, LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { GOAL, hasMix, isInMix, isLearned, Learning, LEARNING_KEY, nextLesson, progressIn } from "../src/game/learning";
import type { Learned } from "../src/game/learning";
import { inputOf, isDone } from "../src/game/study";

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
const learned = (...lessons: Lesson[]) => Object.fromEntries(lessons.map((lesson) => [lesson, { seen: 4, found: GOAL }]));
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

  it("is learned after three finds without help", () => {
    const { learning } = setUp({ "x-wing": { seen: 1, found: 0 } });
    for (let found = 1; found <= GOAL + 1; found++) {
      learning.openNext("x-wing");
      solve(learning);
      expect(progressOf(learning, "x-wing")).toEqual({ seen: found + 1, found: Math.min(GOAL, found) });
      // Only the last find that it took is news.
      expect(learning.getState().isNews).toBe(found === GOAL);
    }
    expect(isLearned(learning.getState(), "x-wing")).toBe(true);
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

  it("is the last one until it is learned, then the one after it", () => {
    expect(next({ "xy-wing": { seen: 2, found: 1 } }, "xy-wing")).toBe("xy-wing");
    expect(next(learned("xy-wing"), "xy-wing")).toBe("xyz-wing");
    expect(next(learned(...ADVANCED.slice(1)), ADVANCED.at(-1))).toBe(ADVANCED[0]);
  });

  it("only goes through the basics for a player who is at them", () => {
    expect(next(learned(BASICS[0]), BASICS[0])).toBe(BASICS[1]);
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

describe("the mix", () => {
  it("needs two learned techniques", () => {
    expect(hasMix(setUp(learned("x-wing")).learning.getState())).toBe(false);
    // The boards of BUG+1 always have an XY-Chain, too.
    expect(hasMix(setUp(learned("x-wing", "bug-plus-one")).learning.getState())).toBe(false);
    const state = setUp(learned("x-wing", "bug-plus-one", "xy-wing")).learning.getState();
    expect(hasMix(state)).toBe(true);
    expect(LESSONS.filter((lesson) => isInMix(state, lesson)).sort()).toEqual(["x-wing", "xy-wing"]);
    const { learning } = setUp();
    learning.open("mix");
    expect(learning.getState().study).toBeNull();
  });

  it("asks for one of them without its name or a walkthrough, in an order that gives nothing away", () => {
    const known: Lesson[] = ["pointing", "x-wing", "unique-rectangle"];
    const { learning } = setUp(Object.fromEntries(known.map((lesson) => [lesson, { seen: 0, found: GOAL }])));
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
    expect(progressOf(learning, "x-wing")).toEqual({ seen: 3, found: 3 });
    other.refresh();
    expect(progressOf(other, "x-wing")).toEqual({ seen: 3, found: 3 });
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

  it("works without storage, and when it is full", () => {
    const full = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("full"); } };
    for (const storage of [null, full]) {
      const learning = new Learning(storage);
      learning.open("w-wing");
      solve(learning);
      expect(progressOf(learning, "w-wing").seen).toBe(1);
    }
  });
});
