import { bit, cellAt, CELLS, columnOf, DIGITS, has, maskOf, rowOf } from "../engine/grid";
import type { Cell, Digit, Mask, Values } from "../engine/grid";
import { ruledOutByClue } from "../engine/modes/clues";
import { CLASSIC, cluesAt, inLine } from "../engine/rules";
import type { Rules } from "../engine/rules";
import * as games from "./game";
import type { Color, Game } from "./game";
import { applyTip, findTip } from "./tips";
import type { ShownTip } from "./tips";

export interface Settings {
  /** `instant` marks a digit as soon as it is wrong, `conflicts` only when it repeats or breaks a clue. */
  mistakes: "instant" | "conflicts" | "never";
  /** Placing a digit removes the notes that it rules out. */
  cleanNotes: boolean;
  /** Shade the cells that can't have the same digit as the selected one. */
  highlightPeers: boolean;
  showTimer: boolean;
  /** Offer to write the rest once the notes settle it. */
  offerFinish: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  mistakes: "instant",
  cleanNotes: true,
  highlightPeers: true,
  showTimer: true,
  offerFinish: false,
};

/** Something that just happened, for animation and screen readers. `id` changes every time. */
export interface GameEvent {
  kind: "placed" | "noted" | "colored" | "erased" | "mistake" | "blocked" | "digit-done" | "tip" | "solved";
  id: number;
  /** The cells that got a color or lost it. */
  colored: readonly Cell[];
  /** All cells of the rows, columns and boxes that a digit has completed, starting with its own. */
  completed: readonly Cell[];
}

/** A finger or pointer on the board. */
interface Touch {
  last: Cell;
  /** A tap on the only selected cell lets go of it; a drag that comes back to it does not. */
  letsGo: boolean;
  /** For a touch that began on a digit, what it found, so that holding can take the touch back. Gone once the finger moves. */
  before: (InUse & Pick<Session, "game">) | null;
  /** Holding took back what the touch did to this cell, so a drag that follows has to do it again. */
  startAgain: boolean;
  /** Set when a drag paints a note or a color: `on` adds it, otherwise it is removed. */
  paint: { digit: Digit; on: boolean } | { color: Color; on: boolean } | null;
  hasPainted: boolean;
}

/**
 * One game on screen: selection, digit in hand, notes mode, tips and the clock.
 *
 * Two ways to enter digits work side by side, without a setting:
 * - pick a cell (or drag across several), then press digits;
 * - with nothing selected, press a digit to take it in hand, then tap or drag over cells.
 *
 * The color pen lies over both. Touching the board then only colors cells. That lets go of a selected cell, or the next
 * key would end up in a cell from long ago. But its digit can still be seen everywhere, like one in hand, so that the
 * player can color along it.
 */
export interface Session {
  readonly game: Game;
  readonly selection: readonly Cell[];
  /** The cell selected or colored last: arrow keys move from here. */
  readonly cursor: Cell | null;
  /** The digit in hand. Only set while nothing is selected. */
  readonly held: Digit | null;
  readonly notesMode: boolean;
  /** Whether the color pen is in use. The mode for digits and notes comes back when it is put away. */
  readonly colorMode: boolean;
  /** The color of the pen, also while it is away. */
  readonly color: Color;
  /** The digit of the selected cell that made way for the pen. Only counts while that is in use. */
  readonly followed: Digit | null;
  /** The open tip, and what was in use when it was asked for. */
  readonly tip: (ShownTip & { readonly before: InUse }) | null;
  /** The position of the tip counted last. Looking at the same tip again doesn't count. */
  readonly counted: Pick<Game, "values" | "notes"> | null;
  /** The digit pointed out on the whole board by holding it. Changes nothing else, and ends with the next action. */
  readonly shown: Digit | null;
  /** Cells that ruled out the note just tried. Cleared by the next action. */
  readonly blockers: readonly Cell[];
  /** What ruled it out: the same digit in the row, column or box, or else the rule of the game mode. */
  readonly blockedBy: "line" | "twist" | null;
  readonly event: GameEvent | null;
  /** When the clock was last started, or null while paused. */
  readonly runningSince: number | null;
  readonly touch: Touch | null;
}

