import { describe, expect, test } from "vitest";
import { ALL_DIGITS, bit, CELLS, cellAt, has } from "../src/engine/grid";
import { CLASSIC, digitsSeenBy } from "../src/engine/rules";
import type { Mask } from "../src/engine/grid";
import { solveByLogic } from "../src/engine/logic";
import { hasUniqueSolution } from "../src/engine/search";
import {
  clearNotes, crossedOut, fillNotes, isSolved, newGame, notesIn, place, replaceNotes, undo, wrongCells,
} from "../src/game/game";
import type { Game } from "../src/game/game";
import { applyTip, describeTip, findTip } from "../src/game/tips";
import type { Tip } from "../src/game/tips";
import { puzzleFrom, samplePuzzle } from "./helpers";

// Written to hold whichever techniques the engine knows: with fewer of them, tips reveal more digits.

const easy = newGame(samplePuzzle);
/** Puzzles that need notes, from pairs up to more than the app can explain. */
const HARD = [
  "1.....569492.561.8.561.924...964.8.1.64.1....218.356.4.4.5...169.5.614.2621.....5",
  "4.....8.5.3..........7......2.....6.....8.4......1.......6.3.7.5..2.....1.4......",
  "52...6.........7.13...........4..8..6......5...........418.........3..2...87.....",
  "8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..",
  "..9748...7.........2.1.9.....7...24..64.1.59..98...3.....8.3.2.........6...2759..",
].map((givens) => newGame(puzzleFrom(givens)));

/** A position that no single solves, so the next step has to come from notes. */
const stuck = HARD.map((game) => {
  let next = game;
  for (let tip = findTip(next); tip?.kind === "step" && tip.step.placements.length; tip = findTip(next)) {
    next = applyTip(next, tip, true);
  }
  return next;
}).filter((game) => !isSolved(game));

const withNotes = (game: Game, notesFor: (cell: number) => Mask) =>
  replaceNotes(game, new Map(CELLS.map((cell) => [cell, notesFor(cell)])));

/** Follows tips to the end, checking each one, and returns them. */
function followTips(start: Game, cleanNotes = true): Tip[] {
  const tips: Tip[] = [];
  const seen = new Set<string>();
  let game = start;
  for (let tip = findTip(game); tip; tip = findTip(game)) {
    const next = applyTip(game, tip, cleanNotes);
    expect(next).not.toBe(game);
    expect(next.mistakes).toBe(start.mistakes);
    if (tip.kind === "mistakes") expect(wrongCells(next)).toEqual([]);
    if (tip.kind === "step") {
      const key = JSON.stringify([tip.step.technique, tip.step.placements, tip.step.eliminations]);
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      for (const { cell, digit } of tip.step.eliminations) {
        expect(digit).not.toBe(game.solution[cell]);
        expect(has(notesIn(next, cell), digit)).toBe(false);
        expect(notesIn(next, cell)).not.toBe(0);
        expect(has(crossedOut(next)[cell], game.solution[cell])).toBe(false);
      }
    }
    game = next;
    tips.push(tip);
  }
  expect(isSolved(game)).toBe(true);
  return tips;
}

/** Numbers that look random but are the same each time. */
function dice(seed: number) {
  let state = seed;
  return (sides: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * sides);
  };
}

describe("finding a tip", () => {
  test("a solved game has none", () => {
    expect(findTip({ ...easy, values: easy.solution })).toBeNull();
  });

  test("wrong digits come first, all of them", () => {
    const game = place(place(easy, cellAt(0, 2), 1, true), cellAt(0, 3), 2, true);
    const tip = findTip(game)!;
    expect(tip).toEqual({ kind: "mistakes", cells: [cellAt(0, 2), cellAt(0, 3)] });
    const cleared = applyTip(game, tip, true);
    expect(cleared.values).toEqual(easy.values);
  });

  test("notes that are wrong do not hide a digit the rules prove", () => {
    const expected = findTip(easy);
    const misled = withNotes(easy, (cell) => bit(easy.solution[cell] % 9 + 1));
    expect(findTip(misled)).toEqual(expected);
  });

  test("a few loose notes are not taken for proof", () => {
    // Someone who notes only the likeliest digit has not ruled out the others, not even after clearing full notes.
    for (const game of stuck) {
      for (const before of [game, clearNotes(fillNotes(game))]) {
        expect(findTip(withNotes(before, (cell) => bit(game.solution[cell])))).toEqual(findTip(game));
      }
    }
  });

  test("notes that leave out the right digit are ignored", () => {
    for (const game of stuck) {
      const misled = withNotes(game, (cell) => ALL_DIGITS & ~digitsSeenBy(cell, game.values, CLASSIC) & ~bit(game.solution[cell]));
      expect(findTip(misled)).toEqual(findTip(game));
    }
  });
});

