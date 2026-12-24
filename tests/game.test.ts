import { describe, expect, test } from "vitest";
import { ALL_DIGITS, bit, CELLS, cellAt, has, maskOf } from "../src/engine/grid";
import {
  clearColors, clearNotes, COLORS, conflictingCells, crossedOut, erase, fillNotes, fromSaved, isPuzzle, isSolved, newGame, notesIn,
  place, progress, redo, replaceNotes, setColor, setNote, toSaved, undo, wrongCells,
} from "../src/game/game";
import type { Game } from "../src/game/game";
import { PEERS, samplePuzzle, SOLUTION } from "./helpers";

// The sample puzzle:      Its solution:
// 53. .7. ...             534 678 912
// 6.. 195 ...             672 195 348
// .98 ... .6.             198 342 567
// 8.. .6. ..3             859 761 423
// 4.. 8.3 ..1             426 853 791
// 7.. .2. ..6             713 924 856
// .6. ... 28.             961 537 284
// ... 419 ..5             287 419 635
// ... .8. .79             345 286 179
const start = newGame(samplePuzzle);
const at = (row: number, column: number) => cellAt(row - 1, column - 1);
const board = ({ values, notes }: Game) => ({ values, notes });

describe("digits", () => {
  test("givens cannot be written over or erased", () => {
    expect(place(start, at(1, 1), 4, true)).toBe(start);
    expect(erase(start, [at(1, 1), at(1, 2)])).toBe(start);
  });

  test("each wrong entry counts as one mistake, and undo and redo leave the count alone", () => {
    let game = place(start, at(1, 3), 1, true);
    expect(game.mistakes).toBe(1);
    expect(place(game, at(1, 3), 1, true)).toBe(game);
    game = redo(undo(game));
    expect(game.mistakes).toBe(1);
    expect(wrongCells(game)).toEqual([at(1, 3)]);
    game = place(game, at(1, 3), 4, true);
    expect(game.mistakes).toBe(1);
    game = place(game, at(1, 3), 2, true);
    expect(game.mistakes).toBe(2);
  });

  test("conflicts name the player's digits only", () => {
    const game = place(start, at(1, 3), 5, true);
    expect(conflictingCells(game)).toEqual([at(1, 3)]);
  });

  test("counts what is left and how far along the game is", () => {
    expect(progress(start)).toBe(0);
    const solved = CELLS.reduce((game, cell) => place(game, cell, Number(SOLUTION[cell]), true), start);
    expect(isSolved(solved)).toBe(true);
    expect(progress(solved)).toBe(1);
  });
});

