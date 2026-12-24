import { cellName, CELLS, has } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { MODE_INFO } from "../../engine/modes/modes";
import { aDigit, capitalize } from "../../engine/techniques/words";
import { canFinish, conflictingCells, isGiven, isSolved, notesIn, rulesOf, wrongCells } from "../../game/game";
import type { Game } from "../../game/game";
import { digitsLeft, focusedDigit } from "../../game/session";
import type { Session, Settings } from "../../game/session";
import { COLOR_NAMES } from "../board/colors";

const HINTS = [
  "Tap a cell, or pick a digit first.",
  "Drag across cells to note them together.",
  "Hold a digit to see where it is.",
  "With Notes on, pick a digit, then drag.",
];

/** Why the twist of a game mode ruled out a note. */
function twistReason(session: Session) {
  switch (session.game.puzzle.mode) {
    case "diagonal": return `${blockerIs(session)} on the same diagonal.`;
    case "windows": return `${blockerIs(session)} in the same window.`;
    case "knight": return `${blockerIs(session)} a knight's move away.`;
    case "even": return "Shaded cells take even digits only.";
    case "thermo": return "That digit doesn't rise from the bulb.";
    case "dots": return "Digits joined by a dot are one apart.";
    default: return "That digit doesn't fit in this cage.";
  }
}
/** "A 5 is already" */
const blockerIs = ({ game, blockers }: Session) => `${capitalize(aDigit(game.values[blockers[0]]))} is already`;

/** One line that says what the next touch will do, so that no gesture has to be learned by accident. */
export function statusOf(session: Session, settings: Settings): string {
  const { game, selection, held, notesMode, colorMode, blockedBy, shown } = session;
  const { mode = "classic" } = game.puzzle;
  if (isSolved(game)) return "Solved.";
  if (blockedBy === "twist") return twistReason(session);
  if (blockedBy === "line") {
    const whose = selection.length > 1 ? "their" : "its";
    return `${blockerIs(session)} in ${whose} row, column or box.`;
  }
  if (shown !== null) {
    const isAnywhere = CELLS.some((cell) => game.values[cell] === shown || has(notesIn(game, cell), shown));
    return isAnywhere ? `Showing every ${shown} and every note of ${shown}.` : `No ${shown} on the board or in the notes yet.`;
  }
  if (colorMode) {
    if (selection.length > 1) return `${selection.length} cells selected. Pick a color for them.`;
    if (selection.length && !focusedDigit(session)) return "Pick a color for this cell, or tap others.";
    return game.colors.some(Boolean) ? "Tap to color a cell, again to clear it." : "Tap or drag over cells to color them.";
  }
  if (held !== null) {
    if (!digitsLeft(game, held, settings)) return `Every ${held} is on the board.`;
    return notesMode ? `Tap or drag over cells to note ${held}.` : `${held} in hand. Tap cells to place it.`;
  }
  if (selection.length > 1) return `${selection.length} cells selected. Digits go in as notes.`;
  if (selection.length === 1) return statusOfCell(session, settings, selection[0]);
  if (settings.offerFinish && canFinish(game)) return "The notes settle the rest. Finish fills it in.";
  const hints = mode === "classic" ? HINTS : [MODE_INFO[mode].rule, ...HINTS];
  return hints[game.undoable.length % hints.length];
}

/** What the color pen has just done. For screen readers, which don't always read a cell again when its color changes. */
export function newsOf({ event, game }: Session): string | null {
  if (!event?.colored.length) return null;
  const [first, ...others] = event.colored;
  const cells = others.length ? `${others.length + 1} cells including ${cellName(first)}` : capitalize(cellName(first));
  // Undo can bring back several colors at once.
  const colors = new Set(event.colored.map((cell) => COLOR_NAMES[game.colors[cell]] || "no color"));
  return `${cells}: ${[...colors].join(", ")}.`;
}

function statusOfCell({ game, notesMode }: Session, settings: Settings, cell: number) {
  const digit = game.values[cell];
  if (isGiven(game, cell)) return `This ${digit} is printed, so it stays.`;
  // Says in words what the red ink says.
  const problem =
    settings.mistakes === "instant" && wrongCells(game).includes(cell) ? "is wrong"
    : settings.mistakes === "conflicts" && conflictingCells(game).includes(cell) ? (isRepeated(game, cell) ? "repeats" : "doesn't fit")
    : null;
  if (digit && problem) return `This ${digit} ${problem}. ${notesMode ? "Erase it to write notes here." : "Press it again to take it off."}`;
  if (digit) return notesMode ? "Erase this digit to write notes here." : `Press ${digit} again to take it off.`;
  return notesMode ? "Press digits to note them. Hold to see all." : "Press a digit to place it. Hold to see all.";
}

/** A digit can also break the rule of a mode without being repeated. */
const isRepeated = (game: Game, cell: Cell) =>
  rulesOf(game).peers[cell].some((peer) => game.values[peer] === game.values[cell]);
