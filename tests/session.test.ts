import { describe, expect, test } from "vitest";
import { bit, CELLS, cellAt, columnOf, digitsIn, has, HOUSES, maskOf, rowOf } from "../src/engine/grid";
import type { Cell, Digit } from "../src/engine/grid";
import { canFinish, COLORS, fillNotes, isSolved, newGame, notesIn, progress, wrongCells } from "../src/game/game";
import type { Color } from "../src/game/game";
import {
  canErase, DEFAULT_SETTINGS, digitsLeft, elapsedAt, line, lookOf, newSession, notedDigits, reduceSession, writesNotes,
} from "../src/game/session";
import type { Session, SessionAction, Settings } from "../src/game/session";
import { PEERS, samplePuzzle, SOLUTION } from "./helpers";

// 53. .7. ...             534 678 912
// 6.. 195 ...             672 195 348
// .98 ... .6.             198 342 567
// 8.. .6. ..3             859 761 423
// 4.. 8.3 ..1             426 853 791
// 7.. .2. ..6             713 924 856
// .6. ... 28.             961 537 284
// ... 419 ..5             287 419 635
// ... .8. .79             345 286 179
const at = (row: number, column: number) => cellAt(row - 1, column - 1);
const right = (cell: Cell): Digit => Number(SOLUTION[cell]);
const [given, a, b, c] = [at(1, 1), at(1, 3), at(1, 4), at(1, 6)];

const fresh = newSession(newGame(samplePuzzle));
const lenient: Settings = { ...DEFAULT_SETTINGS, mistakes: "conflicts" };

const act = (session: Session, actions: SessionAction[], settings = DEFAULT_SETTINGS, now = 0) =>
  actions.reduce((state, action) => reduceSession(state, action, settings, now), session);
const tap = (cell: Cell): SessionAction[] => [{ type: "touch-start", cell }, { type: "touch-end" }];
const drag = (...cells: Cell[]): SessionAction[] => [
  { type: "touch-start", cell: cells[0] },
  ...cells.slice(1).map((cell): SessionAction => ({ type: "touch-move", cell })),
  { type: "touch-end" },
];
const press = (digit: Digit, flip = false): SessionAction => ({ type: "press", digit, flip });
const notesOn: SessionAction = { type: "set-notes-mode", on: true };
const undo: SessionAction = { type: "undo" };
const penOn: SessionAction = { type: "set-color-mode", on: true };
const penOff: SessionAction = { type: "set-color-mode", on: false };
const pick = (color: Color, typed = false): SessionAction => ({ type: "press-color", color, typed });
const [orange, teal] = COLORS;

const notesAt = (session: Session, cell: Cell) => digitsIn(notesIn(session.game, cell));
const cellsNoting = (session: Session, digit: Digit) => CELLS.filter((cell) => has(notesIn(session.game, cell), digit));

/** Everything filled in correctly except the cells given. */
const almostSolved = (...open: Cell[]) =>
  act(fresh, CELLS.filter((cell) => !open.includes(cell) && !fresh.game.givens[cell]).flatMap((cell) => [
    ...tap(cell), press(right(cell)), { type: "deselect" },
  ]));

describe("selecting", () => {
  test("a tap selects a cell, and a second tap lets go of it", () => {
    const selected = act(fresh, tap(a));
    expect(selected.selection).toEqual([a]);
    expect(act(selected, tap(a)).selection).toEqual([]);
    expect(act(selected, tap(b)).selection).toEqual([b]);
  });

  test("a screen reader's tap works the same", () => {
    const selected = act(fresh, [{ type: "tap", cell: a }]);
    expect(selected.selection).toEqual([a]);
    expect(act(selected, [{ type: "tap", cell: a }]).selection).toEqual([]);
  });

  test("a drag selects several cells and leaves out the givens", () => {
    expect(act(fresh, drag(given, at(1, 2), a, b, at(1, 5), c)).selection).toEqual([a, b, c]);
    expect(act(fresh, drag(given, at(1, 2))).selection).toEqual([at(1, 2)]);
  });

  test("a drag that skips cells still selects the ones it passed", () => {
    expect(act(fresh, drag(a, at(1, 9))).selection).toEqual([a, b, c, at(1, 7), at(1, 8), at(1, 9)]);
    expect(line(at(1, 1), at(3, 3))).toEqual([at(2, 2), at(3, 3)]);
    expect(line(at(5, 5), at(5, 5))).toEqual([]);
  });

  test("a drag that starts on the selected cell and comes back to it keeps the selection", () => {
    expect(act(fresh, [...tap(a), ...drag(a, b, a)]).selection).toEqual([a, b]);
  });

  test("a tap on one of several selected cells selects only that one", () => {
    expect(act(fresh, [...drag(a, b), ...tap(a)]).selection).toEqual([a]);
  });

  test("moving or lifting without a touch does nothing", () => {
    expect(act(fresh, [{ type: "touch-move", cell: a }, { type: "touch-end" }])).toBe(fresh);
  });

  test("a digit pressed before the finger lifts goes in, and lifting keeps the cell selected", () => {
    const session = act(fresh, [...tap(a), { type: "touch-start", cell: a }, press(4), { type: "touch-end" }]);
    expect(session.game.values[a]).toBe(4);
    expect(session.selection).toEqual([a]);
  });

  test("arrow keys move, stop at the edge, and extend past the givens", () => {
    const move = (direction: "up" | "down" | "left" | "right", extend = false): SessionAction => ({ type: "move", direction, extend });
    expect(act(fresh, [move("up")]).selection).toEqual([at(5, 5)]);
    expect(act(fresh, [...tap(a), move("up")]).selection).toEqual([a]);
    expect(act(fresh, [...tap(a), move("down")]).selection).toEqual([at(2, 3)]);
    expect(act(fresh, [...tap(b), move("right", true), move("right", true)]).selection).toEqual([b, c]);
  });
});

