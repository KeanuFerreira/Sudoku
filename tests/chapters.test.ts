import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import { CLASSIC_TECHNIQUES } from "../src/engine/difficulty";
import type { Difficulty } from "../src/engine/difficulty";
import { generatePuzzle } from "../src/engine/generate";
import { parseGrid } from "../src/engine/grid";
import { ADVANCED, BASICS, CHAPTERS, isLesson } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { FINDERS } from "../src/engine/logic";
import { NUMBERS, randomFrom } from "./helpers";

/** Whether a player who knows nothing but the singles, the basics and these lessons can finish a puzzle. */
function canFinish(givens: string, lessons: readonly Lesson[]) {
  const known = CLASSIC_TECHNIQUES.filter((technique) => !isLesson(technique) || [...BASICS, ...lessons].includes(technique));
  const board = Board.from(parseGrid(givens));
  while (!board.isFull) {
    let step = null;
    for (const technique of known) if ((step = FINDERS[technique](board))) break;
    if (!step) return false;
    board.apply(step);
  }
  return true;
}

describe("the notes on the Learn page", () => {
  it.each(CHAPTERS.filter(({ note }) => note))("are true: $name", ({ name, note, lessons }) => {
    const level = /^For (\w+) games$/.exec(name)![1].toLowerCase() as Difficulty;
    const [, count, ofTen] = /the first (\w+) (?:is|are) enough for about (\d) of 10\.$/.exec(note!)!;
    const known = ADVANCED.slice(0, ADVANCED.indexOf(lessons[0]) + NUMBERS.indexOf(count));
    const random = randomFrom(1);
    // So many that chance makes up less than the one of ten that would make a note wrong.
    const games = Array.from({ length: 100 }, () => generatePuzzle(level, random).givens);
    const done = games.filter((givens) => canFinish(givens, known));
    expect(Math.abs((10 * done.length) / games.length - Number(ofTen))).toBeLessThan(1);
  }, 60_000);
});