type InUse = Pick<Session, "selection" | "cursor" | "held" | "followed">;
const NOTHING: InUse = { selection: [], cursor: null, held: null, followed: null };
const inUseOf = ({ selection, cursor, held, followed }: InUse): InUse => ({ selection, cursor, held, followed });

export type SessionAction =
  | { type: "touch-start" | "touch-move"; cell: Cell }
  | { type: "touch-end" }
  /** A complete tap, for screen readers. */
  | { type: "tap"; cell: Cell }
  /** `flip` (Shift on a keyboard) does the opposite of the current mode. */
  | { type: "press"; digit: Digit; flip?: boolean }
  /** Holding a key to see where its digit is. */
  | { type: "show"; digit: Digit }
  /** The same for the digit under a finger that rests on the board. Takes back what the touch did, and does nothing once it is over. */
  | { type: "hold" }
  | { type: "move"; direction: "up" | "down" | "left" | "right"; extend?: boolean }
  /** Also puts the color pen away. */
  | { type: "set-notes-mode"; on: boolean }
  | { type: "set-color-mode"; on: boolean }
  /** Picks a color. `typed` on a keyboard, which can't tap a cell: then it goes into the selected one too. */
  | { type: "press-color"; color: Color; typed?: boolean }
  | { type: "erase" | "undo" | "redo" | "fill-notes" | "clear-notes" | "clear-colors" | "finish" | "restart" }
  | { type: "deselect" }
  | { type: "ask-tip" | "advance-tip" | "dismiss-tip" }
  | { type: "resume" | "pause" };

export const newSession = (game: Game): Session => ({
  game,
  ...NOTHING,
  notesMode: false,
  colorMode: false,
  color: games.COLORS[0],
  tip: null,
  counted: null,
  shown: null,
  blockers: [],
  blockedBy: null,
  event: null,
  runningSince: null,
  touch: null,
});

/** Milliseconds played, including the stretch running now. */
export const elapsedAt = (session: Session, now: number) =>
  session.game.elapsed + (session.runningSince === null ? 0 : Math.max(0, now - session.runningSince));

/** Several selected cells always take notes, whatever the mode. */
export const writesNotes = (session: Session) => session.notesMode || session.selection.length > 1;

/** Digits noted in every selected cell that could take them, so the keypad can show them as on. */
export const notedDigits = ({ game, selection }: Session): Mask =>
  maskOf(DIGITS.filter((digit) => noteToggle(game, digit, selection) === "remove"));

/** What pressing a digit does to the notes of some cells: added until all of them have it, then removed. */
function noteToggle(game: Game, digit: Digit, cells: readonly Cell[]): "add" | "remove" | "blocked" {
  if (games.notableCells(game, digit, cells).some((cell) => !has(game.notes[cell], digit))) return "add";
  // Notes that a digit on the board has since ruled out can no longer be added, but can still be removed.
  return cells.some((cell) => has(games.notesIn(game, cell), digit)) ? "remove" : "blocked";
}

export const canErase = ({ game, selection }: Session) =>
  !games.isSolved(game) &&
  selection.some((cell) => !games.isGiven(game, cell) && (game.values[cell] || game.notes[cell]));

