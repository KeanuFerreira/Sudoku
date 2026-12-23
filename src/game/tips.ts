import { Board } from "../engine/board";
import type { CellDigit, Step } from "../engine/board";
import { TECHNIQUES } from "../engine/difficulty";
import { bit, cellName, CELLS, has, sizeOf } from "../engine/grid";
import type { Cell, Digit, Mask } from "../engine/grid";
import { nextStep } from "../engine/logic";
import { explainTwist } from "../engine/modes/explain";
import { erase, isSolved, notesIn, place, replaceNotes, rulesOf, wrongCells } from "./game";
import type { Game } from "./game";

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
  for (let step = nextStep(board); step; step = nextStep(board)) {
    const eliminations = step.eliminations.filter(({ cell, digit }) => !hasRuledOut(game, cell, digit));
    if (step.placements.length || eliminations.length) {
      return { kind: "step", step: explainTwist({ ...step, eliminations }, board), candidates: board.candidates };
    }
    board.apply(step);
  }
  const open = CELLS.filter((cell) => !game.values[cell]);
  const cell = open.reduce((a, b) => (sizeOf(board.candidates[b]) < sizeOf(board.candidates[a]) ? b : a));
  return { kind: "reveal", answer: { cell, digit: game.solution[cell] } };
}

/** Notes without the right digit are unfinished or a slip, so what they leave out means nothing. */
const areTrusted = (game: Game, cell: Cell) => has(notesIn(game, cell), game.solution[cell]);
const hasRuledOut = (game: Game, cell: Cell, digit: Digit) =>
  areTrusted(game, cell) && !has(notesIn(game, cell), digit);

/** Performs the tip on the game. */
export function applyTip(game: Game, tip: Tip, cleanNotes: boolean): Game {
  switch (tip.kind) {
    case "mistakes":
      return erase(game, tip.cells);
    case "reveal":
      return place(game, tip.answer.cell, tip.answer.digit, cleanNotes);
    case "step": {
      const [placement] = tip.step.placements;
      if (placement) return place(game, placement.cell, placement.digit, cleanNotes);
      const notes = new Map<Cell, Mask>();
      for (const { cell, digit } of tip.step.eliminations) {
        const before = areTrusted(game, cell) ? notesIn(game, cell) : tip.candidates[cell];
        notes.set(cell, (notes.get(cell) ?? before) & ~bit(digit));
      }
      return replaceNotes(game, notes);
    }
  }
}

/** The words for a tip at its current stage. `action` labels the button that moves it on. */
export function describeTip({ tip, stage }: ShownTip): { title: string; message: string; action: string } {
  const isNudge = stage === "nudge";
  switch (tip.kind) {
    case "mistakes": {
      const one = tip.cells.length === 1;
      return {
        title: "Something doesn't fit",
        message: isNudge
          ? one ? "One digit on the board is wrong." : `${tip.cells.length} digits on the board are wrong.`
          : one ? "This digit is wrong. Clear it to carry on." : "These digits are wrong. Clear them to carry on.",
        action: isNudge ? "Show where" : one ? "Clear it" : "Clear them",
      };
    }
    case "reveal":
      return {
        title: "A tricky spot",
        message: isNudge
          ? "None of the methods in the guide helps here. You can reveal one digit to get going again."
          : `The ${tip.answer.digit} goes in ${cellName(tip.answer.cell)}.`,
        action: isNudge ? "Reveal a digit" : `Place the ${tip.answer.digit}`,
      };
    case "step": {
      const { step } = tip;
      const count = step.eliminations.length;
      return {
        title: TECHNIQUES[step.technique].name,
        message: isNudge ? step.nudge : step.explanation,
        action: isNudge
          ? "Show me"
          : step.placements.length ? `Place the ${step.placements[0].digit}` : `Remove ${count} note${count === 1 ? "" : "s"}`,
      };
    }
  }
}