describe("ruling notes out", () => {
  const cases = stuck.flatMap((game) => {
    const tip = findTip(game)!;
    return tip.kind === "step" && tip.step.eliminations.length ? [{ game, step: tip.step }] : [];
  });

  test("without any notes, the cells the tip changes get theirs", () => {
    for (const { game, step } of cases) {
      const next = applyTip(game, findTip(game)!, true);
      const changed = new Set(step.eliminations.map(({ cell }) => cell));
      for (const cell of CELLS) expect(notesIn(next, cell) !== 0).toBe(changed.has(cell));
    }
  });

  test("never brings back notes the player had removed", () => {
    for (const { game, step } of cases) {
      const lean = withNotes(game, (cell) => bit(game.solution[cell]) | step.eliminations.reduce(
        (mask, other) => (other.cell === cell ? mask | bit(other.digit) : mask), 0,
      ));
      const next = applyTip(lean, findTip(lean)!, true);
      for (const { cell } of step.eliminations) expect(notesIn(next, cell)).toBe(bit(game.solution[cell]));
    }
  });

  test("leaves unfinished notes as the player wants them, and counts as done", () => {
    for (const { game } of cases) {
      const loose = withNotes(game, (cell) => bit(game.solution[cell]));
      const next = applyTip(loose, findTip(loose)!, true);
      expect(next.notes).toEqual(loose.notes);
      expect(findTip(next)).not.toEqual(findTip(loose));
      expect(undo(next).undoable).toEqual(loose.undoable);
    }
  });

  test("lists only what is still to be removed", () => {
    for (const { game, step } of cases) {
      const [first, ...rest] = step.eliminations;
      const partly = withNotes(fillNotes(game), (cell) =>
        ALL_DIGITS & ~digitsSeenBy(cell, game.values, CLASSIC) & ~(cell === first.cell ? bit(first.digit) : 0));
      const tip = findTip(partly)!;
      if (rest.length) expect(tip).toMatchObject({ kind: "step", step: { technique: step.technique, eliminations: rest } });
      else expect(tip).not.toMatchObject({ kind: "step", step: { eliminations: [first] } });
    }
  });
});

describe("following tips all the way", () => {
  test("solves an easy puzzle without revealing anything", () => {
    const tips = followTips(easy);
    if (solveByLogic(easy.values).difficulty) expect(tips.every((tip) => tip.kind === "step")).toBe(true);
  });

  test.each(HARD.map((game) => [game.puzzle.id, game] as const))("solves %s", (_, game) => {
    followTips(game);
    followTips(game, false);
    followTips(fillNotes(game));
  });

  test("solves the puzzle from any mess a player can make", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const roll = dice(seed);
      let game = seed % 2 ? fillNotes(HARD[seed % HARD.length]) : HARD[seed % HARD.length];
      for (let move = 0; move < 25; move++) {
        const cell = roll(81);
        const isRight = roll(3) > 0;
        if (roll(2)) game = replaceNotes(game, new Map([[cell, roll(512)]]));
        else game = place(game, cell, isRight ? game.solution[cell] : roll(9) + 1, roll(2) === 0);
      }
      followTips(game, seed % 3 > 0);
    }
  });
});

describe("words", () => {
  const cell = cellAt(3, 4);

  test("speak of one or several", () => {
    const words = (cells: number[]) => describeTip({ tip: { kind: "mistakes", cells }, stage: "full" });
    expect(words([cell]).action).toBe("Clear it");
    expect(words([cell, 1]).action).toBe("Clear them");
  });

  test("a reveal keeps the digit back until asked", () => {
    const tip: Tip = { kind: "reveal", answer: { cell, digit: 6 } };
    expect(describeTip({ tip, stage: "nudge" }).message).not.toContain("6");
    expect(describeTip({ tip, stage: "full" })).toMatchObject({
      message: "The 6 goes in row 4, column 5.",
      action: "Place the 6",
    });
  });

  test("every tip on the way has something to say at each stage", () => {
    for (const tip of followTips(HARD[0])) {
      for (const stage of ["nudge", "full"] as const) {
        const { title, message, action } = describeTip({ tip, stage });
        for (const text of [title, message, action]) {
          expect(text).not.toBe("");
          expect(text).not.toMatch(/candidate|pencil|undefined|[!\u2014]/i);
        }
      }
    }
  });
});

test("the puzzles used here have one solution, and most of them need notes", () => {
  for (const { givens } of HARD) expect(hasUniqueSolution(givens)).toBe(true);
  expect(stuck.length).toBeGreaterThan(HARD.length / 2);
});