describe("notes", () => {
  const [a, b] = [at(1, 3), at(1, 4)];
  /** Row 1, column 3 can be 1, 2 or 4. A wrong 4, a right 2 and a right 1 around it leave nothing. */
  const around = [[at(1, 7), 4], [at(2, 3), 2], [at(3, 1), 1]] as const;
  const surrounded = around.reduce((game, [cell, digit]) => place(game, cell, digit, true), start);

  test("are only added where the digit could go", () => {
    const rowOne = CELLS.slice(0, 9);
    const game = setNote(start, 2, true, rowOne);
    // Column 7 already has a 2; the others are free or filled.
    expect(rowOne.filter((cell) => has(game.notes[cell], 2))).toEqual([3, 4, 6, 8, 9].map((column) => at(1, column)));
    expect(setNote(start, 5, true, [a])).toBe(start);
  });

  test("are cleaned from every cell that sees a new digit, and undo brings each one back", () => {
    const noted = fillNotes(start);
    const game = place(noted, a, 4, true);
    for (const peer of PEERS[a]) expect(has(game.notes[peer], 4)).toBe(false);
    expect(board(undo(game))).toEqual(board(noted));
    expect(board(redo(undo(game)))).toEqual(board(game));
  });

  test("stay as they are when cleaning is off", () => {
    const noted = fillNotes(start);
    expect(place(noted, a, 4, false).notes).toEqual(noted.notes);
  });

  test("under a digit come back when it is erased, without the digits ruled out since", () => {
    let game = replaceNotes(start, new Map([[a, maskOf([1, 2, 4])]]));
    game = place(game, a, 1, true);
    expect(notesIn(game, a)).toBe(0);
    game = place(game, b, 2, true);
    game = erase(game, [a]);
    expect(notesIn(game, a)).toBe(maskOf([1, 4]));
    expect(notesIn(erase(game, [a]), a)).toBe(0);
  });

  test("cleaned away by a digit come back when that digit is erased", () => {
    const noted = fillNotes(start);
    const game = place(place(noted, a, 1, true), at(9, 1), 3, true);
    const expected = place(noted, at(9, 1), 3, true);
    expect(board(erase(game, [a]))).toEqual(board(expected));
  });

  test("cleaned away by a digit come back when another digit replaces it", () => {
    const noted = fillNotes(start);
    const game = place(place(noted, a, 1, true), a, 4, true);
    expect(board(game)).toEqual(board(place(noted, a, 4, true)));
  });

  test("cleaned away by a digit stay away while another digit rules them out", () => {
    const noted = fillNotes(start);
    // Both 1s see row 1, column 8.
    const both = place(place(noted, a, 1, true), at(4, 8), 1, true);
    const game = erase(both, [a]);
    expect(has(notesIn(both, at(1, 8)), 1)).toBe(false);
    expect(has(notesIn(game, at(1, 8)), 1)).toBe(false);
    expect(has(notesIn(game, at(3, 1)), 1)).toBe(true);
    // The other one takes the rest back with it, though it found those notes already gone.
    expect(board(erase(game, [at(4, 8)]))).toEqual(board(noted));
  });

  test("come back with the digit that ruled them out, not with any other", () => {
    const wrong = place(fillNotes(start), a, 1, true);
    const game = place(wrong, at(1, 9), 2, true);
    // Even when the player can see by now that the 1 is wrong.
    expect(board(erase(game, [at(1, 9)], [a]))).toEqual(board(wrong));
  });

  test("cleared by hand stay cleared when a digit is erased", () => {
    const game = clearNotes(place(fillNotes(start), a, 1, true));
    expect(erase(game, [a]).notes.every((notes, cell) => cell === a || !notes)).toBe(true);
    // Also where nothing fitted, so that there was no note to clear.
    const wrong = clearNotes(fillNotes(surrounded));
    expect(erase(wrong, [at(1, 7)]).notes).toEqual(clearNotes(fillNotes(start)).notes);
  });

  test("don't come back to a cell that was emptied by hand, even if it has held a digit since", () => {
    // Without the 2 beside it, the cell could be 2 or 6.
    const emptied = erase(fillNotes(place(start, a, 2, true)), [b]);
    expect(notesIn(erase(emptied, [a]), b)).toBe(0);
    expect(notesIn(erase(erase(place(emptied, b, 6, true), [b]), [a]), b)).toBe(0);
    // Not beside what the player has noted there since either.
    expect(notesIn(erase(setNote(emptied, 6, true, [b]), [a]), b)).toBe(bit(6));
  });

  test("that were never there don't come back", () => {
    const begun = setNote(start, 6, true, [b]);
    expect(board(erase(place(begun, a, 2, true), [a]))).toEqual(board(begun));
    // Row 1, column 3 could be 4 as well, but the player hasn't noted that.
    const two = setNote(setNote(start, 1, true, [a]), 2, true, [a]);
    expect(board(erase(place(two, at(1, 7), 4, true), [at(1, 7)]))).toEqual(board(two));
  });

  test("crossed off by hand stay off when a digit is erased", () => {
    const lean = setNote(fillNotes(start), 2, false, [a]);
    expect(board(erase(place(lean, at(1, 7), 4, true), [at(1, 7)]))).toEqual(board(lean));
    // Also when the notes were filled in again beside that very digit.
    const leaner = setNote(lean, 1, false, [a]);
    expect(board(erase(fillNotes(place(leaner, b, 2, false)), [b]))).toEqual(board(leaner));
    // Also when the digit had cleaned them away and given them back before.
    const cleaned = place(fillNotes(start), at(1, 7), 4, true);
    const without = setNote(erase(cleaned, [at(1, 7)]), 4, false, [a]);
    expect(board(erase(place(without, at(1, 7), 4, true), [at(1, 7)]))).toEqual(board(without));
    // But what the digit had cleaned away beside them comes back.
    expect(notesIn(erase(setNote(cleaned, 2, false, [a]), [at(1, 7)]), a)).toBe(maskOf([1, 4]));
  });

  test("written down by a tip come back like those that were filled in", () => {
    const noted = setNote(setNote(place(start, at(1, 7), 4, true), 1, true, [at(1, 8)]), 2, true, [at(1, 8)]);
    const told = replaceNotes(noted, new Map([[a, maskOf([1, 2])], [at(1, 8), bit(1)]]));
    const game = erase(told, [at(1, 7)]);
    expect(notesIn(game, a)).toBe(maskOf([1, 2, 4]));
    // But nothing is added to what the player had written down in the other cell.
    expect(notesIn(game, at(1, 8))).toBe(bit(1));
  });

  test("erasing several cells takes digits first and notes second", () => {
    let game = setNote(place(start, a, 4, true), 2, true, [b]);
    game = erase(game, [a, b]);
    expect(game.values[a]).toBe(0);
    expect(notesIn(game, b)).toBe(bit(2));
    expect(notesIn(erase(game, [a, b]), b)).toBe(0);
  });

  test("cleaned away one after another come back too, though the cell had run out of them", () => {
    let game = fillNotes(start);
    for (const [cell, digit] of around) game = place(game, cell, digit, true);
    expect(notesIn(game, a)).toBe(0);
    expect(notesIn(erase(game, [at(1, 7)]), a)).toBe(bit(4));
  });

  test("filling writes what the rules allow into every cell that is not printed", () => {
    const game = fillNotes(start);
    expect(notesIn(game, a)).toBe(maskOf([1, 2, 4]));
    expect(game.notes[at(1, 1)]).toBe(0);
    expect(fillNotes(game)).toBe(game);
  });

  test("filling leaves out what was crossed off, until the cell's notes are cleared", () => {
    const noted = fillNotes(start);
    const lean = setNote(noted, 2, false, [a]);
    expect(crossedOut(lean)[a]).toBe(bit(2));
    expect(fillNotes(lean)).toBe(lean);
    expect(board(fillNotes(clearNotes(lean)))).toEqual(board(noted));
    expect(board(fillNotes(erase(lean, [a])))).toEqual(board(noted));
    expect(crossedOut(undo(lean))[a]).toBe(0);
  });

  test("filling completes notes that were only begun", () => {
    const begun = setNote(start, 2, true, [a, b]);
    expect(crossedOut(begun).every((mask) => mask === 0)).toBe(true);
    expect(board(fillNotes(begun))).toEqual(board(fillNotes(start)));
  });

  test("left out by filling because of a digit come back with it too", () => {
    const wrong = fillNotes(place(start, a, 1, true));
    expect(has(notesIn(wrong, at(1, 8)), 1)).toBe(false);
    expect(board(erase(wrong, [a]))).toEqual(board(fillNotes(start)));
    // Also when they were cleaned away once before.
    const again = fillNotes(clearNotes(place(fillNotes(start), a, 1, true)));
    expect(board(erase(again, [a]))).toEqual(board(fillNotes(start)));
    // Also in a cell that had a note of its own.
    const begun = setNote(start, 2, true, [at(1, 8)]);
    expect(board(erase(fillNotes(place(begun, a, 1, true)), [a]))).toEqual(board(fillNotes(start)));
    // And in one where nothing else fitted.
    expect(notesIn(fillNotes(surrounded), a)).toBe(0);
    expect(notesIn(erase(fillNotes(surrounded), [at(1, 7)]), a)).toBe(bit(4));
  });

  test("left out by filling in an older version, which listed only the changed cells, come back too", () => {
    const filled = fillNotes(place(start, a, 1, true));
    const undoable = filled.undoable.map((move) =>
      move.filter(([, oldValue, oldNotes, newValue, newNotes]) => oldValue !== newValue || oldNotes !== newNotes)) as Game["undoable"];
    // Row 3, column 1 can be 1 or 2, so filling wrote a single note there.
    expect(notesIn(filled, at(3, 1))).toBe(bit(2));
    expect(board(erase({ ...filled, undoable }, [a]))).toEqual(board(fillNotes(start)));
  });

  test("filling empties a cell where nothing fits, but only while that is so", () => {
    let game = replaceNotes(start, new Map([[a, maskOf([1, 2, 4])]]));
    for (const [cell, digit] of around) game = place(game, cell, digit, false);
    game = fillNotes(game);
    expect(notesIn(game, a)).toBe(0);
    expect(notesIn(erase(game, [at(1, 7)]), a)).toBe(bit(4));
  });

  test("filling also writes under the player's digits, for when they are erased", () => {
    const wrong = place(start, a, 1, true);
    expect(notesIn(erase(fillNotes(wrong, [a]), [a]), a)).toBe(maskOf([1, 2, 4]));
  });
});

