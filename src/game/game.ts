import { Board } from "../engine/board";
import { DIFFICULTIES } from "../engine/difficulty";
import type { Puzzle } from "../engine/generate";
import { ALL_DIGITS, bit, CELLS, has, parseGrid, sizeOf } from "../engine/grid";
import type { Cell, Digit, Mask, Values } from "../engine/grid";
import { clueConflicts } from "../engine/modes/clues";
import type { Clue } from "../engine/modes/clues";
import { isMode } from "../engine/modes/modes";
import { rulesFor } from "../engine/modes/rulesFor";
import type { Twist } from "../engine/modes/rulesFor";
import { cluesAt, conflictsIn, digitsSeenBy, sweep, sweepClues } from "../engine/rules";
import type { Rules } from "../engine/rules";

/** What one move did to one cell, so it can be undone and redone. Saved after every move, so it is kept short. */
type CellChange = readonly [cell: Cell, oldValue: number, oldNotes: Mask, newValue: number, newNotes: Mask];
/** The same for a move of the color pen, which leaves digits and notes alone. */
type ColorChange = readonly [cell: Cell, oldColor: number, newColor: number];
type Move = readonly CellChange[] | readonly ColorChange[];
/** Far more than a puzzle takes, but it stops the saved game from growing without end. */
const MOST_MOVES = 500;

/** 1...4 */
export type Color = number;
export const COLORS: readonly Color[] = [1, 2, 3, 4];

/** A puzzle being played. Immutable: every change returns a new game, or the same one when nothing changed. */
export interface Game {
  readonly puzzle: Puzzle;
  readonly givens: Values;
  readonly solution: Values;
  readonly values: Values;
  /** 81 digit sets. Notes under a digit are kept, so erasing the digit brings them back. */
  readonly notes: readonly Mask[];
  /** What the player has colored, 0 for no color. Only a reminder: nothing in the game depends on it. */
  readonly colors: readonly number[];
  readonly undoable: readonly Move[];
  readonly redoable: readonly Move[];
  /** Milliseconds played, not counting the stretch running now. */
  readonly elapsed: number;
  /** Wrong digits entered so far. Undo does not take these back. */
  readonly mistakes: number;
  /** Tips the player has asked for. */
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
    colors: CELLS.map(() => 0),
    undoable: [],
    redoable: [],
    elapsed: 0,
    mistakes: 0,
    tips: 0,
  };
}

// Reading

/** What the game is played by. Everything that depends on it asks here. */
export const rulesOf = (game: Game): Rules => rulesFor(game.puzzle);

export const isGiven = (game: Game, cell: Cell) => game.givens[cell] !== 0;
/** Notes showing in a cell: none while it holds a digit. */
export const notesIn = (game: Game, cell: Cell): Mask => (game.values[cell] ? 0 : game.notes[cell]);
export const isSolved = (game: Game) => game.values.every((value, cell) => value === game.solution[cell]);
export const isFull = (game: Game) => !game.values.includes(0);
export const wrongCells = (game: Game) =>
  CELLS.filter((cell) => game.values[cell] && game.values[cell] !== game.solution[cell]);
export const conflictingCells = (game: Game) => conflictsIn(game.values, rulesOf(game), game.givens);
/** True when every empty cell is down to one note, and it is right. */
export const hasOnlySingles = (game: Game) =>
  !isFull(game) && game.solution.every((digit, cell) => (game.values[cell] ? game.values[cell] === digit : game.notes[cell] === bit(digit)));
/**
 * True when the notes settle the rest of the board: writing the digit of every cell with one note leaves others with
 * one note, and so on until all are filled. Every digit on the board and every note this comes down to has to be right.
 */
export function canFinish(game: Game): boolean {
  const { values, notes, solution } = game;
  // Asked after every move, so this first sorts out nearly all boards the quick way.
  const isOpen = solution.every((digit, cell) => (values[cell] ? values[cell] === digit : has(notes[cell], digit)));
  if (isFull(game) || !isOpen) return false;
  const board = Board.from(values, notes, rulesOf(game));
  const next = () => CELLS.find((cell) => sizeOf(board.candidates[cell]) === 1);
  // No right note is ever ruled out by right digits, so a single note is always the right one.
  for (let cell = next(); cell !== undefined; cell = next()) board.place(cell, solution[cell]);
  return board.isFull;
}
/** Share of the player's cells that are filled, 0...1. */
export function progress(game: Game) {
  const toFill = game.givens.filter((value) => !value).length;
  const open = game.values.filter((value) => !value).length;
  return toFill ? (toFill - open) / toFill : 1;
}
/** The empty cells among `cells` where a note for the digit makes sense: nothing on the board rules it out. */
export const notableCells = (game: Game, digit: Digit, cells: readonly Cell[]) =>
  cells.filter((cell) => !game.values[cell] && !has(digitsSeenBy(cell, game.values, rulesOf(game)), digit));