export function reduceSession(session: Session, action: SessionAction, settings: Settings, now: number): Session {
  switch (action.type) {
    case "resume":
      return session.runningSince !== null || games.isSolved(session.game) ? session : { ...session, runningSince: now };
    case "pause":
      return stopClock(session, now);
    case "restart":
      return { ...newSession(games.newGame(session.game.puzzle)), runningSince: now };
  }
  if (games.isSolved(session.game)) return session;

  const finish = (next: Session, game: Game, kind?: GameEvent["kind"]) => finishMove(next, game, kind, settings, now);
  const calm: Session = { ...session, blockers: [], blockedBy: null, shown: null };
  // Any other action ends a touch still going on, such as a second finger on the keypad during a drag.
  const idle: Session = { ...calm, tip: null, touch: null };

  switch (action.type) {
    case "touch-start":
      return touchStart(idle, action.cell, settings, finish, session.tip?.before);
    case "touch-move":
      return touchMove(session, action.cell, finish);
    case "touch-end":
      return touchEnd(session);
    case "tap":
      return touchEnd(touchStart(idle, action.cell, settings, finish, session.tip?.before));
    case "press":
      return press(idle, action.digit, action.flip ?? false, settings, finish);
    case "show":
      if (session.tip) return session;
      // Another finger may still be on the board. Lifting it must not let go of the cell.
      return { ...idle, shown: action.digit, touch: session.touch && { ...session.touch, letsGo: false } };
    case "hold":
      return hold(session, idle);
    case "move":
      return move(idle, action.direction, action.extend ?? false);
    case "deselect":
      return { ...idle, ...NOTHING };
    case "set-notes-mode":
      return { ...calm, notesMode: action.on, colorMode: false };
    case "set-color-mode":
      return { ...calm, colorMode: action.on, followed: session.colorMode ? session.followed : null };
    case "press-color":
      return pressColor(idle, action.color, action.typed ?? false, finish);
    case "erase":
      if (session.colorMode) return finish(idle, games.clearColors(session.game, session.selection), "colored");
      return finish(
        idle, games.erase(session.game, session.selection, knownMistakes(session.game, settings), settings.cleanNotes), "erased",
      );
    case "undo":
      return finish(idle, games.undo(session.game));
    case "redo":
      return finish(idle, games.redo(session.game));
    case "fill-notes":
      return finish(idle, games.fillNotes(session.game, knownMistakes(session.game, settings)), "noted");
    case "finish":
      return settings.offerFinish ? finish(idle, games.finishBoard(session.game)) : session;
    case "clear-notes":
      return finish(idle, games.clearNotes(session.game), "erased");
    case "clear-colors":
      return finish(idle, games.clearColors(session.game), "erased");
    case "ask-tip":
      return session.tip ? session : askTip(countTip(session));
    case "dismiss-tip":
      return session.tip ? { ...session, ...session.tip.before, tip: null } : session;
    case "advance-tip":
      return advanceTip(session, settings, finish);
  }
}

type Finish = (next: Session, game: Game, kind?: GameEvent["kind"]) => Session;

// Touching the board

/** `inUse` is what a hold gives back. With a tip open, that is what the tip had put aside. */
function touchStart(session: Session, cell: Cell, settings: Settings, finish: Finish, inUse: InUse = session): Session {
  const { game, held, selection, notesMode } = session;
  const touch: Touch = {
    last: cell,
    letsGo: selection.length === 1 && selection[0] === cell,
    before: game.values[cell] ? { game, ...inUseOf(inUse) } : null,
    startAgain: false,
    paint: null,
    hasPainted: false,
  };
  if (session.colorMode) return startColoring({ ...session, ...inUse, touch: { ...touch, letsGo: false } }, cell, finish);
  if (held === null) return select({ ...session, touch }, [cell], cell);
  if (notesMode) return startPainting({ ...session, touch }, held, cell, finish);

  const value = game.values[cell];
  const next = { ...session, touch };
  // Tapping another digit picks that one up; tapping the same one takes it off the board.
  if (value && value !== held) return { ...next, held: value };
  return write(next, held, cell, settings, finish);
}

/** A drag paints wherever it starts, so that a whole row or box can be swept without aiming for an empty cell. */
function startPainting(session: Session, digit: Digit, cell: Cell, finish: Finish): Session {
  const { game } = session;
  const toggle = noteToggle(game, digit, [cell]);
  const touch: Touch = { ...session.touch!, paint: { digit, on: toggle !== "remove" } };
  const value = game.values[cell];
  if (value) return { ...session, touch, held: value };
  if (toggle === "blocked") return block({ ...session, touch }, digit, [cell]);
  return paint({ ...session, touch }, [cell], finish);
}

/** Every cell can be colored, printed ones too. A cell that has the color already loses it. */
function startColoring(session: Session, cell: Cell, finish: Finish): Session {
  const { game, color } = session;
  const touch: Touch = { ...session.touch!, paint: { color, on: game.colors[cell] !== color } };
  return paint({ ...session, touch }, [cell], finish);
}