describe("colors", () => {
  const [orange, teal] = COLORS;
  const [printed, a, b, c] = [at(1, 1), at(1, 3), at(1, 4), at(1, 6)];
  const colored = setColor(start, orange, true, [printed, a]);

  test("go on any cell and change nothing else", () => {
    expect(CELLS.filter((cell) => colored.colors[cell] === orange)).toEqual([printed, a]);
    expect(board(colored)).toEqual(board(start));
    expect(setColor(colored, orange, true, [a])).toBe(colored);
  });

  test("replace each other, and come off only where they are", () => {
    const both = setColor(colored, teal, true, [a]);
    expect([both.colors[printed], both.colors[a]]).toEqual([orange, teal]);
    const less = setColor(both, orange, false, CELLS);
    expect([less.colors[printed], less.colors[a]]).toEqual([0, teal]);
    expect(setColor(less, orange, false, CELLS)).toBe(less);
  });

  test("are cleared together, in one undo step", () => {
    const cleared = clearColors(setColor(colored, teal, true, [b]));
    expect(cleared.colors).toEqual(start.colors);
    expect(clearColors(cleared)).toBe(cleared);
    expect(CELLS.filter((cell) => undo(cleared).colors[cell])).toEqual([printed, a, b]);
    expect(CELLS.filter((cell) => clearColors(colored, [a]).colors[cell])).toEqual([printed]);
  });

  test("are undone and redone one drag at a time", () => {
    // The drag passes the same cell twice.
    const painted = setColor(setColor(colored, teal, true, [a, b]), teal, true, [b, c], true);
    expect(painted.undoable).toHaveLength(2);
    expect(undo(painted).colors).toEqual(colored.colors);
    expect(undo(undo(painted)).colors).toEqual(start.colors);
    expect(redo(redo(undo(undo(painted)))).colors).toEqual(painted.colors);
  });

  test("never change what the other moves do", () => {
    const moves: ((game: Game) => Game)[] = [
      fillNotes,
      (game) => setNote(game, 2, false, [a]),
      (game) => place(game, b, 6, true),
      (game) => place(game, a, 1, true),
      fillNotes,
      (game) => erase(game, [a]),
      (game) => erase(game, [b]),
      (game) => erase(game, [c]),
      (game) => setNote(game, 6, true, [c]),
      fillNotes,
      (game) => place(game, at(2, 2), 7, true),
      clearNotes,
      (game) => erase(game, [at(2, 2)]),
      fillNotes,
    ];
    // Coloring the whole board lists every cell, as filling the notes does.
    const paintings: ((game: Game) => Game)[] = [
      (game) => setColor(game, (game.colors[0] % COLORS.length) + 1, true, CELLS),
      (game) => setColor(game, game.colors[a] === orange ? teal : orange, true, [a, b, c]),
      (game) => clearColors(setColor(game, teal, true, CELLS)),
    ];
    for (const paint of paintings) {
      let [plain, painted] = [start, paint(start)];
      for (const move of moves) {
        [plain, painted] = [move(plain), paint(move(painted))];
        expect(board(painted)).toEqual(board(plain));
        expect(crossedOut(painted)).toEqual(crossedOut(plain));
      }
      while (painted.undoable.length) painted = undo(painted);
      expect([painted.values, painted.notes, painted.colors]).toEqual([start.values, start.notes, start.colors]);
    }
  });
});