/**
 * For each cell, the digits its notes have shown since they were last empty but don't show now. Those were taken
 * out for a reason, while a digit that was never noted may just not have been looked at yet.
 */
export function crossedOut(game: Game): Mask[] {
  const shown = CELLS.map(() => 0);
  for (const [cell, , oldNotes, , newNotes] of writingMoves(game).flat()) {
    shown[cell] = newNotes && shown[cell] | oldNotes | newNotes;
  }
  return shown.map((mask, cell) => mask & ~game.notes[cell]);
}

const isColoring = (move: Move): move is readonly ColorChange[] => move[0]?.length === 3;
/** The moves that say something about digits and notes. */
const writingMoves = (game: Game) => game.undoable.filter((move): move is readonly CellChange[] => !isColoring(move));

// Changing

/**
 * Writes a digit. `cleanNotes` also removes the notes that it rules out in other cells. The digits in `ignored`,
 * which can include the new one, rule nothing out: a player who sees that a digit is wrong is going to take it back.
 */
export function place(game: Game, cell: Cell, digit: Digit, cleanNotes: boolean, ignored: readonly Cell[] = []): Game {
  if (isGiven(game, cell) || game.values[cell] === digit) return game;
  const next = change(game, (values, notes) => {
    values[cell] = digit;
    const counted = without(values, ignored);
    if (game.values[cell]) returnNotes(game, [cell], counted, notes);
    if (cleanNotes && counted[cell]) sweep(cell, digit, counted, notes, rulesOf(game));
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
    { joinLast },
  );
}

/** Replaces the notes of some empty cells. `joinLast` makes it part of the latest undo step. */
export function replaceNotes(game: Game, replacements: ReadonlyMap<Cell, Mask>, joinLast = false): Game {
  return change(
    game,
    (values, notes) => {
      for (const [cell, mask] of replacements) if (!values[cell]) notes[cell] = mask;
    },
    { joinLast },
  );
}

/**
 * Clears the player's digits; when none of the cells holds one, clears their notes instead.
 * The board then looks as if the digits had never been there: notes under them show again, and so do the
 * notes they had cleaned away elsewhere, except for what other digits rule out. The digits in `ignored` don't.
 * A clue that a wrong digit had broken counts again. With `cleanNotes`, what it rules out goes from the notes.
 */
export function erase(game: Game, cells: readonly Cell[], ignored: readonly Cell[] = [], cleanNotes = false): Game {
  const editable = cells.filter((cell) => !isGiven(game, cell));
  const filled = editable.filter((cell) => game.values[cell]);
  return change(game, (values, notes) => {
    for (const cell of filled) values[cell] = 0;
    const counted = without(values, ignored);
    for (const cell of filled) notes[cell] &= ~digitsSeenBy(cell, counted, rulesOf(game));
    returnNotes(game, filled, counted, notes);
    if (cleanNotes) for (const cell of filled) sweepClues(cell, counted, notes, rulesOf(game));
    if (!filled.length) for (const cell of editable) notes[cell] = 0;
  });
}

/**
 * Puts back the notes that were ruled out with the help of the digits now leaving `cells`, unless something in
 * `values` still rules them out.
 */
function returnNotes(game: Game, cells: readonly Cell[], values: Values, notes: number[]) {
  const rules = rulesOf(game);
  const missing = ruledOutNotes(game);
  const putBack = (cell: Cell, digits: Mask) => {
    const found = missing[cell] & digits;
    // While a mistake breaks a clue, there is no telling what that clue rules out. All of it waits for the mistake to go.
    if (!found || cluesAt(rules)[cell].some((clue) => clueConflicts(clue, values).length)) return;
    notes[cell] |= found & ~digitsSeenBy(cell, values, rules);
  };
  for (const cell of cells) {
    for (const peer of rules.peers[cell]) putBack(peer, bit(game.values[cell]));
    // In a clue, a digit can rule out any other together with the rest.
    for (const clue of cluesAt(rules)[cell]) for (const other of clue.cells) putBack(other, ALL_DIGITS);
  }
}

/**
 * For each cell, the digits its notes lack because digits on the board had ruled them out. What the player took
 * out is not among them, and a cell the player emptied lacks nothing.
 */
function ruledOutNotes(game: Game): Mask[] {
  const missing = CELLS.map(() => 0);
  /** What the notes have shown since they were last empty. */
  const shown = CELLS.map(() => 0);
  for (const move of writingMoves(game)) {
    const isByHand = move.every(([, oldValue, , newValue]) => oldValue === newValue);
    /** Only filling and clearing all notes list every cell. */
    const isFilling = move.length === CELLS.length && move.some(([, , , , newNotes]) => newNotes);
    /** Tips fill in the empty cells that they need. So did filling in older versions, which listed only what had changed. */
    const isFillingGaps = isByHand && move.some(([, , oldNotes, , newNotes]) => !oldNotes && sizeOf(newNotes) > 1);
    for (const [cell, , oldNotes, , newNotes] of move) {
      // All that fits and isn't crossed out has been written, so the board rules out the rest.
      if (isFilling || (isFillingGaps && !oldNotes)) missing[cell] |= ALL_DIGITS & ~shown[cell];
      if (isFilling || !isByHand) missing[cell] |= oldNotes;
      else if (!newNotes) missing[cell] = 0;
      missing[cell] &= ~newNotes;
      shown[cell] = newNotes && shown[cell] | oldNotes | newNotes;
    }
  }
  return missing.map((mask, cell) => (isGiven(game, cell) ? 0 : mask));
}

/**
 * Writes every possible digit into the notes of every cell, except for those already crossed out there. Also under
 * the player's digits, where the notes show once a digit is erased. The digits in `ignored` rule nothing out.
 */
export const fillNotes = (game: Game, ignored: readonly Cell[] = []) =>
  change(game, (values, notes) => {
    const counted = without(values, ignored);
    const crossed = crossedOut(game);
    for (const cell of CELLS) {
      if (isGiven(game, cell)) continue;
      const possible = ALL_DIGITS & ~digitsSeenBy(cell, counted, rulesOf(game));
      notes[cell] = possible & ~crossed[cell] || possible;
    }
  }, { listAll: true });

const without = (values: Values, cells: readonly Cell[]): Values =>
  values.map((value, cell) => (cells.includes(cell) ? 0 : value));

/** Writes the digits that the notes settle. Only where `canFinish` says so. */
export const finishBoard = (game: Game) =>
  canFinish(game) ? change(game, (values) => {
    for (const cell of CELLS) values[cell] = game.solution[cell];
  }) : game;

export const clearNotes = (game: Game) => change(game, (_, notes) => void notes.fill(0), { listAll: true });

/**
 * Colors some cells, or takes that color off where they have it. Any cell will do, the printed ones too.
 * `joinLast` folds the change into the latest undo step, for painting with one drag.
 */
export const setColor = (game: Game, color: Color, on: boolean, cells: readonly Cell[], joinLast = false): Game =>
  recolor(game, on ? color : 0, on ? cells : cells.filter((cell) => game.colors[cell] === color), joinLast);

export const clearColors = (game: Game, cells: readonly Cell[] = CELLS) => recolor(game, 0, cells);

function recolor(game: Game, color: number, cells: readonly Cell[], joinLast = false): Game {
  const changed = cells.filter((cell) => game.colors[cell] !== color);
  if (!changed.length) return game;
  const colors = [...game.colors];
  for (const cell of changed) colors[cell] = color;
  return addMove({ ...game, colors }, changed.map((cell): ColorChange => [cell, game.colors[cell], color]), joinLast);
}

export function undo(game: Game): Game {
  const move = game.undoable.at(-1);
  if (!move) return game;
  return {
    ...replay(game, move, "before"),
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

/** Goes back to before a move, or on to after it. A move that joined several can list a cell more than once. */
function replay(game: Game, move: Move, side: "before" | "after"): Game {
  const isBack = side === "before";
  if (isColoring(move)) {
    const colors = [...game.colors];
    for (const [cell, oldColor, newColor] of isBack ? [...move].reverse() : move) colors[cell] = isBack ? oldColor : newColor;
    return { ...game, colors };
  }
  const values = [...game.values];
  const notes = [...game.notes];
  for (const [cell, oldValue, oldNotes, newValue, newNotes] of isBack ? [...move].reverse() : move) {
    [values[cell], notes[cell]] = isBack ? [oldValue, oldNotes] : [newValue, newNotes];
  }
  return { ...game, values, notes };
}

interface ChangeOptions {
  /** Folds the change into the latest undo step. */
  joinLast?: boolean;
  /** Lists the cells that stay the same too, for a move that says something about all of them. */
  listAll?: boolean;
}

function change(game: Game, edit: (values: number[], notes: number[]) => void, { joinLast, listAll }: ChangeOptions = {}): Game {
  const values = [...game.values];
  const notes = [...game.notes];
  edit(values, notes);
  const changed = CELLS.filter((cell) => values[cell] !== game.values[cell] || notes[cell] !== game.notes[cell]);
  if (!changed.length) return game;
  const move = (listAll ? CELLS : changed).map(
    (cell): CellChange => [cell, game.values[cell], game.notes[cell], values[cell], notes[cell]],
  );
  return addMove({ ...game, values, notes }, move, joinLast);
}

/** Notes how to take a change back. Only a drag joins the latest move, and it goes on with what it began: writing or coloring. */
function addMove(game: Game, move: Move, joinLast = false): Game {
  const last = joinLast ? game.undoable.at(-1) : undefined;
  const undoable = last ? [...game.undoable.slice(0, -1), [...last, ...move] as Move] : [...game.undoable, move];
  return { ...game, undoable: undoable.slice(-MOST_MOVES), redoable: [] };
}

// Saving

/** A game without what can be worked out from its puzzle. */
export type SavedGame = Omit<Game, "givens" | "solution">;

export const toSaved = ({ givens, solution, ...saved }: Game): SavedGame => saved;

/** Reads a stored game. Null when it is damaged or not a game at all. */
export function fromSaved(saved: unknown): Game | null {
  if (!isRecord(saved) || !isPuzzle(saved.puzzle)) return null;
  const fresh = newGame(saved.puzzle);
  // Older versions had no colors.
  const { values, notes, colors = fresh.colors, undoable, redoable, elapsed, mistakes, tips } = saved;
  const isIntact =
    isList(values, isValue) && values.length === 81 && fresh.givens.every((given, cell) => !given || values[cell] === given) &&
    isList(notes, isMask) && notes.length === 81 &&
    isList(colors, isColor) && colors.length === 81 &&
    isList(undoable, isMove) && isList(redoable, isMove) &&
    isCount(elapsed) && isCount(mistakes) && isCount(tips);
  return isIntact ? { ...fresh, values, notes, colors, undoable, redoable, elapsed, mistakes, tips } : null;
}

export function isPuzzle(value: unknown): value is Puzzle {
  if (!isRecord(value)) return false;
  const { id, givens, solution, difficulty } = value;
  return (
    typeof id === "string" &&
    DIFFICULTIES.some((known) => known === difficulty) &&
    typeof givens === "string" && /^[1-9.]{81}$/.test(givens) &&
    typeof solution === "string" && /^[1-9]{81}$/.test(solution) &&
    Array.from(givens).every((given, cell) => given === "." || given === solution[cell]) &&
    isTwist(value) && !conflictsIn(parseGrid(solution), rulesFor(value)).length
  );
}

/** Checks what makes a puzzle different from classic sudoku: its mode, and the clues or boxes that go with it. */
function isTwist(value: Record<string, unknown>): value is Twist {
  const { mode = "classic", clues = [], regions } = value;
  return isMode(mode) && isList(clues, isClue) && (mode === "jigsaw" ? isRegions(regions) : regions === undefined);
}
// Boxes of other sizes, or a thermometer that comes back to its bulb, need no check of their own: no solution fits them.
const isRegions = (value: unknown) => typeof value === "string" && /^[0-8]{81}$/.test(value);
const isClue = (value: unknown): value is Clue => {
  if (!isRecord(value) || !isList(value.cells, isCell)) return false;
  const { kind, sum, cells: { length } } = value;
  switch (kind) {
    case "even": return length === 1;
    case "dot": return length === 2;
    case "thermo": return length > 0;
    case "cage": return length > 0 && isCount(sum);
    default: return false;
  }
};

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
export const isCount = (value: unknown): value is number => Number.isFinite(value) && (value as number) >= 0;
const isUpTo = (most: number) => (value: unknown): value is number => isCount(value) && Number.isInteger(value) && value <= most;
const isValue = isUpTo(9);
const isMask = isUpTo(ALL_DIGITS);
const isColor = isUpTo(COLORS.length);
const isCell = isUpTo(80);
const isList = <T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(isItem);
const isMove = (value: unknown): value is Move => isList(value, isCellChange) || isList(value, isColorChange);
const isCellChange = (value: unknown): value is CellChange =>
  Array.isArray(value) && value.length === 5 && isCell(value[0]) &&
  isValue(value[1]) && isMask(value[2]) && isValue(value[3]) && isMask(value[4]);
const isColorChange = (value: unknown): value is ColorChange =>
  Array.isArray(value) && value.length === 3 && isCell(value[0]) && isColor(value[1]) && isColor(value[2]);
