import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { Puzzle } from "../src/engine/generate";
import { cellName, CELLS, digitsIn, has, parseGrid } from "../src/engine/grid";
import type { Cell, Digit } from "../src/engine/grid";
import { levelName, levelOf, LEVELS, parseLevel } from "../src/engine/level";
import { generateTwist } from "../src/engine/modes/generate";
import { MODES, TWIST_MODES } from "../src/engine/modes/modes";
import { rulesFor } from "../src/engine/modes/rulesFor";
import type { Twist } from "../src/engine/modes/rulesFor";
import {
  conflictingCells, erase, fillNotes, fromSaved, isPuzzle, isSolved, newGame, notesIn, place, setNote, toSaved, undo,
} from "../src/game/game";
import type { Game } from "../src/game/game";
import { DEFAULT_SETTINGS, lookOf, newSession, reduceSession } from "../src/game/session";
import type { Session, SessionAction } from "../src/game/session";
import { applyTip, findTip } from "../src/game/tips";
import { statusOf } from "../src/ui/play/status";
import { randomFrom, samplePuzzle } from "./helpers";

const PUZZLES = TWIST_MODES.map((mode) => generateTwist(mode, "hard", randomFrom(5)));

const [first, second, third] = [0, 1, 2];
/** An empty board, so that only the twist gets in the way. The solution doesn't matter here. */
const emptyWith = (twist: Twist): Puzzle => ({ ...samplePuzzle, givens: ".".repeat(81), ...twist });
const thermometer = emptyWith({ mode: "thermo", clues: [{ kind: "thermo", cells: [first, second, third] }] });
const noted = (game: Game, cell: Cell) => digitsIn(notesIn(game, cell));

describe("levels", () => {
  it("name a mode and a difficulty, and leave classic out", () => {
    expect(LEVELS).toHaveLength(45);
    for (const level of LEVELS) expect(levelOf(parseLevel(level))).toBe(level);
    expect(levelOf(samplePuzzle)).toBe("easy");
    expect(levelName("easy")).toBe("Easy");
    expect(parseLevel("knight-master")).toEqual({ mode: "knight", difficulty: "master" });
    expect(levelName("knight-master")).toBe("Master Knight");
  });
});

describe.each(PUZZLES)("a $mode game", (puzzle) => {
  const start = newGame(puzzle);
  const right = parseGrid(puzzle.solution);

  it("fills in exactly the notes that the twist allows", () => {
    const { candidates } = Board.from(start.values, undefined, rulesFor(puzzle));
    expect(fillNotes(start).notes).toEqual(candidates);
  });

  it("is solved by following the tips", () => {
    let game = start;
    for (let moves = 0; moves < 200 && !isSolved(game); moves++) {
      const tip = findTip(game)!;
      expect(tip.kind).toBe("step");
      game = applyTip(game, tip, true);
      for (const cell of CELLS) if (notesIn(game, cell)) expect(has(notesIn(game, cell), right[cell])).toBe(true);
    }
    expect(isSolved(game)).toBe(true);
    expect(game.mistakes).toBe(0);
  });

  it("survives being written out and read back", () => {
    const game = place(fillNotes(start), CELLS.find((cell) => !start.values[cell])!, 5, true);
    expect(fromSaved(JSON.parse(JSON.stringify(toSaved(game))))).toEqual(game);
  });
});

