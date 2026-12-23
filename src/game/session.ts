import { bit, cellAt, CELLS, columnOf, DIGITS, has, HOUSES, maskOf, PEERS, rowOf, sees } from "../engine/grid";
import type { Cell, Digit, Mask } from "../engine/grid";
import * as games from "./game";
import type { Game } from "./game";
import { applyTip, findTip } from "./tips";
import type { ShownTip } from "./tips";

export interface Settings {
  /** `instant` marks a digit as soon as it is wrong, `conflicts` only when it repeats in a row, column or box. */
  mistakes: "instant" | "conflicts" | "never";
  /** Placing a digit removes it from the notes of the cells it rules out. */
  cleanNotes: boolean;
  /** Shade the row, column and box of the selected cell. */
  highlightPeers: boolean;
  showTimer: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  mistakes: "instant",
  cleanNotes: true,
  highlightPeers: true,
  showTimer: true,
};

/** Something that just happened, for animation and screen readers. `id` changes every time. */
export interface GameEvent {
  kind: "placed" | "noted" | "erased" | "mistake" | "blocked" | "digit-done" | "tip" | "solved";
  id: number;
}

/** A finger or pointer on the board. */
interface Touch {
  start: Cell;
  last: Cell;
  wasOnlySelection: boolean;
  /** Set while painting a note: true adds it, false removes it. */
  paints: boolean | null;
  hasPainted: boolean;
}

/**
 * One game on screen: selection, digit in hand, notes mode, tips and the clock.
 *
 * Two ways to enter digits work side by side, without a setting:
 * - pick a cell (or drag across several), then press digits;
 * - with nothing selected, press a digit to take it in hand, then tap or drag over cells.
 */
export interface Session {
  readonly game: Game;
  readonly selection: readonly Cell[];
  /** The cell selected last: arrow keys move from here. */
  readonly cursor: Cell | null;
  /** The digit in hand. Only set while nothing is selected. */
  readonly held: Digit | null;
  readonly notesMode: boolean;
  readonly tip: ShownTip | null;
  /** Cells that ruled out the note just tried. Cleared by the next action. */
  readonly blockers: readonly Cell[];
  readonly event: GameEvent | null;
  /** When the clock was last started, or null while paused. */
  readonly runningSince: number | null;
  readonly touch: Touch | null;
}

export type SessionAction =
  | { type: "touch-start" | "touch-move"; cell: Cell }
  | { type: "touch-end" }
  /** A complete tap, for screen readers. */
  | { type: "tap"; cell: Cell }
  /** `flip` (a long press, or Shift on a keyboard) does the opposite of the current mode. */
  | { type: "press"; digit: Digit; flip?: boolean }
  | { type: "move"; direction: "up" | "down" | "left" | "right"; extend?: boolean }
  | { type: "set-notes-mode"; on: boolean }
  | { type: "erase" | "undo" | "redo" | "fill-notes" | "clear-notes" | "restart" }
  | { type: "deselect" }
  | { type: "ask-tip" | "advance-tip" | "dismiss-tip" }
  | { type: "resume" | "pause" };