function touchMove(session: Session, cell: Cell, finish: Finish): Session {
  const { touch } = session;
  if (!touch || touch.last === cell) return session;
  // A fast finger skips cells, so fill in the line between the two reports.
  const path = line(touch.last, cell);
  const next = { ...session, shown: null, touch: { ...touch, last: cell, letsGo: false, before: null, startAgain: false } };
  if (touch.paint) {
    // Starting on a filled cell picked up its digit, but a drag is for the digit that was in hand.
    const held = "digit" in touch.paint ? touch.paint.digit : next.held;
    return paint({ ...next, held }, touch.startAgain ? [touch.last, ...path] : path, finish);
  }
  const from = touch.startAgain ? select(next, [touch.last], touch.last) : next;
  return from.held === null ? extendSelection(from, path, cell) : from;
}

/** A touch acts at once, before it is known to be a hold. Showing a digit should change nothing, so this takes the touch back. */
function hold(session: Session, idle: Session): Session {
  const { touch } = session;
  if (!touch?.before) return session;
  const { game, ...inUse } = touch.before;
  const isUnchanged = session.game.values === game.values && session.game.colors === game.colors;
  return {
    ...idle,
    ...inUse,
    // The clock may have been stopped in the meantime, so only the board goes back.
    game: isUnchanged ? session.game : { ...game, elapsed: session.game.elapsed },
    shown: game.values[touch.last],
    touch: { ...touch, letsGo: false, before: null, startAgain: session.held === null || session.colorMode, hasPainted: false },
  };
}

function touchEnd(session: Session): Session {
  if (!session.touch) return session;
  const next = { ...session, touch: null };
  return session.touch.letsGo ? { ...next, selection: [], cursor: null } : next;
}

function paint(session: Session, cells: Cell[], finish: Finish): Session {
  const touch = session.touch!;
  const { on, ...what } = touch.paint!;
  const next: Session = { ...session, blockers: [], blockedBy: null, touch: { ...touch, hasPainted: true } };
  if ("color" in what) {
    const game = games.setColor(session.game, what.color, on, cells, touch.hasPainted);
    return finish({ ...next, selection: [], cursor: touch.last, followed: focusedDigit(session) }, game, "colored");
  }
  const game = games.setNote(session.game, what.digit, on, cells, touch.hasPainted);
  return game === session.game ? session : finish(next, game, "noted");
}

/** The cells passed on the way from `a` to `b`, without `a`. */
export function line(a: Cell, b: Cell): Cell[] {
  const [rows, columns] = [rowOf(b) - rowOf(a), columnOf(b) - columnOf(a)];
  const steps = Math.max(Math.abs(rows), Math.abs(columns));
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return cellAt(Math.round(rowOf(a) + t * rows), Math.round(columnOf(a) + t * columns));
  });
}

function select(session: Session, selection: Cell[], cursor: Cell): Session {
  return { ...session, ...NOTHING, selection, cursor };
}

/** A selection of several cells is for notes, so it leaves the givens out. */
function extendSelection(session: Session, path: Cell[], cursor: Cell): Session {
  const open = [...session.selection, ...path].filter((cell) => !games.isGiven(session.game, cell));
  return select(session, open.length ? [...new Set(open)] : [cursor], cursor);
}

function move(session: Session, direction: "up" | "down" | "left" | "right", extend: boolean): Session {
  if (session.cursor === null) return select(session, [40], 40);
  const [row, column] = [rowOf(session.cursor), columnOf(session.cursor)];
  const cell = {
    up: cellAt(Math.max(0, row - 1), column),
    down: cellAt(Math.min(8, row + 1), column),
    left: cellAt(row, Math.max(0, column - 1)),
    right: cellAt(row, Math.min(8, column + 1)),
  }[direction];
  return extend ? extendSelection(session, [cell], cell) : select(session, [cell], cell);
}

// Entering digits

function press(session: Session, digit: Digit, flip: boolean, settings: Settings, finish: Finish): Session {
  const { selection, notesMode, held } = session;
  if (!selection.length) {
    if (flip) return { ...session, notesMode: !notesMode, held: digit };
    return { ...session, held: held === digit ? null : digit };
  }
  if (selection.length > 1 || notesMode !== flip) return toggleNote(session, digit, finish);
  return write(session, digit, selection[0], settings, finish);
}