describe("notes along a clue", () => {
  it("are cleaned of everything a digit rules out, and all of it comes back when the digit goes", () => {
    const full = fillNotes(newGame(thermometer));
    expect([first, second, third].map((cell) => noted(full, cell))).toEqual([
      [1, 2, 3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7, 8], [3, 4, 5, 6, 7, 8, 9],
    ]);
    const placed = place(full, second, 4, true);
    expect(noted(placed, first)).toEqual([1, 2, 3]);
    expect(noted(placed, third)).toEqual([5, 6, 7, 8, 9]);
    expect(erase(placed, [second]).notes).toEqual(full.notes);
    expect(undo(placed).notes).toEqual(full.notes);
    expect(place(full, second, 4, false).notes).toEqual(full.notes);
  });

  it("only come back as far as the other digits allow", () => {
    const both = place(place(fillNotes(newGame(thermometer)), second, 4, true), third, 6, true);
    expect(noted(erase(both, [second]), first)).toEqual([1, 2, 3, 4]);
  });

  it("all come back in the end, though several digits had a part in cleaning them away", () => {
    const full = fillNotes(newGame(thermometer));
    const both = place(place(full, first, 2, true), third, 6, true);
    expect(noted(both, second)).toEqual([3, 4, 5]);
    expect(erase(erase(both, [first]), [third]).notes).toEqual(full.notes);
    expect(erase(erase(both, [third]), [first]).notes).toEqual(full.notes);
    expect(erase(place(both, first, 1, true), [first, third]).notes).toEqual(full.notes);
  });

  it("stay away from a clue that a mistake breaks, until the mistake is gone", () => {
    const full = fillNotes(newGame(thermometer));
    const belowThird = 29;
    const broken = place(place(place(full, second, 4, true), belowThird, 3, true), first, 7, true);
    // Nothing fits above the 7 and the 4, but the 4 alone would rule out a 3 there too.
    const freed = erase(broken, [belowThird]);
    expect(noted(freed, third)).toEqual([5, 6, 8, 9]);
    expect(erase(freed, [first]).notes).toEqual(place(full, second, 4, true).notes);
    expect(erase(freed, [first, second]).notes).toEqual(full.notes);
  });

  it("are cleaned again by a clue that a mistake broke, as soon as the mistake is gone", () => {
    const full = fillNotes(newGame(thermometer));
    const broken = place(place(full, second, 5, true), third, 4, true);
    expect(noted(broken, first)).toEqual([1, 2, 3]);
    expect(erase(broken, [second], [], true).notes).toEqual(place(full, third, 4, true).notes);
    // Not for players who clean up themselves.
    expect(noted(erase(broken, [second]), first)).toEqual([1, 2, 3]);
    // Not by another digit that is marked wrong either.
    const marked = place(full, first, 5, true, [first]);
    expect(erase(place(marked, second, 3, true, [first, second]), [second], [first], true).notes).toEqual(marked.notes);
  });

  it.each<[string, SessionAction[]]>([
    ["the Erase button", [{ type: "tap", cell: second }, { type: "erase" }]],
    ["the same digit", [{ type: "tap", cell: second }, { type: "press", digit: 5 }]],
    ["a tip", [{ type: "ask-tip" }, { type: "advance-tip" }, { type: "advance-tip" }]],
  ])("are cleaned again after %s takes such a mistake away, if the player wants that", (_, actions) => {
    const full = fillNotes(newGame(thermometer));
    const broken = newSession(place(place(full, second, 5, true), third, 4, true));
    const notesAfter = (cleanNotes: boolean) =>
      actions.reduce((now, action) => reduceSession(now, action, { ...DEFAULT_SETTINGS, cleanNotes }, 0), broken).game.notes;
    expect(notesAfter(true)).toEqual(place(full, third, 4, true).notes);
    expect(digitsIn(notesAfter(false)[first])).toEqual([1, 2, 3]);
  });
});