describe("writing with a selected cell", () => {
  test("a digit goes in, and the same digit again takes it out", () => {
    const placed = act(fresh, [...tap(a), press(4)]);
    expect(placed.game.values[a]).toBe(4);
    expect(placed.event?.kind).toBe("placed");
    expect(act(placed, [press(4)]).game.values[a]).toBe(0);
  });

  test("givens stay", () => {
    const session = act(fresh, [...tap(given), press(4)]);
    expect(session.game).toBe(fresh.game);
    expect(session.event?.kind).toBe("blocked");
  });

  test("notes mode writes and removes notes", () => {
    const noted = act(fresh, [notesOn, ...tap(a), press(1), press(4)]);
    expect(notesAt(noted, a)).toEqual([1, 4]);
    expect(notedDigits(noted)).toBe(maskOf([1, 4]));
    expect(notesAt(act(noted, [press(1)]), a)).toEqual([4]);
  });

  test("Shift does the opposite of the mode", () => {
    expect(notesAt(act(fresh, [...tap(a), press(4, true)]), a)).toEqual([4]);
    expect(act(fresh, [notesOn, ...tap(a), press(4, true)]).game.values[a]).toBe(4);
  });

  test("a note that cannot be right is refused, and the digits in the way are shown", () => {
    const session = act(fresh, [notesOn, ...tap(a), press(8)]);
    expect(notesAt(session, a)).toEqual([]);
    expect(session.blockers).toEqual([at(3, 3)]);
    expect(session.event?.kind).toBe("blocked");
    expect(lookOf(session, DEFAULT_SETTINGS)[at(3, 3)].background).toBe("blocker");
    expect(act(session, [press(4)]).blockers).toEqual([]);
  });

  test("a note ruled out since then can still be removed, and the keypad shows it as on", () => {
    const manual = { ...DEFAULT_SETTINGS, cleanNotes: false };
    const session = act(fresh, [...tap(a), press(4, true), ...tap(at(2, 2)), press(4), ...tap(a), notesOn], manual);
    expect(notesAt(session, a)).toEqual([4]);
    expect(notedDigits(session)).toBe(bit(4));
    expect(notesAt(act(session, [press(4)], manual), a)).toEqual([]);
  });
});

describe("writing in several cells", () => {
  const several = act(fresh, drag(a, b, c));

  test("always takes notes, with or without Shift", () => {
    expect(writesNotes(several)).toBe(true);
    for (const flip of [false, true]) {
      expect(cellsNoting(act(several, [press(2, flip)]), 2)).toEqual([a, b, c]);
      expect(cellsNoting(act(several, [notesOn, press(2, flip)]), 2)).toEqual([a, b, c]);
    }
  });

  test("adds a note until every cell has it, then removes it", () => {
    const one = act(fresh, [...tap(b), press(2, true), ...drag(a, b, c)]);
    expect(notedDigits(one)).toBe(0);
    const all = act(one, [press(2)]);
    expect(cellsNoting(all, 2)).toEqual([a, b, c]);
    expect(notedDigits(all)).toBe(bit(2));
    expect(cellsNoting(act(all, [press(2)]), 2)).toEqual([]);
  });

  test("cells that cannot take the note are skipped and do not stop it from toggling", () => {
    // Column 3 has an 8, columns 4 and 6 of box 2 are free for it.
    const added = act(several, [press(8)]);
    expect(cellsNoting(added, 8)).toEqual([c]);
    expect(notedDigits(added)).toBe(bit(8));
    expect(cellsNoting(act(added, [press(8)]), 8)).toEqual([]);
  });

  test("when no cell can take the note, everything in the way is shown", () => {
    const session = act(several, [press(7)]);
    expect(session.blockers).toEqual([at(1, 5)]);
  });

  test("is one undo step", () => {
    expect(act(several, [press(2), undo]).game.notes).toEqual(fresh.game.notes);
  });

  test("erasing clears digits first, then notes", () => {
    const session = act(fresh, [...tap(a), press(4), ...tap(b), press(6, true), ...drag(a, b), { type: "erase" }]);
    expect(session.game.values[a]).toBe(0);
    expect(notesAt(session, b)).toEqual([6]);
    expect(canErase(session)).toBe(true);
    expect(canErase(act(session, [{ type: "erase" }]))).toBe(false);
  });
});

describe("a digit in hand", () => {
  test("is picked up and put down with its key", () => {
    const holding = act(fresh, [press(4)]);
    expect(holding.held).toBe(4);
    expect(act(holding, [press(5)]).held).toBe(5);
    expect(act(holding, [press(4)]).held).toBeNull();
  });

  test("goes into each cell tapped, and comes off again with a second tap", () => {
    const session = act(fresh, [press(4), ...tap(a), ...tap(at(2, 8))]);
    expect([session.game.values[a], session.game.values[at(2, 8)]]).toEqual([4, 4]);
    expect(act(session, tap(a)).game.values[a]).toBe(0);
    expect(session.selection).toEqual([]);
  });

  test("writes one digit per touch, so a slipping finger does no harm", () => {
    const session = act(fresh, [press(4), ...drag(a, b, c)]);
    expect(session.game.undoable).toHaveLength(1);
  });

  test("is swapped by tapping another digit on the board", () => {
    const session = act(fresh, [press(4), ...tap(at(1, 5))]);
    expect(session.held).toBe(7);
    expect(session.game).toBe(fresh.game);
    expect(act(session, [notesOn, ...tap(given)]).held).toBe(5);
  });

  test("Shift takes it in hand for the other mode", () => {
    const forNotes = act(fresh, [press(4, true)]);
    expect([forNotes.held, forNotes.notesMode]).toEqual([4, true]);
    const forDigits = act(forNotes, [press(6, true)]);
    expect([forDigits.held, forDigits.notesMode]).toEqual([6, false]);
  });

  test("is put down once all nine are on the board", () => {
    const session = act(fresh, [press(5), ...CELLS.filter((cell) => right(cell) === 5 && !fresh.game.givens[cell]).flatMap(tap)]);
    expect(session.held).toBeNull();
    expect(session.event?.kind).toBe("digit-done");
  });

  test("stays in hand while one of the nine is shown as wrong", () => {
    const fives = CELLS.filter((cell) => right(cell) === 5 && !fresh.game.givens[cell]);
    const session = act(fresh, [press(5), ...tap(a), ...fives.slice(1).flatMap(tap)]);
    expect(session.held).toBe(5);
    expect(digitsLeft(session.game, 5, DEFAULT_SETTINGS)).toBe(1);
    // Without marks the app must not give the mistake away.
    expect(digitsLeft(session.game, 5, { ...DEFAULT_SETTINGS, mistakes: "never" })).toBe(0);
  });
});