/**
 * Selected cells take the color at once, or lose it when all of them have it. One with a digit stays as it is: it may be
 * selected to see that digit everywhere, and a finger can tap the cell that it means.
 */
function pressColor(session: Session, color: Color, typed: boolean, finish: Finish): Session {
  const { game, selection } = session;
  const next = { ...session, color };
  if (!selection.length || (!typed && focusedDigit(session))) return next;
  const on = selection.some((cell) => game.colors[cell] !== color);
  return finish(next, games.setColor(game, color, on, selection), "colored");
}

function toggleNote(session: Session, digit: Digit, finish: Finish): Session {
  const { game, selection } = session;
  const toggle = noteToggle(game, digit, selection);
  if (toggle === "blocked") return block(session, digit, selection);
  return finish(session, games.setNote(game, digit, toggle === "add", selection), "noted");
}

function write(session: Session, digit: Digit, cell: Cell, settings: Settings, finish: Finish): Session {
  const { game, held } = session;
  if (games.isGiven(game, cell)) return report(session, "blocked");
  if (game.values[cell] === digit) {
    return finish(session, games.erase(game, [cell], knownMistakes(game, settings), settings.cleanNotes), "erased");
  }
  const isMistake = digit !== game.solution[cell] && settings.mistakes === "instant";
  // Digits marked wrong will be taken back, so they must not wipe any notes.
  const mistakes = knownMistakes(game, settings).filter((other) => other !== cell);
  const next = games.place(game, cell, digit, settings.cleanNotes, isMistake ? [...mistakes, cell] : mistakes);
  const isDone = digitsLeft(next, digit, settings) === 0;
  return finish(
    { ...session, held: isDone && held === digit ? null : held },
    next,
    isMistake ? "mistake" : isDone ? "digit-done" : "placed",
  );
}

/**
 * Shows what stands in the way instead of silently doing nothing: the same digit in sight, or else a clue. When no
 * cell is empty there is nothing to show. For a single cell, the status line speaks of the digit that is there.
 */
function block(session: Session, digit: Digit, cells: readonly Cell[]): Session {
  const { values } = session.game;
  const rules = games.rulesOf(session.game);
  const open = cells.filter((cell) => !values[cell]);
  const inSight = open.flatMap((cell) => rules.peers[cell].filter((peer) => values[peer] === digit));
  const isInLine = open.some((cell) => inSight.some((other) => inLine(cell, other, rules)));
  const blockers = inSight.length ? [...new Set(inSight)] : restOfClue(digit, open, values, rules);
  return report({ ...session, blockers, blockedBy: isInLine ? "line" : open.length ? "twist" : null }, "blocked");
}

/** The other cells of a clue that rules the digit out in one of the cells. A shaded cell has only itself to blame. */
function restOfClue(digit: Digit, cells: readonly Cell[], values: Values, rules: Rules): Cell[] {
  for (const cell of cells) {
    const clue = cluesAt(rules)[cell].find((clue) => has(ruledOutByClue(clue, cell, values), digit));
    if (clue && clue.kind !== "even") return clue.cells.filter((other) => !cells.includes(other));
  }
  return [];
}

const report = (session: Session, kind: GameEvent["kind"], cells?: Pick<GameEvent, "colored" | "completed">): Session => ({
  ...session,
  event: { kind, id: (session.event?.id ?? 0) + 1, colored: [], completed: [], ...cells },
});

function stopClock(session: Session, now: number): Session {
  if (session.runningSince === null) return session;
  return { ...session, game: { ...session.game, elapsed: elapsedAt(session, now) }, runningSince: null };
}

