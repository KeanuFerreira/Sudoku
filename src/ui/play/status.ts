import { cellName, CELLS, has } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { MODE_INFO } from "../../engine/modes/modes";
import { aDigit, capitalize } from "../../engine/techniques/words";
import { canFinish, conflictingCells, isGiven, isSolved, notesIn, rulesOf, wrongCells } from "../../game/game";
import type { Game } from "../../game/game";
import { digitsLeft, focusedDigit } from "../../game/session";
import type { Session, Settings } from "../../game/session";
import { COLOR_WORDS } from "../board/colors";
import { say } from "../../language";

const HINTS = say(
  [
    "Tap a cell, or pick a digit first.",
    "Drag across cells to note them together.",
    "Hold a digit to see where it is.",
    "With Notes on, pick a digit, then drag.",
  ],
  [
    "Tippe ein Feld an oder wähle eine Ziffer.",
    "Zieh über Felder für gemeinsame Notizen.",
    "Halte eine Ziffer, um sie überall zu sehen.",
    "Mit „Notiz“ an: Ziffer wählen, dann ziehen.",
  ],
);

/** Why the twist of a game mode ruled out a note. */
function twistReason(session: Session) {
  switch (session.game.puzzle.mode) {
    case "diagonal": return say(`${blockerIs(session)} on the same diagonal.`, `${blockerIs(session)} auf der Diagonale.`);
    case "windows": return say(`${blockerIs(session)} in the same window.`, `${blockerIs(session)} im selben Fenster.`);
    case "knight": return say(
      `${blockerIs(session)} a knight's move away.`,
      `${blockerIs(session)} einen Springerzug weiter.`,
    );
    case "even": return say("Shaded cells take even digits only.", "In schattierten Feldern steht nur Gerades.");
    case "thermo": return say("That digit doesn't rise from the bulb.", "Diese Ziffer steigt nicht ab der Kugel.");
    case "dots": return say("Digits joined by a dot are one apart.", "Ein Punkt heißt: um eins verschieden.");
    default: return say("That digit doesn't fit in this cage.", "Diese Ziffer passt nicht in diesen Käfig.");
  }
}
/** "A 5 is already" */
const blockerIs = ({ game, blockers }: Session) =>
  `${capitalize(aDigit(game.values[blockers[0]]))} ${say("is already", "steht schon")}`;

/** One line that says what the next touch will do, so that no gesture has to be learned by accident. */
export function statusOf(session: Session, settings: Settings): string {
  const { game, selection, held, notesMode, colorMode, blockedBy, shown } = session;
  const { mode = "classic" } = game.puzzle;
  if (isSolved(game)) return say("Solved.", "Gelöst.");
  if (blockedBy === "twist") return twistReason(session);
  if (blockedBy === "line") {
    return `${blockerIs(session)} ${say(
      `in ${selection.length > 1 ? "their" : "its"} row, column or box.`,
      "in Zeile, Spalte oder Block.",
    )}`;
  }
  if (shown !== null) {
    const isAnywhere = CELLS.some((cell) => game.values[cell] === shown || has(notesIn(game, cell), shown));
    return isAnywhere
      ? say(`Showing every ${shown} and every note of ${shown}.`, `Zeigt jede ${shown} und jede Notiz mit ${shown}.`)
      : say(`No ${shown} on the board or in the notes yet.`, `Noch keine ${shown} auf dem Brett oder notiert.`);
  }
  if (colorMode) {
    if (selection.length > 1) return say(
      `${selection.length} cells selected. Pick a color for them.`,
      `${selection.length} Felder gewählt. Wähle eine Farbe dafür.`,
    );
    if (selection.length && !focusedDigit(session)) return say(
      "Pick a color for this cell, or tap others.",
      "Wähle eine Farbe oder tippe andere an.",
    );
    return game.colors.some(Boolean)
      ? say("Tap to color a cell, again to clear it.", "Tippen färbt ein Feld, nochmal löscht es.")
      : say("Tap or drag over cells to color them.", "Tippe oder zieh über Felder zum Färben.");
  }
  if (held !== null) {
    if (!digitsLeft(game, held, settings)) return say(`Every ${held} is on the board.`, `Jede ${held} steht auf dem Brett.`);
    return notesMode
      ? say(`Tap or drag over cells to note ${held}.`, `Tippe oder zieh, um ${held} zu notieren.`)
      : say(`${held} in hand. Tap cells to place it.`, `${held} gewählt. Trag sie durch Tippen ein.`);
  }
  if (selection.length > 1) return say(
    `${selection.length} cells selected. Digits go in as notes.`,
    `${selection.length} Felder gewählt. Ziffern werden Notizen.`,
  );
  if (selection.length === 1) return statusOfCell(session, settings, selection[0]);
  if (settings.offerFinish && canFinish(game)) return say(
    "The notes settle the rest. Finish fills it in.",
    "Der Rest steht fest. Ausfüllen trägt ihn ein.",
  );
  const hints = mode === "classic" ? HINTS : [MODE_INFO[mode].rule, ...HINTS];
  return hints[game.undoable.length % hints.length];
}

/** What the color pen has just done. For screen readers, which don't always read a cell again when its color changes. */
export function newsOf({ event, game }: Session): string | null {
  if (!event?.colored.length) return null;
  const [first, ...others] = event.colored;
  const cells = others.length ? say(
    `${others.length + 1} cells including ${cellName(first)}`,
    `${others.length + 1} Felder, darunter ${cellName(first)}`,
  ) : capitalize(cellName(first));
  // Undo can bring back several colors at once.
  const colors = new Set(event.colored.map((cell) => COLOR_WORDS[game.colors[cell]] || say("no color", "keine Farbe")));
  return `${cells}: ${[...colors].join(", ")}.`;
}

function statusOfCell({ game, notesMode }: Session, settings: Settings, cell: number) {
  const digit = game.values[cell];
  if (isGiven(game, cell)) return say(`This ${digit} is printed, so it stays.`, `Diese ${digit} ist gedruckt und bleibt.`);
  // Says in words what the red ink says.
  const problem =
    settings.mistakes === "instant" && wrongCells(game).includes(cell) ? say("is wrong", "ist falsch")
    : settings.mistakes === "conflicts" && conflictingCells(game).includes(cell) ? (isRepeated(game, cell) ? say("repeats", "ist doppelt") : say("doesn't fit", "passt nicht"))
    : null;
  if (digit && problem) {
    return say(
      `This ${digit} ${problem}. ${notesMode ? "Erase it to write notes here." : "Press it again to take it off."}`,
      `Diese ${digit} ${problem}. ${notesMode ? "Zum Notieren löschen." : "Nochmal drücken löscht."}`,
    );
  }
  if (digit) return notesMode
      ? say("Erase this digit to write notes here.", "Lösch diese Ziffer, um hier zu notieren.")
      : say(`Press ${digit} again to take it off.`, `Drück nochmal ${digit}, um sie zu löschen.`);
  return notesMode
    ? say("Press digits to note them. Hold to see all.", "Ziffer drücken notiert sie, halten zeigt alle.")
    : say("Press a digit to place it. Hold to see all.", "Ziffer drücken trägt ein, halten zeigt alle.");
}

/** A digit can also break the rule of a mode without being repeated. */
const isRepeated = (game: Game, cell: Cell) =>
  rulesOf(game).peers[cell].some((peer) => game.values[peer] === game.values[cell]);