describe("painting notes", () => {
  const painting = act(fresh, [press(2), notesOn]);

  test("one drag adds a note to every open cell on the way, as one undo step", () => {
    const session = act(painting, drag(a, at(1, 9)));
    expect(cellsNoting(session, 2)).toEqual([a, b, c, at(1, 8), at(1, 9)]);
    expect(session.game.undoable).toHaveLength(1);
    expect(act(session, [undo]).game.notes).toEqual(fresh.game.notes);
    expect(act(session, [undo, { type: "redo" }]).game.notes).toEqual(session.game.notes);
  });

  test("two drags are two undo steps", () => {
    const session = act(painting, [...drag(a, b), ...drag(c, at(1, 8))]);
    expect(cellsNoting(act(session, [undo]), 2)).toEqual([a, b]);
  });

  test("going back over a cell changes nothing", () => {
    expect(act(painting, drag(a, b, a, b, a)).game).toEqual(act(painting, drag(a, b)).game);
  });

  test("a drag that starts on a note removes it from every cell on the way", () => {
    const session = act(painting, [...drag(a, at(1, 9)), ...drag(b, c, at(1, 8))]);
    expect(cellsNoting(session, 2)).toEqual([a, at(1, 9)]);
  });

  test("a drag that starts on a cell where the note cannot go still paints the rest", () => {
    const started = act(painting, [{ type: "touch-start", cell: at(1, 7) }]);
    expect(started.blockers).toEqual([at(7, 7)]);
    const session = act(started, [{ type: "touch-move", cell: at(1, 9) }, { type: "touch-end" }]);
    expect(cellsNoting(session, 2)).toEqual([at(1, 8), at(1, 9)]);
    expect(session.blockers).toEqual([]);
    expect(session.game.undoable).toHaveLength(1);
  });

  test("a drag that starts on a filled cell paints the digit that was in hand", () => {
    const session = act(painting, drag(given, at(1, 2), a, b));
    expect(session.held).toBe(2);
    expect(cellsNoting(session, 2)).toEqual([a, b]);
  });

  test("undo in the middle of a drag ends it and does not mix up the steps", () => {
    const before = act(painting, tap(at(2, 8)));
    const session = act(before, [
      { type: "touch-start", cell: a }, { type: "touch-move", cell: b }, undo, { type: "touch-move", cell: c }, { type: "touch-end" },
    ]);
    expect(session.game.notes).toEqual(before.game.notes);
    expect(session.game.undoable).toEqual(before.game.undoable);
  });
});

describe("mistakes", () => {
  const noted = newSession(fillNotes(fresh.game));
  const isMarked = (session: Session, settings: Settings) => lookOf(session, settings)[a].isWrong;

  test("shown right away: a wrong digit is marked, counted once and leaves the notes alone", () => {
    const session = act(noted, [...tap(a), press(1)]);
    expect(session.event?.kind).toBe("mistake");
    expect(isMarked(session, DEFAULT_SETTINGS)).toBe(true);
    expect(session.game.mistakes).toBe(1);
    expect(session.game.notes).toEqual(noted.game.notes);
  });

  test("a digit marked as wrong rules out no notes, so none are missing once it is gone", () => {
    const manual = act(noted, [...tap(at(2, 2)), press(7), ...tap(a), press(1)]);
    const filled = act(manual, [{ type: "fill-notes" }, ...tap(a), { type: "erase" }]);
    expect(notesAt(filled, at(3, 1))).toContain(1);
    const erased = act(manual, [...tap(at(3, 1)), press(2), { type: "erase" }]);
    expect(notesAt(erased, at(3, 1))).toContain(1);
  });

  test("shown on conflict: only repeats are marked", () => {
    const quiet = act(noted, [...tap(a), press(1)], lenient);
    expect(quiet.event?.kind).toBe("placed");
    expect(isMarked(quiet, lenient)).toBe(false);
    expect(isMarked(act(noted, [...tap(a), press(5)], lenient), lenient)).toBe(true);
  });

  test("never shown: nothing is marked", () => {
    const never: Settings = { ...DEFAULT_SETTINGS, mistakes: "never" };
    expect(isMarked(act(noted, [...tap(a), press(5)], never), never)).toBe(false);
  });

  test("taking back a wrong digit restores the notes it cleaned away", () => {
    const session = act(noted, [...tap(a), press(1), press(1)], lenient);
    expect(session.game.values).toEqual(noted.game.values);
    expect(session.game.notes).toEqual(noted.game.notes);
  });

  test("taking back one of two repeated digits leaves the notes the other one rules out", () => {
    // The 1 in row 1 belongs in column 8.
    const both = act(noted, [...tap(a), press(1), ...tap(at(1, 8)), press(1)], lenient);
    const expected = act(noted, [...tap(at(1, 8)), press(1)], lenient);
    expect(act(both, [...tap(a), { type: "erase" }], lenient).game.notes).toEqual(expected.game.notes);
  });

  test("a full but wrong board says so, unless wrong digits are marked already", () => {
    const wrong = (settings: Settings) => act(almostSolved(a, b), [...tap(a), press(6), ...tap(b), press(4)], settings);
    for (const mistakes of ["conflicts", "never"] as const) {
      const session = wrong({ ...DEFAULT_SETTINGS, mistakes });
      expect(session.tip).toMatchObject({ tip: { kind: "mistakes", cells: [a, b] }, stage: "nudge" });
      // Nobody asked for this one, so it only counts when the player wants to see where.
      expect(session.game.tips).toBe(0);
      expect(act(session, [{ type: "dismiss-tip" }, { type: "ask-tip" }]).game.tips).toBe(1);
      const cleared = act(session, [{ type: "advance-tip" }, { type: "advance-tip" }]);
      expect(cleared.game.tips).toBe(1);
      expect(wrongCells(cleared.game)).toEqual([]);
    }
    expect(wrong(DEFAULT_SETTINGS).tip).toBeNull();
  });
});

