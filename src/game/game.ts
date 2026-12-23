import type { Difficulty } from "../engine/difficulty";
import type { Puzzle } from "../engine/generate";
import { ALL_DIGITS, bit, CELLS, conflictsIn, digitsSeenBy, has, parseGrid, PEERS } from "../engine/grid";
import type { Cell, Digit, Mask, Values } from "../engine/grid";

/** What one move did to one cell, so it can be undone and redone. */
interface CellChange {
  cell: Cell;
  before: readonly [value: number, notes: Mask];
  after: readonly [value: number, notes: Mask];
}
type Move = readonly CellChange[];

/** A puzzle being played. Immutable: every change returns a new game, or the same one when nothing changed. */
export interface Game {
  readonly puzzle: Puzzle;
  readonly givens: Values;
  readonly solution: Values;
  readonly values: Values;
  /** 81 digit sets. Notes under a digit are kept, so erasing the digit brings them back. */
  readonly notes: readonly Mask[];
  readonly undoable: readonly Move[];
  readonly redoable: readonly Move[];
  /** Milliseconds played, not counting the stretch running now. */
  readonly elapsed: number;
  /** Wrong digits entered so far. Undo does not take these back. */
  readonly mistakes: number;
  /** Tips shown in full. */
  readonly tips: number;
}

export function newGame(puzzle: Puzzle): Game {
  const givens = parseGrid(puzzle.givens);
  return {
    puzzle,
    givens,
    solution: parseGrid(puzzle.solution),
    values: givens,
    notes: CELLS.map(() => 0),
    undoable: [],
    redoable: [],
    elapsed: 0,
    mistakes: 0,
    tips: 0,
  };
}

// Reading

export const difficultyOf = (game: Game): Difficulty => game.puzzle.difficulty;
export const isGiven = (game: Game, cell: Cell) => game.givens[cell] !== 0;
/** Notes showing in a cell: none while it holds a digit. */
export const notesIn = (game: Game, cell: Cell): Mask => (game.values[cell] ? 0 : game.notes[cell]);
export const isSolved = (game: Game) => game.values.every((value, cell) => value === game.solution[cell]);
export const isFull = (game: Game) => !game.values.includes(0);
export const wrongCells = (game: Game) =>
  CELLS.filter((cell) => game.values[cell] && game.values[cell] !== game.solution[cell]);
export const conflictingCells = (game: Game) => conflictsIn(game.values).filter((cell) => !isGiven(game, cell));
/** How many of a digit are still to be placed. */
export const remaining = (game: Game, digit: Digit) =>
  Math.max(0, 9 - game.values.filter((value) => value === digit).length);
/** Share of the player's cells that are filled, 0...1. */
export function progress(game: Game) {
  const toFill = game.givens.filter((value) => !value).length;
  const open = game.values.filter((value) => !value).length;
  return toFill ? (toFill - open) / toFill : 1;
}
/** The empty cells among `cells` where a note for the digit makes sense: no digit in sight rules it out. */
export const notableCells = (game: Game, digit: Digit, cells: readonly Cell[]) =>
  cells.filter((cell) => !game.values[cell] && !has(digitsSeenBy(cell, game.values), digit));

// Changing

/** Writes a digit. `cleanNotes` also removes it from the notes of every cell that sees this one. */
export function place(game: Game, cell: Cell, digit: Digit, cleanNotes: boolean): Game {
  if (isGiven(game, cell) || game.values[cell] === digit) return game;
  const next = change(game, (values, notes) => {
    values[cell] = digit;
    if (cleanNotes) for (const peer of PEERS[cell]) notes[peer] &= ~bit(digit);
  });
  return digit === game.solution[cell] ? next : { ...next, mistakes: next.mistakes + 1 };
}

/**
 * Adds or removes one note in several cells. Notes are only ever added where the digit could go.
 * `joinLast` folds the change into the latest undo step, for painting with one drag.
 */
export function setNote(game: Game, digit: Digit, on: boolean, cells: readonly Cell[], joinLast = false): Game {
  const targets = on ? notableCells(game, digit, cells) : cells.filter((cell) => !game.values[cell]);
  return change(
    game,
    (_, notes) => {
      for (const cell of targets) notes[cell] = on ? notes[cell] | bit(digit) : notes[cell] & ~bit(digit);
    },
    joinLast,
  );
}

/** Replaces the notes of some empty cells. */
export function replaceNotes(game: Game, replacements: ReadonlyMap<Cell, Mask>): Game {
  return change(game, (values, notes) => {
    for (const [cell, mask] of replacements) if (!values[cell]) notes[cell] = mask;
  });
}

/** Clears the player's digits; when none of the cells holds one, clears their notes instead. */
export function erase(game: Game, cells: readonly Cell[]): Game {
  const editable = cells.filter((cell) => !isGiven(game, cell));
  const filled = editable.filter((cell) => game.values[cell]);
  return change(game, (values, notes) => {
    for (const cell of filled) values[cell] = 0;
    // Digits placed since may have ruled out some of the notes underneath.
    for (const cell of filled) notes[cell] &= ~digitsSeenBy(cell, values);
    if (!filled.length) for (const cell of editable) notes[cell] = 0;
  });
}

/** Writes every possible digit into the notes of every empty cell. */
export const fillNotes = (game: Game) =>
  change(game, (values, notes) => {
    for (const cell of CELLS) if (!values[cell]) notes[cell] = ALL_DIGITS & ~digitsSeenBy(cell, values);
  });

export const clearNotes = (game: Game) => change(game, (_, notes) => void notes.fill(0));

export function undo(game: Game): Game {
  const move = game.undoable.at(-1);
  if (!move) return game;
  return {
    ...replay(game, [...move].reverse(), "before"),
    undoable: game.undoable.slice(0, -1),
    redoable: [...game.redoable, move],
  };
}

export function redo(game: Game): Game {
  const move = game.redoable.at(-1);
  if (!move) return game;
  return {
    ...replay(game, move, "after"),
    undoable: [...game.undoable, move],
    redoable: game.redoable.slice(0, -1),
  };
}

function replay(game: Game, move: Move, side: "before" | "after"): Game {
  const values = [...game.values];
  const notes = [...game.notes];
  for (const entry of move) [values[entry.cell], notes[entry.cell]] = entry[side];
  return { ...game, values, notes };
}

function change(game: Game, edit: (values: number[], notes: number[]) => void, joinLast = false): Game {
  const values = [...game.values];
  const notes = [...game.notes];
  edit(values, notes);
  const move: CellChange[] = CELLS.filter(
    (cell) => values[cell] !== game.values[cell] || notes[cell] !== game.notes[cell],
  ).map((cell) => ({
    cell,
    before: [game.values[cell], game.notes[cell]],
    after: [values[cell], notes[cell]],
  }));
  if (!move.length) return game;
  const last = joinLast ? game.undoable.at(-1) : undefined;
  return {
    ...game,
    values,
    notes,
    undoable: last ? [...game.undoable.slice(0, -1), [...last, ...move]] : [...game.undoable, move],
    redoable: [],
  };
}
