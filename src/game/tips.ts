import { Board } from "../engine/board";
import type { CellDigit, Step } from "../engine/board";
import { ALL_DIGITS, bit, cellName, CELLS, has, sizeOf } from "../engine/grid";
import type { Cell, Mask } from "../engine/grid";
import { FINDERS, nextStep } from "../engine/logic";
import { techniqueInfo } from "../engine/modes/twists";
import { erase, isSolved, notesIn, place, replaceNotes, wrongCells } from "./game";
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

/** Null when the game is already solved. */
export function findTip(game: Game): Tip | null {
  if (isSolved(game)) return null;
  const wrong = wrongCells(game);
  if (wrong.length) return { kind: "mistakes", cells: wrong };

  // Digits the rules alone can prove come before anything that leans on the player's notes.
  const plain = Board.from(game.values);
  for (const technique of ["full-house", "hidden-single", "naked-single"] as const) {
    const step = FINDERS[technique](plain);
    if (step) return { kind: "step", step, candidates: plain.candidates };
  }
  const board = Board.from(game.values, CELLS.map((cell) => trustedNotes(game, cell)));
  const step = nextStep(board);
  if (step) return { kind: "step", step, candidates: board.candidates };

  const open = CELLS.filter((cell) => !game.values[cell]);
  const cell = open.reduce((a, b) => (sizeOf(board.candidates[b]) < sizeOf(board.candidates[a]) ? b : a));
  return { kind: "reveal", answer: { cell, digit: game.solution[cell] } };
}

/**
 * A player who has narrowed down a cell's notes keeps that progress. Notes that leave out the right digit
 * (unfinished, or a slip) say nothing reliable, so tips ignore them.
 */
function trustedNotes(game: Game, cell: Cell): Mask {
  const notes = notesIn(game, cell);
  return has(notes, game.solution[cell]) ? notes : ALL_DIGITS;
}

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
        notes.set(cell, (notes.get(cell) ?? tip.candidates[cell]) & ~bit(digit));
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
        title: techniqueInfo(step.technique).name,
        message: isNudge ? step.nudge : step.explanation,
        action: isNudge
          ? "Show me"
          : step.placements.length ? `Place the ${step.placements[0].digit}` : `Remove ${count} note${count === 1 ? "" : "s"}`,
      };
    }
  }
}