describe("completing a row, column or box", () => {
  const [row, column, box] = [0, 9, 18].map((first) => (index: number) => HOUSES[first + index - 1]);
  const sorted = (cells: Iterable<Cell>) => [...new Set(cells)].sort((x, y) => x - y);
  const completedIn = (session: Session) => sorted(session.event!.completed);
  const withMistakes = (mistakes: Settings["mistakes"]): Settings => ({ ...DEFAULT_SETTINGS, mistakes });
  const write = (session: Session, cells: Cell[], settings = DEFAULT_SETTINGS, digitFor = right) =>
    act(session, cells.flatMap((cell) => [...tap(cell), press(digitFor(cell)), { type: "deselect" } as const]), settings);

  const openInRow = row(1).filter((cell) => !fresh.game.givens[cell]);
  const last = openInRow.at(-1)!;
  const allButLast = write(fresh, openInRow.slice(0, -1));

  test("is told once the last digit goes in, by a key, a finger or a tip", () => {
    expect(allButLast.event).toMatchObject({ kind: "placed", completed: [] });
    for (const actions of [[...tap(last), press(right(last))], [press(right(last)), ...tap(last)]]) {
      const session = act(allButLast, actions);
      expect(session.event!.completed[0]).toBe(last);
      expect(completedIn(session)).toEqual(row(1));
    }
    const other = at(9, 1);
    const tipped = act(almostSolved(a, other), [{ type: "ask-tip" }, { type: "advance-tip" }, { type: "advance-tip" }]);
    const isAtA = tipped.event!.completed[0] === a;
    expect(tipped.game.values[isAtA ? a : other]).toBe(right(isAtA ? a : other));
    expect(completedIn(tipped)).toEqual(sorted(isAtA ? [...row(1), ...column(3), ...box(1)] : [...row(9), ...column(1), ...box(7)]));
  });

  test("tells all that one digit completes, and only those", () => {
    expect(completedIn(write(almostSolved(a, at(9, 1)), [a]))).toEqual(sorted([...row(1), ...column(3), ...box(1)]));
    expect(completedIn(write(almostSolved(a, at(9, 3), at(2, 2)), [a]))).toEqual(row(1));
  });

  test("counts the lines that a game mode adds", () => {
    const { game } = almostSolved(at(5, 5), at(5, 2), at(3, 5));
    const start = newSession({ ...game, puzzle: { ...game.puzzle, mode: "diagonal" } });
    const diagonals = CELLS.filter((cell) => rowOf(cell) === columnOf(cell) || rowOf(cell) + columnOf(cell) === 8);
    expect(completedIn(write(start, [at(5, 5)]))).toEqual(sorted([...box(5), ...diagonals]));
  });

  test("says nothing when digits come back or go away, nor for notes and colors, nor twice", () => {
    const done = write(allButLast, [last]);
    expect(act(done, [undo, { type: "redo" }]).event).toBe(done.event);
    const quiet: SessionAction[][] = [[...tap(last), { type: "erase" }], [{ type: "fill-notes" }], [penOn, ...tap(last)]];
    for (const actions of quiet) expect(completedIn(act(done, actions))).toEqual([]);
    // The row was full before this digit replaced another one.
    expect(completedIn(write(done, [last], withMistakes("never"), () => 9))).toEqual([]);
  });

  test("waits while something in it is red", () => {
    // Any other digit for the last cell repeats one in the row.
    for (const [mistakes, isRed] of [["instant", true], ["conflicts", true], ["never", false]] as const) {
      const wrong = write(allButLast, [last], withMistakes(mistakes), () => 9);
      expect(completedIn(wrong)).toEqual(isRed ? [] : row(1));
      expect(completedIn(write(wrong, [last], withMistakes(mistakes)))).toEqual(isRed ? row(1) : []);
    }
  });

  test("doesn't give away a mistake that isn't shown", () => {
    // These two have traded places, which repeats nothing.
    const [x, y] = [at(1, 7), at(1, 8)];
    const traded = write(fresh, openInRow, lenient, (cell) => right(cell === x ? y : cell === y ? x : cell));
    expect(wrongCells(traded.game)).toEqual([x, y]);
    expect(completedIn(traded)).toEqual(row(1));
  });

  test("leaves a solved board to its own wave", () => {
    expect(write(almostSolved(a), [a]).event).toMatchObject({ kind: "solved", completed: [] });
  });
});

describe("solving", () => {
  const solved = act({ ...almostSolved(a), runningSince: 1000 }, [press(4), { type: "touch-start", cell: a }], DEFAULT_SETTINGS, 5000);

  test("stops the clock and puts everything down", () => {
    expect(isSolved(solved.game)).toBe(true);
    expect(solved).toMatchObject({ runningSince: null, held: null, touch: null, selection: [], event: { kind: "solved" } });
    expect(solved.game.elapsed).toBe(4000);
  });

  test("ends the game: nothing changes it any more, not even the touch still going on", () => {
    const after = act(solved, [
      { type: "touch-move", cell: b }, { type: "touch-end" }, ...drag(a, b), press(1), notesOn, undo, { type: "erase" },
      { type: "fill-notes" }, { type: "ask-tip" }, { type: "resume" }, { type: "move", direction: "up" },
    ], DEFAULT_SETTINGS, 9000);
    expect(after).toBe(solved);
  });

  test("can be done all over again", () => {
    const again = act(solved, [{ type: "restart" }], DEFAULT_SETTINGS, 9000);
    expect(again.game).toEqual(fresh.game);
    expect(again.runningSince).toBe(9000);
  });
});