describe("a digit that is marked wrong", () => {
  // The right digits along the thermometer are 1, 4 and 9.
  const solution = "123456789456789123789123456214365897365897214897214365531642978642978531978531642";
  const [bulb, middle, tip] = [0, 3, 8];
  const game = newGame({ ...emptyWith({ mode: "thermo", clues: [{ kind: "thermo", cells: [bulb, middle, tip] }] }), solution });
  /** Fills in all notes and then writes some digits, one after another. */
  const write = (...digits: [Cell, Digit][]) =>
    digits
      .flatMap(([cell, digit]): SessionAction[] => [{ type: "tap", cell }, { type: "press", digit }, { type: "deselect" }])
      .reduce((now, action) => reduceSession(now, action, DEFAULT_SETTINGS, 0), newSession(fillNotes(game))).game;

  it("has no say in what the next digit cleans from their clue", () => {
    expect(noted(write([bulb, 5]), middle)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(noted(write([bulb, 5], [tip, 8]), middle)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(noted(write([bulb, 5], [tip, 9]), middle)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });
  it("does not stop the right one in its place from cleaning", () => {
    expect(write([bulb, 5], [bulb, 1]).notes).toEqual(write([bulb, 1]).notes);
  });
  it("brings back what the right one before it had cleaned", () => {
    expect(write([middle, 4], [middle, 6]).notes).toEqual(fillNotes(game).notes);
  });
});

describe("a note for a cell that holds a digit", () => {
  it.each(MODES)("is answered with what is in the cell (%s)", (mode) => {
    const { puzzle, givens } = newGame(PUZZLES.find((made) => made.mode === mode) ?? samplePuzzle);
    const cell = givens.findIndex((given) => given);
    const session = [{ type: "tap", cell } as const, { type: "press", digit: (givens[cell] % 9) + 1, flip: true } as const].reduce<Session>(
      (now, action) => reduceSession(now, action, DEFAULT_SETTINGS, 0), newSession(newGame(puzzle)),
    );
    expect(statusOf(session, DEFAULT_SETTINGS)).toBe(`This ${givens[cell]} is printed, so it stays.`);
  });
});

describe("a note that the twist rules out", () => {
  const on: SessionAction = { type: "set-notes-mode", on: true };
  /** Places a digit in one cell and then tries a note in others. */
  const attempt = (twist: Twist, [placed, digit]: [Cell, Digit], cells: Cell[], note: Digit) => {
    const game = place(newGame(emptyWith(twist)), placed, digit, true);
    const drag = cells.map((cell, i): SessionAction => ({ type: i ? "touch-move" : "touch-start", cell }));
    return [on, ...drag, { type: "touch-end" } as const, { type: "press", digit: note } as const].reduce<Session>(
      (session, action) => reduceSession(session, action, DEFAULT_SETTINGS, 0), newSession(game),
    );
  };
  const cage = { mode: "cages", clues: [{ kind: "cage", cells: [2, 3, 12], sum: 7 }] } as const;

  it.each<[string, Twist, [Cell, Digit], Cell[], Digit, Cell[], string]>([
    ["on a diagonal", { mode: "diagonal" }, [0, 5], [80], 5, [0], "A 5 is already on the same diagonal."],
    ["in a window", { mode: "windows" }, [10, 8], [30], 8, [10], "An 8 is already in the same window."],
    ["by a knight's move", { mode: "knight" }, [10, 5], [29], 5, [10], "A 5 is already a knight's move away."],
    ["in several cells", { mode: "diagonal" }, [0, 5], [70, 80], 5, [0], "A 5 is already on the same diagonal."],
    ["by shading", { mode: "even", clues: [{ kind: "even", cells: [40] }] }, [0, 5], [40], 3, [], "Shaded cells take even digits only."],
    ["by a thermometer", thermometer, [first, 5], [third], 6, [first, second], "That digit doesn't rise from the bulb."],
    ["by a dot", { mode: "dots", clues: [{ kind: "dot", cells: [4, 5] }] }, [4, 5], [5], 7, [4], "Digits joined by a dot are one apart."],
    ["by a cage's sum", cage, [2, 1], [3], 3, [2, 12], "That digit doesn't fit in this cage."],
    ["by a cage across boxes", cage, [2, 4], [12], 4, [2], "That digit doesn't fit in this cage."],
  ])("%s points at the reason", (_, twist, given, cells, note, blockers, status) => {
    const session = attempt(twist, given, cells, note);
    expect(cells.flatMap((cell) => noted(session.game, cell))).toEqual([]);
    expect(session).toMatchObject({ blockedBy: "twist", blockers });
    expect(statusOf(session, DEFAULT_SETTINGS)).toBe(status);
    expect(reduceSession(session, { type: "deselect" }, DEFAULT_SETTINGS, 0)).toMatchObject({ blockedBy: null, blockers: [] });
  });

  it("gives way to a digit held to see where it is", () => {
    const blocked = attempt({ mode: "knight" }, [10, 5], [29], 5);
    const holds: SessionAction[][] = [[{ type: "show", digit: 5 }], [{ type: "touch-start", cell: 10 }, { type: "hold" }]];
    for (const actions of holds) {
      const session = actions.reduce((now, action) => reduceSession(now, action, DEFAULT_SETTINGS, 0), blocked);
      expect(session).toMatchObject({ blockedBy: null, blockers: [], shown: 5 });
      expect(statusOf(session, DEFAULT_SETTINGS)).toBe("Showing every 5 and every note of 5.");
    }
  });

  it("is put down to the row, column or box where those say the same", () => {
    const session = attempt({ mode: "diagonal" }, [0, 5], [10], 5);
    expect(session.blockedBy).toBe("line");
    expect(statusOf(session, DEFAULT_SETTINGS)).toBe("A 5 is already in its row, column or box.");
  });
});

describe("the rule of the game", () => {
  const play = (twist: Twist, ...actions: SessionAction[]) =>
    actions.reduce((now, action) => reduceSession(now, action, { ...DEFAULT_SETTINGS, mistakes: "conflicts" }, 0), newSession(newGame(emptyWith(twist))));

  it("is the first hint", () => {
    expect(statusOf(newSession(newGame(thermometer)), DEFAULT_SETTINGS)).toBe("Digits rise from the bulb of a thermometer.");
  });
  it("decides what a selected cell sees", () => {
    const looks = lookOf(play({ mode: "knight" }, { type: "tap", cell: 40 }), DEFAULT_SETTINGS);
    expect([21, 23, 29, 33, 47, 51, 57, 59].every((cell) => looks[cell].background === "peer")).toBe(true);
    expect(looks[20].background).toBe("plain");
  });
  it("marks digits that break it, even when nothing repeats", () => {
    const settings = { ...DEFAULT_SETTINGS, mistakes: "conflicts" } as const;
    const session = play(thermometer, { type: "tap", cell: second }, { type: "press", digit: 1 });
    expect(lookOf(session, settings)[second].isWrong).toBe(true);
    expect(statusOf(session, settings)).toBe("This 1 doesn't fit. Press it again to take it off.");
  });
  it("never blames a printed digit", () => {
    // Without the printed 4, the 5 and the 6 before it would fit.
    const start = newGame({ ...thermometer, givens: `..4${".".repeat(78)}` });
    expect(conflictingCells(place(place(start, first, 5, true), second, 6, true))).toEqual([first, second]);
  });
});

describe("a tip", () => {
  it("gives the reasons that the twist adds", () => {
    const givens = Array.from(samplePuzzle.solution, (digit, cell) => ([7, 12, 56].includes(cell) ? digit : ".")).join("");
    expect(findTip(newGame({ ...emptyWith({ mode: "knight" }), givens }))).toMatchObject({
      step: { explanation: expect.stringContaining("Row 3, column 2 is a knight's move from the 1 in row 2, column 4.") },
    });
  });
});

describe("a tip about a clue", () => {
  it("shows the notes it reasons from, but not before it gives the move away", () => {
    // The 9 at the end of the row takes the 9 from the thermometer's tip. So the cells before it lose a digit too.
    const solution = "123456789456789123789123456214365897365897214897214365531642978642978531978531642";
    const game = newGame({ ...thermometer, solution, givens: `${".".repeat(8)}9${".".repeat(72)}` });
    const nudge = reduceSession(newSession(game), { type: "ask-tip" }, DEFAULT_SETTINGS, 0);
    const shown = reduceSession(nudge, { type: "advance-tip" }, DEFAULT_SETTINGS, 0);
    const notesOf = (session: Session) =>
      [first, second, third].map((cell) => digitsIn(lookOf(session, DEFAULT_SETTINGS)[cell].notes));
    expect(notesOf(nudge)).toEqual([[], [], []]);
    expect(notesOf(shown)).toEqual([[1, 2, 3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7, 8], [3, 4, 5, 6, 7, 8]]);
  });
  it("is about a note that is still there", () => {
    // Column 1 rules 4 and 6 out of the first cell, so the second can't be 5. Row 1 does the same for 3, 5 and 7.
    const solution = "891234567234567891567891234912345678345678912678912345789123456123456789456789123";
    const puzzle: Puzzle = {
      ...samplePuzzle, solution, mode: "dots", clues: [{ kind: "dot", cells: [first, second] }],
      givens: Array.from(solution, (digit, cell) => ([3, 4, 27, 36, 45].includes(cell) ? digit : ".")).join(""),
    };
    const start = fillNotes(newGame(puzzle));
    const wordsOf = (game: Game) => {
      const tip = findTip(game)!;
      return tip.kind === "step" ? { out: tip.step.eliminations, words: tip.step.explanation } : null;
    };
    const { out } = wordsOf(start)!;
    expect(out.length).toBeGreaterThan(1);
    const [done, next] = out;
    const lean = setNote(start, done.digit, false, [done.cell]);
    const after = wordsOf(lean)!;
    expect(after.out).toEqual(out.slice(1));
    expect(after.words).toContain(`If ${cellName(next.cell)} were ${next.digit},`);
  });
});

describe("saved puzzles", () => {
  const byMode = Object.fromEntries(PUZZLES.map((puzzle) => [puzzle.mode!, puzzle]));
  const { jigsaw, even, thermo, dots, cages, knight } = byMode;
  const [shaded, dotted] = [even, dots].map((puzzle) => puzzle.clues![0].cells);
  it.each<[string, object]>([
    ["an unknown mode", { ...knight, mode: "bishop" }],
    ["a solution that breaks the rule of its mode", { ...samplePuzzle, mode: "knight" }],
    ["a jigsaw without its boxes", { ...samplePuzzle, mode: "jigsaw" }],
    ["boxes that repeat a digit", { ...jigsaw, regions: "0".repeat(81) }],
    ["boxes that don't exist", { ...jigsaw, regions: "9".repeat(81) }],
    ["odd boxes in another mode", { ...knight, regions: jigsaw.regions }],
    ["an unknown clue", { ...even, clues: [{ kind: "arrow", cells: [0, 1] }] }],
    ["a clue without cells", { ...thermo, clues: [{ kind: "thermo", cells: [] }] }],
    ["a clue off the board", { ...thermo, clues: [{ kind: "thermo", cells: [80, 81] }] }],
    ["a clue that shades two cells", { ...even, clues: [{ kind: "even", cells: [...shaded, even.clues![1].cells[0]] }] }],
    ["a dot between three cells", { ...dots, clues: [{ kind: "dot", cells: [...dotted, 80] }] }],
    ["clues that are not a list", { ...cages, clues: "many" }],
  ])("with %s are turned away", (_, puzzle) => {
    expect(isPuzzle(puzzle)).toBe(false);
  });
  it("are fine otherwise", () => {
    expect(PUZZLES.every(isPuzzle)).toBe(true);
  });
});