export const newSession = (game: Game): Session => ({
  game,
  selection: [],
  cursor: null,
  held: null,
  notesMode: false,
  tip: null,
  blockers: [],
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
export function notedDigits({ game, selection }: Session): Mask {
  return maskOf(
    DIGITS.filter((digit) => {
      const cells = games.notableCells(game, digit, selection);
      return cells.length > 0 && cells.every((cell) => has(game.notes[cell], digit));
    }),
  );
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
  const idle: Session = { ...session, blockers: [], tip: null };

  switch (action.type) {
    case "touch-start":
      return touchStart(idle, action.cell, settings, finish);
    case "touch-move":
      return touchMove(session, action.cell, finish);
    case "touch-end":
      return touchEnd(session);
    case "tap":
      return touchEnd(touchStart(idle, action.cell, settings, finish));
    case "press":
      return press(idle, action.digit, action.flip ?? false, settings, finish);
    case "move":
      return move(idle, action.direction, action.extend ?? false);
    case "deselect":
      return { ...idle, selection: [], cursor: null, held: null };
    case "set-notes-mode":
      return { ...session, notesMode: action.on };
    case "erase":
      return finish(idle, games.erase(session.game, session.selection), "erased");
    case "undo":
      return finish(idle, games.undo(session.game));
    case "redo":
      return finish(idle, games.redo(session.game));
    case "fill-notes":
      return finish(idle, games.fillNotes(session.game), "noted");
    case "clear-notes":
      return finish(idle, games.clearNotes(session.game), "erased");
    case "ask-tip":
      return session.tip ? session : askTip(session);
    case "dismiss-tip":
      return { ...session, tip: null };
    case "advance-tip":
      return advanceTip(session, settings, finish);
  }
}

type Finish = (next: Session, game: Game, kind?: GameEvent["kind"]) => Session;

// Touching the board

function touchStart(session: Session, cell: Cell, settings: Settings, finish: Finish): Session {
  const touch: Touch = {
    start: cell,
    last: cell,
    wasOnlySelection: session.selection.length === 1 && session.selection[0] === cell,
    paints: null,
    hasPainted: false,
  };
  const next = { ...session, touch };
  if (session.held === null) return select(next, [cell], cell);

  const { game, held } = session;
  const value = game.values[cell];
  if (value) {
    // Tapping another digit picks that one up; tapping the same one takes it off the board.
    if (value !== held) return { ...next, held: value };
    return session.notesMode ? next : finish(next, games.erase(game, [cell]), "erased");
  }
  if (!session.notesMode) return write(next, held, cell, settings, finish);

  if (!has(game.notes[cell], held) && !games.notableCells(game, held, [cell]).length) return block(next, held, [cell]);
  return paint({ ...next, touch: { ...touch, paints: !has(game.notes[cell], held) } }, held, [cell], finish);
}

function touchMove(session: Session, cell: Cell, finish: Finish): Session {
  const { touch, held, game } = session;
  if (!touch || touch.last === cell) return session;
  // A fast finger skips cells, so fill in the line between the two reports.
  const path = line(touch.last, cell);
  const next = { ...session, touch: { ...touch, last: cell } };
  if (held !== null) return touch.paints === null ? next : paint(next, held, path, finish);
  // A selection of several cells is for notes, so it leaves the givens out.
  const open = [...session.selection, ...path].filter((c) => !games.isGiven(game, c));
  return select(next, open.length ? [...new Set(open)] : [cell], cell);
}

function touchEnd(session: Session): Session {
  const { touch } = session;
  const next = { ...session, touch: null };
  // Tapping the selected cell again lets go of it.
  const letsGo = touch?.wasOnlySelection && touch.last === touch.start && session.held === null;
  return letsGo ? { ...next, selection: [], cursor: null } : next;
}

function paint(session: Session, digit: Digit, cells: Cell[], finish: Finish): Session {
  const touch = session.touch!;
  const game = games.setNote(session.game, digit, touch.paints!, cells, touch.hasPainted);
  return game === session.game ? session : finish({ ...session, touch: { ...touch, hasPainted: true } }, game, "noted");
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
  return { ...session, selection, cursor, held: null };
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
  return select(session, extend ? [...new Set([...session.selection, cell])] : [cell], cell);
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

function toggleNote(session: Session, digit: Digit, finish: Finish): Session {
  const { game, selection } = session;
  const targets = games.notableCells(game, digit, selection);
  // Notes that a digit has since ruled out can no longer be added, but can still be removed.
  const noted = selection.filter((cell) => has(games.notesIn(game, cell), digit));
  if (!targets.length && !noted.length) return block(session, digit, selection);
  const turnOn = targets.some((cell) => !has(game.notes[cell], digit));
  return finish(session, games.setNote(game, digit, turnOn, selection), "noted");
}

function write(session: Session, digit: Digit, cell: Cell, settings: Settings, finish: Finish): Session {
  const { game } = session;
  if (games.isGiven(game, cell)) return report(session, "blocked");
  if (game.values[cell] === digit) return finish(session, games.erase(game, [cell]), "erased");
  // A digit marked wrong at once will be taken back, so it must not wipe any notes.
  const isMarkedWrong = digit !== game.solution[cell] && settings.mistakes === "instant";
  const next = games.place(game, cell, digit, settings.cleanNotes && !isMarkedWrong);
  const isDone = games.remaining(next, digit) === 0;
  return finish(
    { ...session, held: isDone && session.held === digit ? null : session.held },
    next,
    isMarkedWrong ? "mistake" : isDone ? "digit-done" : "placed",
  );
}

/** Shows which digits stand in the way instead of silently doing nothing. */
function block(session: Session, digit: Digit, cells: readonly Cell[]): Session {
  const { values } = session.game;
  const inSight = cells.filter((cell) => !values[cell]).flatMap((cell) => PEERS[cell].filter((p) => values[p] === digit));
  return report({ ...session, blockers: [...new Set(inSight)] }, "blocked");
}

const report = (session: Session, kind: GameEvent["kind"]): Session => ({
  ...session,
  event: { kind, id: (session.event?.id ?? 0) + 1 },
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
    return report({ ...stopClock(next, now), selection: [], cursor: null, held: null, touch: null }, "solved");
  }
  // A full board that isn't solved would otherwise leave the player with no idea why.
  if (games.isFull(game) && settings.mistakes !== "instant") return askTip(next);
  return kind ? report(next, kind) : next;
}

// Tips

function askTip(session: Session): Session {
  const tip = findTip(session.game);
  if (!tip) return session;
  const next: Session = { ...session, selection: [], cursor: null, held: null, blockers: [], touch: null };
  return report({ ...next, tip: { tip, stage: "nudge" } }, "tip");
}

function advanceTip(session: Session, settings: Settings, finish: Finish): Session {
  const shown = session.tip;
  if (!shown) return session;
  if (shown.stage === "nudge") {
    const game = { ...session.game, tips: session.game.tips + 1 };
    return report({ ...session, game, tip: { ...shown, stage: "full" } }, "tip");
  }
  const { tip } = shown;
  const placed = tip.kind === "step" ? tip.step.placements[0]?.cell : tip.kind === "reveal" ? tip.answer.cell : undefined;
  const cleared: Session = { ...session, tip: null };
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
    | "plain" | "peer" | "same" | "selected" | "blocker"
    /** The area a tip talks about, the cells of its pattern, and where it says a digit goes. */
    | "tip-area" | "tip-pattern" | "tip-target";
  /** Notes to emphasize because they match the digit in focus. */
  focusNotes: Mask;
  tipKey: Mask;
  tipOther: Mask;
  tipRemoved: Mask;
  /** A digit the tip wants here, drawn as a preview. */
  tipDigit: number;
}

export const plainLook = (digit: number, isGiven: boolean, notes: Mask = 0): CellLook => ({
  digit, isGiven, notes,
  isWrong: false, background: "plain", focusNotes: 0, tipKey: 0, tipOther: 0, tipRemoved: 0, tipDigit: 0,
});

/** The digit to highlight across the board. */
export function focusedDigit({ held, selection, game }: Session): Digit | null {
  return held ?? (selection.length === 1 && game.values[selection[0]] ? game.values[selection[0]] : null);
}

/** The look of all 81 cells. */
export function lookOf(session: Session, settings: Settings): CellLook[] {
  const { game, selection, blockers, tip } = session;
  const marked = new Set(
    settings.mistakes === "instant" ? games.wrongCells(game)
      : settings.mistakes === "conflicts" ? games.conflictingCells(game) : [],
  );
  const looks = CELLS.map((cell): CellLook => ({
    ...plainLook(game.values[cell], games.isGiven(game, cell), games.notesIn(game, cell)),
    isWrong: marked.has(cell),
  }));
  if (tip) return decorateWithTip(looks, tip);

  const focus = focusedDigit(session);
  for (const cell of CELLS) {
    const look = looks[cell];
    if (focus) look.focusNotes = look.notes & bit(focus);
    if (blockers.includes(cell)) look.background = "blocker";
    else if (selection.includes(cell)) look.background = "selected";
    else if (focus && look.digit === focus) look.background = "same";
    else if (settings.highlightPeers && selection.length === 1 && sees(selection[0], cell)) look.background = "peer";
  }
  return looks;
}

/** Adds a tip's colors to the looks, in place. Also used by the guide to draw its examples. */
export function decorateWithTip(looks: CellLook[], { tip, stage }: ShownTip): CellLook[] {
  if (tip.kind === "step") for (const house of tip.step.houses) for (const cell of HOUSES[house]) looks[cell].background = "tip-area";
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
        if (look.tipKey | look.tipOther | look.tipRemoved) look.notes = candidates[cell];
      }
      for (const { cell, digit } of step.placements) Object.assign(looks[cell], { background: "tip-target", tipDigit: digit });
    }
  }
  return looks;
}