describe("finishing", () => {
  const finish: SessionAction = { type: "finish" };
  const offered: Settings = { ...DEFAULT_SETTINGS, offerFinish: true };
  // Row 1 lacks 4 and 6, and row 4 lacks 5.
  const d = at(4, 2);
  const open = almostSolved(a, b, d).game;
  const noted = (digits: Record<Cell, Digit[]>) => ({ ...open, notes: CELLS.map((cell) => maskOf(digits[cell] ?? [])) });
  const ready = noted({ [a]: [4], [b]: [6], [d]: [5] });

  test("writes the last note of every cell, and solves the puzzle without a tip or a mistake", () => {
    const done = act({ ...newSession(ready), runningSince: 1000 }, [finish], offered, 5000);
    expect(isSolved(done.game)).toBe(true);
    expect(done).toMatchObject({ runningSince: null, event: { kind: "solved" }, game: { tips: 0, mistakes: 0, elapsed: 4000 } });
  });

  test("does nothing unless it is turned on", () => {
    expect(act(newSession(ready), [finish]).game).toBe(ready);
  });

  test("follows a cell with one note through to those it settles", () => {
    expect(canFinish(noted({ [a]: [4], [b]: [4, 6], [d]: [5] }))).toBe(true);
    // Notes that digits on the board rule out don't count, for players who clear them by hand.
    expect(canFinish(noted({ [a]: [4, 5], [b]: [4, 6], [d]: [5] }))).toBe(true);
  });

  test("waits until 80% of the player's cells are filled", () => {
    // The player has 51 cells to fill.
    const blanks = CELLS.filter((cell) => !fresh.game.givens[cell]);
    const [early, late] = [11, 10].map((left) => fillNotes(almostSolved(...blanks.slice(0, left)).game));
    expect(progress(early)).toBeLessThan(0.8);
    expect(canFinish(early)).toBe(false);
    expect(progress(late)).toBeGreaterThanOrEqual(0.8);
    expect(canFinish(late)).toBe(true);
  });

  test("waits while a cell has no notes", () => {
    for (const game of [open, noted({ [a]: [4], [b]: [6] })]) {
      expect(canFinish(game)).toBe(false);
      expect(act(newSession(game), [finish], offered).game).toBe(game);
    }
  });

  test("is not there with a wrong note or a wrong digit, nor once the puzzle is solved", () => {
    expect(canFinish(noted({ [a]: [6], [b]: [4], [d]: [5] }))).toBe(false);
    expect(canFinish(noted({ [a]: [6], [b]: [4, 6], [d]: [5] }))).toBe(false);
    expect(canFinish({ ...ready, values: ready.values.map((value, cell) => (cell === c ? 1 : value)) })).toBe(false);
    expect(canFinish(act(newSession(ready), [finish], offered).game)).toBe(false);
  });
});

describe("the clock", () => {
  test("counts only while running", () => {
    const at = (session: Session, type: "resume" | "pause", now: number) => reduceSession(session, { type }, DEFAULT_SETTINGS, now);
    let session = at(fresh, "resume", 1000);
    expect(at(session, "resume", 2000)).toBe(session);
    expect(elapsedAt(session, 3000)).toBe(2000);
    session = at(session, "pause", 3000);
    expect(at(session, "pause", 4000)).toBe(session);
    session = at(session, "resume", 10_000);
    expect(elapsedAt(session, 11_000)).toBe(3000);
    // The device's clock may be set back.
    expect(elapsedAt(session, 0)).toBe(2000);
  });

  test("keeps its time through undo", () => {
    const paused = act(act(fresh, [{ type: "resume" }, ...tap(a), press(4)]), [{ type: "pause" }], DEFAULT_SETTINGS, 7000);
    expect(act(paused, [undo]).game.elapsed).toBe(7000);
  });
});

describe("tips on screen", () => {
  test("open as a nudge, show themselves in full, and then do their work, and count once", () => {
    const nudge = act(fresh, [...tap(b), { type: "ask-tip" }]);
    expect(nudge.tip?.stage).toBe("nudge");
    expect(nudge.selection).toEqual([]);
    expect(act(nudge, [{ type: "ask-tip" }])).toBe(nudge);
    expect(nudge.game.tips).toBe(1);
    const full = act(nudge, [{ type: "advance-tip" }]);
    expect(full.tip?.stage).toBe("full");
    expect(full.game.tips).toBe(1);
    const done = act(full, [{ type: "advance-tip" }]);
    expect(done.tip).toBeNull();
    expect(done.game.tips).toBe(1);
    expect(done.game.values).not.toEqual(fresh.game.values);
    expect(done.game.values[done.selection[0]]).toBe(right(done.selection[0]));
  });

  test("go away when the player does something else", () => {
    const nudge = act(fresh, [{ type: "ask-tip" }]);
    expect(act(nudge, tap(a)).tip).toBeNull();
    expect(act(nudge, [{ type: "dismiss-tip" }]).tip).toBeNull();
    expect(act(nudge, [{ type: "pause" }, { type: "resume" }]).tip).toEqual(nudge.tip);
  });

  test("closing one gives back the selected cell or the digit in hand", () => {
    const look: SessionAction[] = [{ type: "ask-tip" }, { type: "dismiss-tip" }];
    expect(act(fresh, [...drag(a, b), ...look])).toMatchObject({ selection: [a, b], cursor: b, held: null });
    expect(act(fresh, [press(4), ...look])).toMatchObject({ selection: [], held: 4 });
    // While it is open, a key must not write into a cell that doesn't look selected.
    expect(act(fresh, [...tap(a), { type: "ask-tip" }, press(4)]).game.values).toEqual(fresh.game.values);
  });

  test("looking at the same one again is free, but not after a move", () => {
    const glance: SessionAction[] = [{ type: "ask-tip" }, { type: "dismiss-tip" }];
    const look: SessionAction[] = [{ type: "ask-tip" }, { type: "advance-tip" }, { type: "dismiss-tip" }];
    for (const [first, second] of [[glance, glance], [glance, look], [look, glance], [look, look]]) {
      expect(act(fresh, [...first, ...second]).game.tips).toBe(1);
      expect(act(fresh, [...first, ...tap(a), press(4), ...second]).game.tips).toBe(2);
    }
  });

  test("are drawn on the board", () => {
    const full = act(fresh, [{ type: "ask-tip" }, { type: "advance-tip" }]);
    const targets = lookOf(full, DEFAULT_SETTINGS).flatMap(({ background, tipDigit }, cell) =>
      background === "tip-target" ? [[cell, tipDigit]] : [],
    );
    expect(targets).toHaveLength(1);
    expect(targets[0][1]).toBe(right(targets[0][0]));
  });
});

