import type { Mode } from "../../engine/modes/modes";
import { MODE_INFO } from "../../engine/modes/modes";
import { isGiven, isSolved } from "../../game/game";
import { digitsLeft } from "../../game/session";
import type { Session, Settings } from "../../game/session";

const HINTS = [
  "Tap a cell, or pick a digit first.",
  "Drag across cells to note them together.",
  "Hold a digit to write a note without switching.",
  "Pick a digit, then drag to note it in many cells.",
];

/** Why the twist of a mode rules out a note. */
const TWIST_REASONS: Partial<Record<Mode, string>> = {
  diagonal: "That digit is already on the same diagonal.",
  windows: "That digit is already in the same window.",
  knight: "That digit is already a knight's move away.",
  even: "Shaded cells take even digits only.",
  thermo: "Digits rise from the bulb, so that one can't go here.",
  dots: "Digits joined by a dot are one apart.",
  cages: "That digit doesn't fit in this cage.",
};

/** One line that says what the next touch will do, so that no gesture has to be learned by accident. */
export function statusOf(session: Session, settings: Settings): string {
  const { game, selection, held, notesMode, blockers, blockedBy } = session;
  const { mode = "classic" } = game.puzzle;
  if (isSolved(game)) return "Solved.";
  if (blockedBy === "twist") return TWIST_REASONS[mode]!;
  if (blockedBy === "line") {
    const cells = selection.length > 1 ? "these cells" : "this cell";
    return `There is already a ${game.values[blockers[0]]} in line with ${cells}.`;
  }
  if (held !== null) {
    if (!digitsLeft(game, held, settings)) return `Every ${held} is on the board.`;
    return notesMode ? `Tap or drag over cells to note ${held}.` : `${held} in hand. Tap cells to place it.`;
  }
  if (selection.length > 1) return `${selection.length} cells selected. Digits go in as notes.`;
  if (selection.length === 1) return statusOfCell(session, selection[0]);
  const hints = mode === "classic" ? HINTS : [MODE_INFO[mode].rule, ...HINTS];
  return hints[game.undoable.length % hints.length];
}

function statusOfCell({ game, notesMode }: Session, cell: number) {
  const digit = game.values[cell];
  if (isGiven(game, cell)) return `This ${digit} is printed, so it stays.`;
  if (digit) return notesMode ? "Erase this digit to write notes here." : `Press ${digit} again to take it off.`;
  return notesMode ? "Press digits to note them. Hold one to place it." : "Press a digit to place it. Hold it for a note.";
}
