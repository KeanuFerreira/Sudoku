import { Board } from "../engine/board";
import type { CellDigit, Step } from "../engine/board";
import { TECHNIQUES } from "../engine/difficulty";
import { cellName, CELLS, has, maskOf, sizeOf } from "../engine/grid";
import type { Cell, Mask } from "../engine/grid";
import { nextStep } from "../engine/logic";
import { explainTwist } from "../engine/modes/explain";
import { crossedOut, erase, isSolved, notesIn, place, replaceNotes, rulesOf, wrongCells } from "./game";
import type { Game } from "./game";
import { say } from "../language";

/** Help for the position on the board right now. */
export type Tip =
  /** Some digits are wrong; fixing them comes first. */
  | { kind: "mistakes"; cells: Cell[] }
  /** The easiest logical step, and the candidates it was found on. */
  | { kind: "step"; step: Step; candidates: readonly Mask[] }
  /** No known technique applies, so offer one digit outright. */
  | { kind: "reveal"; answer: CellDigit };

/** A tip on screen. It opens as a nudge and gives the move away only when asked. */
export interface ShownTip {
  tip: Tip;
  stage: "nudge" | "full";
}

/**
 * The next thing to do, or null when the game is already solved.
 *
 * The board is worked out afresh from its digits, never from the player's notes: those may be unfinished or
 * wrong, and a tip built on them would explain itself with something that isn't true. Notes only tell which
 * of the steps on the way the player has already taken.
 */
export function findTip(game: Game): Tip | null {
  if (isSolved(game)) return null;
  const wrong = wrongCells(game);
  if (wrong.length) return { kind: "mistakes", cells: wrong };

  const board = Board.from(game.values, undefined, rulesOf(game));
  const known = ruledOut(game);
  for (let step = nextStep(board); step; step = nextStep(board)) {
    const done = step.eliminations.filter(({ cell, digit }) => has(known[cell], digit));
    if (!done.length) return { kind: "step", step: explainTwist(step, board), candidates: board.candidates };
    // Looks again without what is done, so that the words are about what is left.
    for (const { cell, digit } of done) board.eliminate(cell, digit);
  }
  const open = CELLS.filter((cell) => !game.values[cell]);
  const cell = open.reduce((a, b) => (sizeOf(board.candidates[b]) < sizeOf(board.candidates[a]) ? b : a));
  return { kind: "reveal", answer: { cell, digit: game.solution[cell] } };
}

/** What the player has crossed out in each cell. Ignored where that includes the right digit, as it was a slip. */
const ruledOut = (game: Game): Mask[] =>
  crossedOut(game).map((mask, cell) => (has(mask, game.solution[cell]) ? 0 : mask));

/** Performs the tip on the game. */
export function applyTip(game: Game, tip: Tip, cleanNotes: boolean): Game {
  switch (tip.kind) {
    case "mistakes":
      return erase(game, tip.cells, [], cleanNotes);
    case "reveal":
      return place(game, tip.answer.cell, tip.answer.digit, cleanNotes);
    case "step": {
      const [placement] = tip.step.placements;
      if (placement) return place(game, placement.cell, placement.digit, cleanNotes);
      return crossOut(game, tip.step.eliminations, tip.candidates);
    }
  }
}

/** Crosses out notes. Digits that weren't noted yet are first written down, so that they count as crossed out too. */
function crossOut(game: Game, targets: readonly CellDigit[], candidates: readonly Mask[]): Game {
  const slips = crossedOut(game);
  const before = new Map<Cell, Mask>();
  const after = new Map<Cell, Mask>();
  for (const cell of new Set(targets.map((target) => target.cell))) {
    const out = maskOf(targets.filter((target) => target.cell === cell).map(({ digit }) => digit));
    // Unfinished notes stay as the player wants them. Empty and wrong ones are replaced by all that is possible.
    const isUsable = (notesIn(game, cell) & ~out) !== 0 && !has(slips[cell], game.solution[cell]);
    const notes = isUsable ? notesIn(game, cell) : candidates[cell];
    before.set(cell, notes | out);
    after.set(cell, notes & ~out);
  }
  const noted = replaceNotes(game, before);
  return replaceNotes(noted, after, noted !== game);
}

/** The words for a tip at its current stage. `action` labels the button that moves it on. */
export function describeTip({ tip, stage }: ShownTip): { title: string; message: string; action: string } {
  const isNudge = stage === "nudge";
  switch (tip.kind) {
    case "mistakes": {
      const one = tip.cells.length === 1;
      return {
        title: say("Something doesn't fit", "Etwas passt nicht"),
        message: say(
          isNudge
          ? one ? "One digit on the board is wrong." : `${tip.cells.length} digits on the board are wrong.`
          : one ? "This digit is wrong. Clear it to carry on." : "These digits are wrong. Clear them to carry on.",
          isNudge
          ? one ? "Eine Ziffer auf dem Brett ist falsch." : `${tip.cells.length} Ziffern auf dem Brett sind falsch.`
          : one ? "Diese Ziffer ist falsch. Lösch sie, um weiterzuspielen." : "Diese Ziffern sind falsch. Lösch sie, um weiterzuspielen.",
        ),
        action: say(isNudge ? "Show where" : one ? "Clear it" : "Clear them", isNudge ? "Zeig mir, wo" : "Löschen"),
      };
    }
    case "reveal":
      return {
        title: say("A tricky spot", "Eine knifflige Stelle"),
        message: isNudge
          ? say(
            "None of the methods in the guide helps here. You can reveal one digit to get going again.",
            "Keine Technik aus der Anleitung hilft hier. Du kannst eine Ziffer aufdecken, damit es weitergeht.",
          )
          : say(
            `The ${tip.answer.digit} goes in ${cellName(tip.answer.cell)}.`,
            `Die ${tip.answer.digit} gehört in ${cellName(tip.answer.cell)}.`,
          ),
        action: isNudge ? say("Reveal a digit", "Ziffer aufdecken") : say(
          `Place the ${tip.answer.digit}`,
          `${tip.answer.digit} eintragen`,
        ),
      };
    case "step": {
      const { step } = tip;
      const count = step.eliminations.length;
      return {
        title: TECHNIQUES[step.technique].name,
        message: isNudge ? step.nudge : step.explanation,
        action: isNudge
          ? say("Show me", "Zeig es mir")
          : step.placements.length
            ? say(`Place the ${step.placements[0].digit}`, `${step.placements[0].digit} eintragen`)
            : say(`Remove ${count} note${count === 1 ? "" : "s"}`, `${count} ${count === 1 ? "Notiz" : "Notizen"} streichen`),
      };
    }
  }
}