describe("the color pen", () => {
  const cellsIn = (session: Session, color: Color) => CELLS.filter((cell) => session.game.colors[cell] === color);
  const inHand = act(fresh, [penOn]);

  test("colors any cell with a tap, and a second tap takes the color off", () => {
    const colored = act(inHand, [...tap(given), ...tap(a)]);
    expect(cellsIn(colored, orange)).toEqual([given, a]);
    expect(cellsIn(act(colored, tap(a)), orange)).toEqual([given]);
    expect(cellsIn(act(inHand, [{ type: "tap", cell: a }]), orange)).toEqual([a]);
    expect(colored.event?.kind).toBe("colored");
  });

  test("puts one color over another", () => {
    const session = act(inHand, [...tap(a), ...tap(b), pick(teal), ...tap(a)]);
    expect([cellsIn(session, orange), cellsIn(session, teal)]).toEqual([[b], [a]]);
  });

  test("colors every cell of a drag, printed ones too, in one undo step", () => {
    const session = act(inHand, drag(given, c));
    expect(cellsIn(session, orange)).toEqual([given, at(1, 2), a, b, at(1, 5), c]);
    expect(session.game.undoable).toHaveLength(1);
    expect(act(session, [undo]).game.colors).toEqual(fresh.game.colors);
  });

  test("takes its color off along a drag that starts on it, and leaves the others", () => {
    const row = act(inHand, [...drag(given, c), pick(teal), ...tap(a), pick(orange)]);
    const session = act(row, drag(given, c));
    expect([cellsIn(session, orange), cellsIn(session, teal)]).toEqual([[], [a]]);
  });

  test("keeps the digit in view that was in hand, or in the selected cell", () => {
    const lookOfOther5 = (session: Session) => lookOf(session, DEFAULT_SETTINGS)[at(8, 9)].background;
    for (const before of [act(fresh, tap(given)), act(fresh, [press(5)]), act(fresh, [notesOn, press(5)])]) {
      const session = act(before, [penOn, ...tap(a), ...drag(b, c), pick(teal), ...tap(at(8, 1))]);
      expect([cellsIn(session, orange), cellsIn(session, teal)]).toEqual([[a, b, at(1, 5), c], [at(8, 1)]]);
      expect(lookOfOther5(session)).toBe("same");
      expect(lookOfOther5(act(session, [{ type: "ask-tip" }, { type: "dismiss-tip" }]))).toBe("same");
      const { held, notesMode } = before;
      const away = act(session, [penOff]);
      expect(away).toMatchObject({ held, notesMode });
      for (const later of [away, act(away, [penOn])]) expect(lookOfOther5(later)).toBe(held ? "same" : "plain");
    }
  });

  test("lets go of selected cells once a finger colors, so that no later key ends up there", () => {
    for (const before of [tap(a), tap(given), drag(a, b, c)]) {
      const session = act(fresh, [...before, penOn, ...tap(at(5, 5)), pick(teal, true)]);
      expect([cellsIn(session, orange), cellsIn(session, teal)]).toEqual([[at(5, 5)], []]);
      expect(act(session, [penOff, press(8)])).toMatchObject({ held: 8, game: session.game });
      expect(act(session, [{ type: "move", direction: "right" }]).selection).toEqual([at(5, 6)]);
    }
  });

  test("colors several selected cells from the key, until a finger colors elsewhere", () => {
    const several = act(fresh, [...drag(a, b, c), penOn]);
    const colored = act(several, [pick(teal)]);
    expect(cellsIn(colored, teal)).toEqual([a, b, at(1, 5), c].filter((cell) => !fresh.game.givens[cell]));
    expect(cellsIn(act(colored, [pick(teal)]), teal)).toEqual([]);
    const moved = act(colored, [...tap(given), pick(orange)]);
    expect(moved.selection).toEqual([]);
    expect([cellsIn(moved, teal), cellsIn(moved, orange)]).toEqual([[...cellsIn(colored, teal), given].sort((x, y) => x - y), []]);
  });

  test("colors one selected cell from the key, but one with a digit only from a keyboard", () => {
    for (const [cell, typed] of [[a, false], [a, true], [given, true]] as const) {
      const colored = act(fresh, [...tap(cell), penOn, pick(teal, typed)]);
      expect([cellsIn(colored, teal), colored.selection]).toEqual([[cell], [cell]]);
      expect(cellsIn(act(colored, [pick(orange, typed)]), orange)).toEqual([cell]);
      expect(act(colored, [pick(teal, typed)]).game.colors).toEqual(fresh.game.colors);
    }
    for (const before of [act(fresh, tap(given)), fresh]) {
      expect(act(before, [penOn, pick(teal)])).toMatchObject({ game: fresh.game, selection: before.selection, color: teal });
    }
  });

  test("helps to look for the mistake on a full board, without the tip opening again", () => {
    const full = act(almostSolved(a, b), [...tap(a), press(4), ...tap(b), press(4)], lenient);
    expect(full.tip?.tip.kind).toBe("mistakes");
    const colored = act(full, [{ type: "dismiss-tip" }, penOn, ...drag(given, c)], lenient);
    expect(cellsIn(colored, orange)).toEqual([given, at(1, 2), a, b, at(1, 5), c]);
    expect(act(colored, [undo, { type: "redo" }, { type: "clear-colors" }], lenient).tip).toBeNull();
  });

  test("erases colors and nothing else", () => {
    const written = act(fresh, [...tap(a), press(4), penOn, pick(teal, true)]);
    const erased = act(written, [{ type: "erase" }]);
    expect([erased.game.values[a], erased.game.colors[a]]).toEqual([4, 0]);
    expect(act(erased, [{ type: "erase" }]).game).toBe(erased.game);
    expect(act(written, [penOff, { type: "erase" }]).game).toMatchObject({ values: fresh.game.values, colors: written.game.colors });
    expect(act(written, [{ type: "clear-colors" }]).game.colors).toEqual(fresh.game.colors);
  });

  test("goes away for digits or notes, and keeps its color for the next time", () => {
    const session = act(fresh, [notesOn, penOn, pick(teal)]);
    expect([session.colorMode, session.notesMode]).toEqual([true, true]);
    for (const [action, notesMode] of [[penOff, true], [notesOn, true], [{ type: "set-notes-mode", on: false }, false]] as const) {
      expect(act(session, [action])).toMatchObject({ colorMode: false, notesMode, color: teal });
    }
  });

  test("closes a tip like any touch, but goes on with what was in use", () => {
    const asked = act(fresh, [press(5), penOn, { type: "ask-tip" }]);
    for (const touch of [tap(a), [{ type: "tap", cell: a } as const]]) {
      const session = act(asked, touch);
      expect(session).toMatchObject({ tip: null, held: 5, colorMode: true });
      expect(cellsIn(session, orange)).toEqual([a]);
    }
  });

  test("is started over with the puzzle", () => {
    const session = act(inHand, [pick(teal), ...tap(a), { type: "restart" }]);
    expect({ ...session, runningSince: null }).toEqual(fresh);
  });
});

