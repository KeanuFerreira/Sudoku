import { bit, cellAt, CELLS, columnOf, DIGITS, has, maskOf, rowOf } from "../engine/grid";
import type { Cell, Digit, Mask, Values } from "../engine/grid";
import { ruledOutByClue } from "../engine/modes/clues";
import { CLASSIC, cluesAt, inLine } from "../engine/rules";
import type { Rules } from "../engine/rules";
import * as games from "./game";
import type { Game } from "./game";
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
  kind: "placed" | "noted" | "erased" | "mistake" | "blocked" | "digit-done" | "tip" | "solved";
  id: number;
}

/** A finger or pointer on the board. */
interface Touch {
  last: Cell;
  /** A tap on the only selected cell lets go of it; a drag that comes back to it does not. */
  letsGo: boolean;
  /** For a touch that began on a digit, what it found, so that holding can take the touch back. Gone once the finger moves. */
  before: (InUse & Pick<Session, "game">) | null;
  /** Holding took back the selection of this cell, so a drag that follows has to select it again. */
  selectAgain: boolean;
  /** Set when a drag paints a note: `on` adds it, otherwise it is removed. */
  paint: { digit: Digit; on: boolean } | null;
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

type InUse = Pick<Session, "selection" | "cursor" | "held">;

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
  | { type: "set-notes-mode"; on: boolean }
  | { type: "erase" | "undo" | "redo" | "fill-notes" | "clear-notes" | "finish" | "restart" }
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
  // Any other action ends a touch still going on, such as a second finger on the keypad during a drag.
  const idle: Session = { ...session, blockers: [], blockedBy: null, shown: null, tip: null, touch: null };

  switch (action.type) {
    case "touch-start":
      return touchStart(idle, action.cell, settings, finish, session.tip?.before);
    case "touch-move":
      return touchMove(session, action.cell, finish);
    case "touch-end":
      return touchEnd(session);
    case "tap":
      return touchEnd(touchStart(idle, action.cell, settings, finish));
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
      return { ...idle, selection: [], cursor: null, held: null };
    case "set-notes-mode":
      return { ...session, shown: null, notesMode: action.on };
    case "erase":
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
    before: game.values[cell] ? { game, selection: inUse.selection, cursor: inUse.cursor, held: inUse.held } : null,
    selectAgain: false,
    paint: null,
    hasPainted: false,
  };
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

function touchMove(session: Session, cell: Cell, finish: Finish): Session {
  const { touch } = session;
  if (!touch || touch.last === cell) return session;
  // A fast finger skips cells, so fill in the line between the two reports.
  const path = line(touch.last, cell);
  const from = touch.selectAgain ? select(session, [touch.last], touch.last) : session;
  const next = { ...from, shown: null, touch: { ...touch, last: cell, letsGo: false, before: null, selectAgain: false } };
  // Starting on a filled cell picked up its digit, but a drag is for the digit that was in hand.
  if (touch.paint) return paint({ ...next, held: touch.paint.digit }, path, finish);
  return next.held === null ? extendSelection(next, path, cell) : next;
}

/** A touch acts at once, before it is known to be a hold. Showing a digit should change nothing, so this takes the touch back. */
function hold(session: Session, idle: Session): Session {
  const { touch } = session;
  if (!touch?.before) return session;
  const { game, ...inUse } = touch.before;
  return {
    ...idle,
    ...inUse,
    // The clock may have been stopped in the meantime, so only the board goes back.
    game: session.game.values === game.values ? session.game : { ...game, elapsed: session.game.elapsed },
    shown: game.values[touch.last],
    touch: { ...touch, letsGo: false, before: null, selectAgain: session.held === null },
  };
}

function touchEnd(session: Session): Session {
  if (!session.touch) return session;
  const next = { ...session, touch: null };
  return session.touch.letsGo ? { ...next, selection: [], cursor: null } : next;
}

function paint(session: Session, cells: Cell[], finish: Finish): Session {
  const touch = session.touch!;
  const { digit, on } = touch.paint!;
  const game = games.setNote(session.game, digit, on, cells, touch.hasPainted);
  if (game === session.game) return session;
  return finish({ ...session, blockers: [], blockedBy: null, touch: { ...touch, hasPainted: true } }, game, "noted");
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
  const { selection, cursor, held } = session;
  // Keys pressed while the tip is open must not end up in a cell that no longer looks selected.
  const next: Session = { ...session, selection: [], cursor: null, held: null, blockers: [], blockedBy: null, shown: null, touch: null };
  return report({ ...next, tip: { tip, stage: "nudge", before: { selection, cursor, held } } }, "tip");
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
}

export const plainLook = (digit: number, isGiven: boolean, notes: Mask = 0): CellLook => ({
  digit, isGiven, notes,
  isWrong: false, background: "plain", focusNotes: 0, tipKey: 0, tipOther: 0, tipRemoved: 0, tipDigit: 0,
});

/** The digit to highlight across the board. */
export function focusedDigit({ held, selection, game }: Session): Digit | null {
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
  if (tip) return decorateWithTip(looks, tip, rules);

  const focus = shown ?? focusedDigit(session);
  for (const cell of CELLS) {
    const look = looks[cell];
    if (focus) look.focusNotes = look.notes & bit(focus);
    if (blockers.includes(cell)) look.background = "blocker";
    // Red ink would be lost on the strong color, so wrong digits get the usual ones.
    else if (shown && look.digit === shown && !look.isWrong) look.background = "shown";
    else if (selection.includes(cell)) look.background = "selected";
    else if (focus && look.digit === focus) look.background = "same";
    else if (!shown && settings.highlightPeers && selection.length === 1 && rules.peers[selection[0]].includes(cell)) look.background = "peer";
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
