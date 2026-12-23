import { makeStep } from "../board";
import type { Board, CellDigit, Finder, Step } from "../board";
import { bit, cellName, DIGITS, digitsIn, sees } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { cageMixes, highest, lowest, narrow, neighborsOf } from "./clues";
import type { Clue, Options } from "./clues";
import type { TwistTechnique } from "./twists";
import type { Mode } from "./modes";
import { aDigit, capitalized, list, spotsIn } from "./words";

/**
 * A digit has only a few spots in a house, and a cell elsewhere sees all of them, so it can't hold that digit.
 * In classic sudoku this is what Pointing and Claiming Digits find; extra houses and knight's moves add more ways to see.
 */
export const sharedView: Finder = (board) => {
  for (const digit of DIGITS) {
    for (let house = 0; house < board.houses.length; house++) {
      const spots = board.cellsFor(digit, house);
      if (spots.length < 2) continue;
      const targets = board.peers[spots[0]].filter(
        (cell) => board.allows(cell, digit) && !spots.includes(cell) && spots.every((spot) => board.sees(cell, spot)),
      );
      if (targets.length) return sharedViewStep(board, digit, house, spots, targets);
    }
  }
  return null;
};

const COUNTING: Partial<Record<Mode, string>> = {
  diagonal: ", counting the diagonals",
  windows: ", counting the windows",
  knight: ", counting the knight's move",
  cages: ", counting the cages",
};

function sharedViewStep(board: Board, digit: Digit, house: House, spots: Cell[], targets: Cell[]): Step {
  const place = board.houseName(house);
  const isPlainView = targets.every((target) => spots.every((spot) => sees(target, spot)));
  const all = (spots.length === 2 ? "both of them" : "all of them") + ((!isPlainView && COUNTING[board.rules.mode]) || "");
  const seen = targets.length === 1
    ? `${capitalized(cellName(targets[0]))} sees ${all}, so it can't be ${digit}.`
    : `The cells with a struck-out ${digit} see ${all}, so they can't hold it.`;
  return makeStep({
    technique: "shared-view",
    eliminations: targets.map((cell) => ({ cell, digit })),
    key: spots.map((cell) => ({ cell, digit })),
    houses: [house],
    nudge: `Look at where ${digit} can go in ${place}, and what those cells see.`,
    explanation: `In ${place}, ${digit} only fits in ${spotsIn(house, spots)}. ${seen}`,
  });
}

/** Digits that a clue's other cells leave no room for. */
export const clueFinder = (kind: Clue["kind"], technique: TwistTechnique): Finder => (board) => {
  for (const clue of board.rules.clues) {
    if (clue.kind !== kind) continue;
    const now = optionsOf(board, clue);
    const next = { ...now };
    if (!narrow(clue, next)) continue;
    const eliminations = clue.cells.flatMap((cell) =>
      digitsIn(now[cell] & ~next[cell]).map((digit): CellDigit => ({ cell, digit })),
    );
    if (!eliminations.length) continue;
    return makeStep({ technique, eliminations, area: clue.cells, ...wordsFor(clue, now, next, eliminations) });
  }
  return null;
};

const optionsOf = (board: Board, clue: Clue): Options =>
  Object.fromEntries(
    clue.cells.map((cell) => [cell, board.values[cell] ? bit(board.values[cell]) : board.candidates[cell]]),
  );

function wordsFor(clue: Clue, now: Options, next: Options, eliminations: readonly CellDigit[]) {
  const [{ cell, digit }] = eliminations;
  switch (clue.kind) {
    case "thermo": {
      const index = clue.cells.indexOf(cell);
      const isTooLow = digit < lowest(next[cell]);
      const other = clue.cells[isTooLow ? index - 1 : index + 1];
      const bound = isTooLow ? lowest(next[other]) : highest(next[other]);
      return {
        nudge: `Follow the thermometer that starts in ${cellName(clue.cells[0])}.`,
        explanation:
          `Digits rise from the bulb. ${capitalized(cellName(other))} is ${isTooLow ? "at least" : "at most"} ${bound}, ` +
          `so ${cellName(cell)} has to be ${isTooLow ? "higher" : "lower"}.` +
          (eliminations.some((other) => other.cell !== cell) ? " The struck-out notes can't be part of any rising line." : ""),
      };
    }
    case "dot": {
      const other = clue.cells.find((c) => c !== cell)!;
      const partners = digitsIn(neighborsOf(bit(digit)));
      return {
        nudge: `Look at the dot between ${list(clue.cells.map(cellName))}.`,
        explanation:
          `The digits beside a dot are one apart. ${capitalized(aDigit(digit))} in ${cellName(cell)} would need ` +
          `${partners.length === 1 ? aDigit(partners[0]) : list(partners, "or")} in ${cellName(other)}, ` +
          "and that isn't possible there." +
          (eliminations.length > 1 ? " The same goes for every struck-out note." : ""),
      };
    }
    case "cage": {
      const mixes = cageMixes(clue.cells, clue.sum, now).map((mix) => digitsIn(mix).join("+"));
      return {
        nudge: `Look at the cage that adds up to ${clue.sum}.`,
        explanation:
          `These ${clue.cells.length} cells add up to ${clue.sum}. ` +
          (mixes.length > 4
            ? "There are several ways to get there, but none with a struck-out note."
            : `With the notes left, only ${list(mixes, "or")} works, and never with a struck-out note.`),
      };
    }
    case "even":
      return { nudge: "Look at the shaded cells.", explanation: "Shaded cells hold even digits only." };
  }
}

export const TWIST_FINDERS: Record<TwistTechnique, Finder> = {
  "shared-view": sharedView,
  thermometer: clueFinder("thermo", "thermometer"),
  dot: clueFinder("dot", "dot"),
  cage: clueFinder("cage", "cage"),
};