describe("the look of the board", () => {
  test("shows a color over the shading, and which cell is selected", () => {
    const session = act(fresh, [penOn, ...drag(a, c), penOff, ...tap(a)]);
    const looks = lookOf(session, DEFAULT_SETTINGS);
    expect(looks[a]).toMatchObject({ color: orange, background: "selected" });
    expect(looks[c]).toMatchObject({ color: orange, background: "peer" });
    expect(looks[given].color).toBe(0);
  });

  test("puts colors aside for what has to stand out, for tips, and once the puzzle is solved", () => {
    const colored = act(fresh, [penOn, ...drag(given, at(1, 9)), penOff]);
    const colorsIn = (session: Session) => CELLS.filter((cell) => lookOf(session, DEFAULT_SETTINGS)[cell].color);
    expect(colorsIn(colored)).toHaveLength(9);
    // The 5 stands in the way of a note, and is pointed out when held.
    expect(colorsIn(act(colored, [notesOn, ...tap(a), press(5)]))).not.toContain(given);
    expect(colorsIn(act(colored, [{ type: "show", digit: 5 }]))).not.toContain(given);
    expect(colorsIn(act(colored, [{ type: "ask-tip" }]))).toEqual([]);
    const solved = act(act(almostSolved(a), [penOn, ...drag(given, c), penOff]), [...tap(a), press(right(a))]);
    expect(isSolved(solved.game)).toBe(true);
    expect(colorsIn(solved)).toEqual([]);
  });

  test("shades what the selected cell sees, and the same digits", () => {
    const looks = lookOf(act(fresh, tap(given)), DEFAULT_SETTINGS);
    expect(looks[given].background).toBe("selected");
    expect(looks[at(8, 9)].background).toBe("same");
    expect(PEERS[given].every((cell) => ["peer", "same"].includes(looks[cell].background))).toBe(true);
    const plain = lookOf(act(fresh, tap(given)), { ...DEFAULT_SETTINGS, highlightPeers: false });
    expect(plain[at(1, 3)].background).toBe("plain");
  });

  test("points out the digit in hand among the notes", () => {
    const looks = lookOf(act(newSession(fillNotes(fresh.game)), [press(4)]), DEFAULT_SETTINGS);
    expect(looks[a].focusNotes).toBe(bit(4));
    expect(looks[given].focusNotes).toBe(0);
  });
});

describe("holding a digit", () => {
  const show = (digit: Digit): SessionAction => ({ type: "show", digit });
  const noted = newSession(fillNotes(fresh.game));
  const shownCells = (session: Session, settings = DEFAULT_SETTINGS) =>
    CELLS.filter((cell) => lookOf(session, settings)[cell].background === "shown");

  test("points out every one of it and every note of it, and nothing else", () => {
    const session = act(noted, [...tap(a), show(2)]);
    const looks = lookOf(session, DEFAULT_SETTINGS);
    expect(shownCells(session)).toEqual(CELLS.filter((cell) => noted.game.values[cell] === 2));
    expect(CELLS.filter((cell) => looks[cell].focusNotes === bit(2))).toEqual(cellsNoting(noted, 2));
    expect(looks[a].background).toBe("selected");
    expect(looks.some(({ background }) => background === "peer" || background === "same")).toBe(false);
  });

  test("changes nothing in the game, the selection, the digit in hand or the mode", () => {
    for (const before of [act(noted, tap(a)), act(noted, drag(a, b)), act(noted, [notesOn, press(4)]), noted]) {
      expect({ ...act(before, [show(2)]), shown: null }).toEqual(before);
    }
  });

  test("ends with the next action, which works as if nothing had been shown", () => {
    const before = act(noted, tap(a));
    const next: SessionAction[][] = [
      [press(4)], tap(b), [{ type: "move", direction: "down" }], [notesOn], [{ type: "undo" }], [{ type: "ask-tip" }],
    ];
    for (const actions of next) expect(act(before, [show(2), ...actions])).toEqual(act(before, actions));
  });

  describe("on the board", () => {
    const hold: SessionAction = { type: "hold" };
    const start = (cell: Cell): SessionAction => ({ type: "touch-start", cell });
    const moveTo = (cell: Cell): SessionAction => ({ type: "touch-move", cell });
    const lift: SessionAction = { type: "touch-end" };
    /** `a` holds the player's 4, which cleaned the 4 from the notes around it. */
    const written = act(noted, [...tap(a), press(4), { type: "deselect" }]);
    const states = {
      "nothing selected": written,
      "one cell": act(written, tap(b)),
      "several cells": act(written, drag(b, c)),
      "the held cell itself": act(written, tap(a)),
      "the same digit in hand": act(written, [press(4)]),
      "another digit in hand": act(written, [press(6)]),
      "the same digit in hand for notes": act(written, [notesOn, press(4)]),
      "another digit in hand for notes": act(written, [notesOn, press(6)]),
      "the color pen": act(written, [penOn]),
      "the color pen and one cell": act(written, [...tap(b), penOn]),
      "the color pen and several cells": act(written, [...drag(b, c), penOn]),
      "the color pen and a digit in hand": act(written, [press(6), penOn]),
      "the color pen over its color": act(written, [penOn, ...drag(given, a)]),
      "something to redo": act(written, [...tap(b), press(6), undo, { type: "deselect" }, press(4)]),
    };

    test.each(Object.entries(states))("changes nothing with %s", (_, before) => {
      for (const cell of [a, given]) {
        const session = act(before, [start(cell), hold, lift]);
        expect(session.shown).toBe(before.game.values[cell]);
        expect({ ...session, shown: null, event: null }).toEqual({ ...before, event: null });
      }
    });

    test("lets the next digit go into the cell selected before", () => {
      const session = act(states["one cell"], [start(a), hold, lift, press(6)]);
      expect([session.game.values[a], session.game.values[b], session.game.mistakes]).toEqual([4, 6, 0]);
    });

    test("becomes a drag like any other when the finger moves on", () => {
      for (const before of Object.values(states).filter(({ held, notesMode, colorMode }) => held === null || notesMode || colorMode)) {
        for (const cell of [a, given]) {
          const session = act(before, [start(cell), hold, moveTo(b), moveTo(c), lift]);
          expect({ ...session, event: null }).toEqual({ ...act(before, drag(cell, b, c)), event: null });
        }
      }
    });

    test("ends like closing the tip when one is open", () => {
      for (const before of Object.values(states)) {
        const asked = act(before, [{ type: "ask-tip" }]);
        const closed = act(asked, [{ type: "dismiss-tip" }]);
        const session = act(asked, [start(a), hold]);
        expect({ ...act(session, [lift]), shown: null, event: null }).toEqual({ ...closed, event: null });
        // The tip had put the digit in hand aside, so this finger is selecting, or coloring.
        const [moved, dragged] = [act(session, [moveTo(b), moveTo(c), lift]), act(asked, drag(a, b, c))];
        expect([moved.selection, moved.game.colors]).toEqual([dragged.selection, dragged.game.colors]);
      }
    });

    test("needs a finger that rests where it began, on a digit", () => {
      const touches: SessionAction[][] = [
        [start(b)], [start(a), moveTo(b)], [start(a), moveTo(b), moveTo(a)], [start(a), lift], [start(a), press(6)],
        [start(a), undo], [start(a), { type: "ask-tip" }],
      ];
      for (const before of [written, act(written, tap(b)), act(written, [press(6)])]) {
        for (const actions of touches) {
          const session = act(before, actions);
          expect(act(session, [hold])).toBe(session);
        }
      }
    });

    test("keeps the time when the clock was stopped meanwhile", () => {
      const playing = act(states["the same digit in hand"], [{ type: "resume" }]);
      const session = act(act(playing, [start(a)]), [{ type: "pause" }, hold], DEFAULT_SETTINGS, 5000);
      expect([session.game.values[a], session.game.elapsed]).toEqual([4, 5000]);
    });
  });

  test("leaves an open tip alone", () => {
    const tip = act(noted, [{ type: "ask-tip" }]);
    expect(act(tip, [show(2)])).toBe(tip);
    // The last digit goes in when the finger lands, so the tip opens while the finger is still resting there.
    const wrong = act(almostSolved(a, b), [...tap(b), press(4), { type: "deselect" }, press(4)], lenient);
    const full = act(wrong, [{ type: "touch-start", cell: a }], lenient);
    expect(full.tip?.tip.kind).toBe("mistakes");
    expect(act(full, [{ type: "hold" }], lenient)).toBe(full);
  });

  test("leaves wrong digits red, and shows which one is selected", () => {
    const session = act(fresh, [...tap(b), press(2), ...tap(a), press(2), show(2)]);
    const looks = lookOf(session, DEFAULT_SETTINGS);
    expect(looks[a]).toMatchObject({ isWrong: true, background: "selected" });
    expect(looks[b]).toMatchObject({ isWrong: true, background: "same" });
    expect(shownCells(session, { ...DEFAULT_SETTINGS, mistakes: "never" })).toEqual(expect.arrayContaining([a, b]));
  });
});