/** Takes over a changed game and notices when it is solved, or full but wrong. */
function finishMove(
  session: Session, game: Game, kind: GameEvent["kind"] | undefined, settings: Settings, now: number,
): Session {
  if (game === session.game) return session;
  const next = { ...session, game };
  if (games.isSolved(game)) {
    return report({ ...stopClock(next, now), ...NOTHING, touch: null }, "solved");
  }
  // A full board that isn't solved would otherwise leave the player with no idea why. Colors change nothing about that,
  // and they help to look for the mistake.
  if (games.isFull(game) && game.values !== session.game.values && settings.mistakes !== "instant") return askTip(next);
  if (!kind) return next;
  const colored = CELLS.filter((cell) => game.colors[cell] !== session.game.colors[cell]);
  return report(next, kind, { colored, completed: completedBy(session.game, game, settings) });
}

/**
 * A row, column or box is complete when it is full and nothing in it is red. It counts with a mistake that isn't shown
 * too, because leaving it out would give the mistake away.
 */
function completedBy(before: Game, after: Game, settings: Settings): Cell[] {
  const placed = CELLS.find((cell) => after.values[cell] && after.values[cell] !== before.values[cell]);
  if (placed === undefined) return [];
  const completeIn = (game: Game) => {
    const marked = markedCells(game, settings);
    return games.rulesOf(game).houses.filter(
      (house) => house.includes(placed) && house.every((cell) => game.values[cell] && !marked.includes(cell)),
    );
  };
  const old = completeIn(before);
  const houses = completeIn(after).filter((house) => !old.includes(house));
  return houses.length ? [...new Set([placed, ...houses.flat()])] : [];
}

// Tips

/** A tip counts as soon as the player asks for it, because the first hint is help too. */
function countTip(session: Session): Session {
  const { game, counted } = session;
  const { values, notes, tips } = game;
  if (counted?.values === values && counted.notes === notes) return session;
  return { ...session, game: { ...game, tips: tips + 1 }, counted: { values, notes } };
}

function askTip(session: Session): Session {
  const tip = findTip(session.game);
  if (!tip) return session;
  // Keys pressed while the tip is open must not end up in a cell that no longer looks selected.
  const next: Session = { ...session, ...NOTHING, blockers: [], blockedBy: null, shown: null, touch: null };
  return report({ ...next, tip: { tip, stage: "nudge", before: inUseOf(session) } }, "tip");
}

function advanceTip(session: Session, settings: Settings, finish: Finish): Session {
  const shown = session.tip;
  if (!shown) return session;
  if (shown.stage === "nudge") {
    // Counts a tip that opened by itself, now that the player wants to know more.
    return report({ ...countTip(session), tip: { ...shown, stage: "full" } }, "tip");
  }
  const { tip } = shown;
  const placed = tip.kind === "step" ? tip.step.placements[0]?.cell : tip.kind === "reveal" ? tip.answer.cell : undefined;
  const cleared: Session = { ...session, ...shown.before, tip: null };
  const next = placed === undefined ? cleared : select(cleared, [placed], placed);
  const kind = placed !== undefined ? "placed" : tip.kind === "mistakes" ? "erased" : "noted";
  return finish(next, applyTip(session.game, tip, settings.cleanNotes), kind);
}

// Showing the board

/** How one cell should look. The board component only turns this into styles and text. */
export interface CellLook {
  digit: number;
  isGiven: boolean;
  isWrong: boolean;
  notes: Mask;
  background:
    | "plain" | "peer" | "same" | "selected" | "blocker" | "shown"
    /** The area a tip talks about, the cells of its pattern, and where it says a digit goes. */
    | "tip-area" | "tip-pattern" | "tip-target";
  /** Notes to emphasize because they match the digit in focus. */
  focusNotes: Mask;
  tipKey: Mask;
  tipOther: Mask;
  tipRemoved: Mask;
  /** A digit the tip wants here, drawn as a preview. */
  tipDigit: number;
  /** The player's color, 0 for none. */
  color: number;
}

export const plainLook = (digit: number, isGiven: boolean, notes: Mask = 0, color = 0): CellLook => ({
  digit, isGiven, notes, color,
  isWrong: false, background: "plain", focusNotes: 0, tipKey: 0, tipOther: 0, tipRemoved: 0, tipDigit: 0,
});

/** The digit to highlight across the board. */
export function focusedDigit({ held, colorMode, followed, selection, game }: Session): Digit | null {
  if (colorMode && followed) return followed;
  return held ?? (selection.length === 1 && game.values[selection[0]] ? game.values[selection[0]] : null);
}