describe("history", () => {
  test("a joined change belongs to the step before it", () => {
    const [a, b, c] = [at(1, 3), at(1, 4), at(1, 6)];
    const first = setNote(start, 2, true, [a]);
    const painted = setNote(setNote(first, 2, true, [b]), 2, true, [c], true);
    expect(painted.undoable).toHaveLength(2);
    expect(board(undo(painted))).toEqual(board(first));
    expect(board(redo(undo(painted)))).toEqual(board(painted));
  });

  test("a new move forgets what was undone", () => {
    const game = place(undo(place(start, at(1, 3), 1, true)), at(1, 3), 4, true);
    expect(game.redoable).toEqual([]);
    expect(redo(game)).toBe(game);
  });

  test("does not grow without end", () => {
    let game = start;
    for (let i = 0; i < 700; i++) game = setNote(game, 2, i % 2 === 0, [at(1, 3)]);
    expect(game.undoable).toHaveLength(500);
    while (game.undoable.length) game = undo(game);
    expect(game.redoable).toHaveLength(500);
  });
});

describe("saving", () => {
  const played = undo(setColor(place(setColor(fillNotes(start), 2, true, [0, 2, 4]), at(1, 3), 1, true), 3, true, [2]));

  test("a game survives being written out and read back", () => {
    expect(fromSaved(JSON.parse(JSON.stringify(toSaved(played))))).toEqual(played);
  });

  test("a game from before there were colors has none", () => {
    const { colors, ...saved } = JSON.parse(JSON.stringify(toSaved(place(start, at(1, 3), 4, true))));
    expect(colors).toHaveLength(81);
    expect(fromSaved(saved)).toEqual(place(start, at(1, 3), 4, true));
  });

  test.each<[string, (saved: any) => void]>([
    ["no values", (saved) => delete saved.values],
    ["too few values", (saved) => saved.values.pop()],
    ["a digit that does not exist", (saved) => (saved.values[2] = 10)],
    ["a changed given", (saved) => (saved.values[0] = 1)],
    ["notes that are not numbers", (saved) => (saved.notes[2] = "4")],
    ["notes with too many digits", (saved) => (saved.notes[2] = ALL_DIGITS + 1)],
    ["too few colors", (saved) => saved.colors.pop()],
    ["a color that does not exist", (saved) => (saved.colors[2] = COLORS.length + 1)],
    ["history that is not a list", (saved) => (saved.undoable = {})],
    ["a broken move", (saved) => saved.undoable.push([[1, 2]])],
    ["a move outside the board", (saved) => saved.undoable.push([[81, 0, 0, 1, 0]])],
    ["a move to a color that does not exist", (saved) => saved.undoable.push([[2, 0, COLORS.length + 1]])],
    ["a move that both writes and colors", (saved) => saved.undoable.push([[2, 0, 0, 1, 0], [2, 0, 1]])],
    ["a negative time", (saved) => (saved.elapsed = -1)],
    ["no time", (saved) => (saved.elapsed = null)],
    ["no puzzle", (saved) => delete saved.puzzle],
    ["a puzzle without a solution", (saved) => (saved.puzzle.solution = "")],
  ])("a damaged game is refused: %s", (_, damage) => {
    const saved = JSON.parse(JSON.stringify(toSaved(played)));
    damage(saved);
    expect(fromSaved(saved)).toBeNull();
  });

  test("only real puzzles are puzzles", () => {
    expect(isPuzzle(samplePuzzle)).toBe(true);
    expect(isPuzzle({ ...samplePuzzle, difficulty: "impossible" })).toBe(false);
    expect(isPuzzle({ ...samplePuzzle, solution: SOLUTION.replaceAll("1", "2") })).toBe(false);
    expect(isPuzzle({ ...samplePuzzle, givens: "1" + samplePuzzle.givens.slice(1) })).toBe(false);
    for (const value of [null, undefined, 3, "text", [], {}]) expect(isPuzzle(value)).toBe(false);
  });
});