/** Mashes every control there is, the same way each time. */
function* randomActions(seed: number, count: number): Generator<SessionAction> {
  let state = seed;
  const random = (below: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
  for (let i = 0; i < count; i++) {
    const cell = random(81);
    const direction = (["up", "down", "left", "right"] as const)[random(4)];
    const others = [
      "touch-end", "erase", "undo", "redo", "undo", "deselect", "ask-tip", "advance-tip", "dismiss-tip", "fill-notes",
      "clear-notes", "clear-colors", "resume", "pause",
    ] as const;
    const kind = random(20);
    if (kind < 3) yield { type: "touch-start", cell };
    else if (kind < 6) yield { type: "touch-move", cell };
    else if (kind < 7) yield { type: "tap", cell };
    else if (kind < 11) yield { type: "press", digit: random(4) ? random(9) + 1 : right(cell), flip: !random(3) };
    else if (kind < 12) yield { type: "move", direction, extend: !random(2) };
    else if (kind < 13) yield { type: "set-notes-mode", on: !random(2) };
    else if (kind < 14) yield { type: "show", digit: random(9) + 1 };
    else if (kind < 15) yield { type: "hold" };
    else if (kind < 16) yield { type: "set-color-mode", on: random(3) > 0 };
    else if (kind < 17) yield pick(random(COLORS.length) + 1, !random(2));
    else yield { type: others[random(others.length)] };
  }
}

describe("whatever is pressed", () => {
  const onBoard = ({ values, notes, colors }: Session["game"]) => [values, notes, colors];

  test.each(["instant", "conflicts", "never"] as const)("the game stays sound (%s)", (mistakes) => {
    for (let seed = 1; seed <= 12; seed++) {
      let session = fresh;
      let id = 0;
      let now = 0;
      for (const action of randomActions(seed, 400)) {
        now += 10;
        const before = session;
        session = reduceSession(session, action, { ...DEFAULT_SETTINGS, mistakes }, now);
        const { game } = session;
        expect(fresh.game.givens.every((digit, cell) => !digit || game.values[cell] === digit)).toBe(true);
        expect(session.held === null || !session.selection.length).toBe(true);
        expect(session.event?.id ?? 0).toBeGreaterThanOrEqual(id);
        id = session.event?.id ?? 0;
        if (session.event !== before.event) expect(session.event?.completed.every((cell) => game.values[cell]) ?? true).toBe(true);
        if (game.undoable.length > before.game.undoable.length && action.type !== "redo") {
          const back = reduceSession(session, undo, DEFAULT_SETTINGS, now).game;
          if (!isSolved(game)) expect(onBoard(back)).toEqual(onBoard(before.game));
        }
        // A step that both writes and colors could not be read back.
        expect(game.undoable.at(-1)?.every((change, _, [first]) => change.length === first.length) ?? true).toBe(true);
      }
      let { game } = session;
      const end = game;
      while (game.undoable.length) game = reduceSession({ ...session, game }, undo, DEFAULT_SETTINGS, now).game;
      expect(onBoard(game)).toEqual(onBoard(fresh.game));
      while (game.redoable.length > end.redoable.length) {
        game = reduceSession({ ...session, game }, { type: "redo" }, DEFAULT_SETTINGS, now).game;
      }
      expect(onBoard(game)).toEqual(onBoard(end));
    }
  });
});
