import { CELLS, has } from "../../engine/grid";
import { aDigit, capitalize } from "../../engine/techniques/words";
import { conflictingCells, isGiven, isSolved, notesIn, wrongCells } from "../../game/game";
import { digitsLeft } from "../../game/session";
import type { Session, Settings } from "../../game/session";

const HINTS = [
  "Tap a cell, or pick a digit first.",
  "Drag across cells to note them together.",
  "Hold a digit to see where it is.",
  "With Notes on, pick a digit, then drag.",
];

/** One line that says what the next touch will do, so that no gesture has to be learned by accident. */
export function statusOf(session: Session, settings: Settings): string {
  const { game, selection, held, notesMode, blockers, shown } = session;
  if (isSolved(game)) return "Solved.";
  if (blockers.length) {
    const whose = selection.length > 1 ? "their" : "its";
    return `${capitalize(aDigit(game.values[blockers[0]]))} is already in ${whose} row, column or box.`;
  }
  if (shown !== null) {
    const isAnywhere = CELLS.some((cell) => game.values[cell] === shown || has(notesIn(game, cell), shown));
    return isAnywhere ? `Showing every ${shown} and every note of ${shown}.` : `No ${shown} on the board or in the notes yet.`;
  }
  if (held !== null) {
    if (!digitsLeft(game, held, settings)) return `Every ${held} is on the board.`;
    return notesMode ? `Tap or drag over cells to note ${held}.` : `${held} in hand. Tap cells to place it.`;
  }
  if (selection.length > 1) return `${selection.length} cells selected. Digits go in as notes.`;
  if (selection.length === 1) return statusOfCell(session, settings, selection[0]);
  return HINTS[game.undoable.length % HINTS.length];
}

function statusOfCell({ game, notesMode }: Session, settings: Settings, cell: number) {
  const digit = game.values[cell];
  if (isGiven(game, cell)) return `This ${digit} is printed, so it stays.`;
  // Says in words what the red ink says.
  const problem =
    settings.mistakes === "instant" && wrongCells(game).includes(cell) ? "is wrong"
    : settings.mistakes === "conflicts" && conflictingCells(game).includes(cell) ? "repeats"
    : null;
  if (digit && problem) return `This ${digit} ${problem}. ${notesMode ? "Erase it to write notes here." : "Press it again to take it off."}`;
  if (digit) return notesMode ? "Erase this digit to write notes here." : `Press ${digit} again to take it off.`;
  return notesMode ? "Press digits to note them. Hold to see all." : "Press a digit to place it. Hold to see all.";
}
