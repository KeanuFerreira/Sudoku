import { isGiven, isSolved } from "../../game/game";
import { digitsLeft } from "../../game/session";
import type { Session, Settings } from "../../game/session";

const HINTS = [
  "Tap a cell, or pick a digit first.",
  "Drag across cells to note them together.",
  "Hold a digit to write a note without switching.",
  "Pick a digit, then drag to note it in many cells.",
];

/** One line that says what the next touch will do, so that no gesture has to be learned by accident. */
export function statusOf(session: Session, settings: Settings): string {
  const { game, selection, held, notesMode, blockers } = session;
  if (isSolved(game)) return "Solved.";
  if (blockers.length) {
    const cells = selection.length > 1 ? "these cells" : "this cell";
    return `There is already a ${game.values[blockers[0]]} in line with ${cells}.`;
  }
  if (held !== null) {
    if (!digitsLeft(game, held, settings)) return `Every ${held} is on the board.`;
    return notesMode ? `Tap or drag over cells to note ${held}.` : `${held} in hand. Tap cells to place it.`;
  }
  if (selection.length > 1) return `${selection.length} cells selected. Digits go in as notes.`;
  if (selection.length === 1) return statusOfCell(session, selection[0]);
  return HINTS[game.undoable.length % HINTS.length];
}

function statusOfCell({ game, notesMode }: Session, cell: number) {
  const digit = game.values[cell];
  if (isGiven(game, cell)) return `This ${digit} is printed, so it stays.`;
  if (digit) return notesMode ? "Erase this digit to write notes here." : `Press ${digit} again to take it off.`;
  return notesMode ? "Press digits to note them. Hold one to place it." : "Press a digit to place it. Hold it for a note.";
}