/** The digits the player can see are wrong, rather than one of two that repeat. */
const knownMistakes = (game: Game, settings: Settings) => (settings.mistakes === "instant" ? games.wrongCells(game) : []);

/** The player's digits drawn in red. */
const markedCells = (game: Game, settings: Settings) =>
  settings.mistakes === "conflicts" ? games.conflictingCells(game) : knownMistakes(game, settings);

/** How many of a digit are still to be placed. One that is shown as wrong has yet to find its place. */
export function digitsLeft(game: Game, digit: Digit, settings: Settings) {
  const marked = markedCells(game, settings).filter((cell) => game.values[cell] === digit);
  return Math.max(0, 9 - game.values.filter((value) => value === digit).length + marked.length);
}

/** The look of all 81 cells. */
export function lookOf(session: Session, settings: Settings): CellLook[] {
  const { game, selection, blockers, shown, tip } = session;
  const rules = games.rulesOf(game);
  const marked = new Set(markedCells(game, settings));
  const looks = CELLS.map((cell): CellLook => ({
    ...plainLook(game.values[cell], games.isGiven(game, cell), games.notesIn(game, cell)),
    isWrong: marked.has(cell),
  }));
  // Tips speak of cells by their color, so those of the player make way.
  if (tip) return decorateWithTip(looks, tip, rules);

  const focus = shown ?? focusedDigit(session);
  // The colors have done their work by then.
  const isSolved = games.isSolved(game);
  for (const cell of CELLS) {
    const look = looks[cell];
    if (focus) look.focusNotes = look.notes & bit(focus);
    if (blockers.includes(cell)) look.background = "blocker";
    // Red ink would be lost on the strong color, so wrong digits get the usual ones.
    else if (shown && look.digit === shown && !look.isWrong) look.background = "shown";
    else if (selection.includes(cell)) look.background = "selected";
    else if (focus && look.digit === focus) look.background = "same";
    else if (!shown && settings.highlightPeers && selection.length === 1 && rules.peers[selection[0]].includes(cell)) look.background = "peer";
    if (look.background !== "blocker" && look.background !== "shown" && !isSolved) look.color = game.colors[cell];
  }
  return looks;
}

/** Adds a tip's colors to the looks, in place. Also used by the guide to draw its examples. */
export function decorateWithTip(looks: CellLook[], { tip, stage }: ShownTip, rules = CLASSIC): CellLook[] {
  if (tip.kind === "step") {
    const { houses, area } = tip.step;
    for (const house of houses) for (const cell of rules.houses[house]) looks[cell].background = "tip-area";
    // Beside a house, the area is evidence: during the nudge it would give the answer away.
    if (stage === "full" || !houses.length) for (const cell of area) looks[cell].background = "tip-area";
  }
  if (stage === "nudge") return looks;

  switch (tip.kind) {
    case "mistakes":
      for (const cell of tip.cells) Object.assign(looks[cell], { isWrong: true, background: "tip-pattern" });
      break;
    case "reveal":
      Object.assign(looks[tip.answer.cell], { background: "tip-target", tipDigit: tip.answer.digit });
      break;
    case "step": {
      const { step, candidates } = tip;
      for (const { cell, digit } of step.key) looks[cell].tipKey |= bit(digit);
      for (const { cell, digit } of step.other) looks[cell].tipOther |= bit(digit);
      for (const { cell, digit } of step.eliminations) looks[cell].tipRemoved |= bit(digit);
      for (const [cell, look] of looks.entries()) {
        if (look.digit) continue;
        if (look.tipKey | look.tipOther) look.background = "tip-pattern";
        // The player may not have written these notes, so show what the tip is talking about.
        const isInClue = step.eliminations.length > 0 && step.area.includes(cell);
        if (look.tipKey | look.tipOther | look.tipRemoved || isInClue) look.notes = candidates[cell];
      }
      for (const { cell, digit } of step.placements) Object.assign(looks[cell], { background: "tip-target", tipDigit: digit });
    }
  }
  return looks;
}
