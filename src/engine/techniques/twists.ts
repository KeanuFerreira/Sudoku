import { makeStep } from "../board";
import type { Board, CellDigit, Finder } from "../board";
import type { Technique } from "../difficulty";
import { ALL_DIGITS, bit, cellName, DIGITS } from "../grid";
import { cageMixes, highest, lowest, narrow, neighborsOf } from "../modes/clues";
import type { Clue, Options } from "../modes/clues";
import { boxesFirst } from "../rules";
import { notesOf, notesSeeing } from "./patterns";
import { candidatesIn } from "./subsets";
import { capitalize, listDigits, listOf } from "./words";

/**
 * A cell sees every spot left for a digit in some house, so it can't hold that digit itself. In classic sudoku
 * Pointing and Claiming Digits find all of these. Knight's moves, extra houses and cages add more ways to see.
 */
export const sharedView: Finder = (board) => {
  const { inHouse, rules } = board;
  for (const digit of DIGITS) {
    for (const house of boxesFirst(rules)) {
      const spots = board.cellsFor(digit, house);
      if (spots.length < 2) continue;
      const eliminations = notesSeeing(board, digit, spots);
      if (!eliminations.length) continue;
      return makeStep({
        technique: "shared-view",
        eliminations,
        key: notesOf(digit, spots),
        houses: [house],
        nudge: `Look at where ${digit} can go ${inHouse(house)}, and at what those cells see.`,
        explanation:
          `${capitalize(inHouse(house))}, the only places for ${digit} are the yellow notes. One of them has to be right, ` +
          `so any cell that sees ${spots.length === 2 ? "both" : "them all"} can't be ${digit}.`,
      });
    }
  }
  return null;
};

type ClueOf<Kind extends Clue["kind"]> = Extract<Clue, { kind: Kind }>;
/** `now` and `next` are the notes in the clue's cells before and after the step, `first` a note that goes. */
type Describe<Kind extends Clue["kind"]> = (
  clue: ClueOf<Kind>, now: Options, next: Options, first: CellDigit,
) => { nudge: string; explanation: string; rest: string };

/** Finds digits that a clue's other cells leave no room for. */
const clueFinder = <Kind extends Clue["kind"]>(kind: Kind, technique: Technique, describe: Describe<Kind>): Finder => {
  const isRightKind = (clue: Clue): clue is ClueOf<Kind> => clue.kind === kind;
  return (board) => {
    for (const clue of board.rules.clues.filter(isRightKind)) {
      const now = optionsOf(board, clue);
      const next = { ...now };
      if (!narrow(clue, next)) continue;
      const eliminations = clue.cells.flatMap((cell) => candidatesIn(board, [cell], ALL_DIGITS & ~next[cell]));
      if (!eliminations.length) continue;
      const { nudge, explanation, rest } = describe(clue, now, next, eliminations[0]);
      return makeStep({
        technique, eliminations, nudge, area: [...clue.cells],
        explanation: eliminations.length > 1 && rest ? `${explanation} ${rest}` : explanation,
      });
    }
    return null;
  };
};

const optionsOf = ({ values, candidates }: Board, { cells }: Clue): Options =>
  Object.fromEntries(cells.map((cell) => [cell, values[cell] ? bit(values[cell]) : candidates[cell]]));

export const thermometer = clueFinder("thermo", "thermometer", ({ cells }, _, next, { cell, digit }) => {
  const isTooLow = digit < lowest(next[cell]);
  const other = cells[cells.indexOf(cell) + (isTooLow ? -1 : 1)];
  return {
    nudge: `Follow the thermometer that starts in ${cellName(cells[0])}.`,
    explanation:
      `Digits rise from the bulb. ${capitalize(cellName(other))} is ` +
      (isTooLow
        ? `at least ${lowest(next[other])}, so ${cellName(cell)} has to be higher.`
        : `at most ${highest(next[other])}, so ${cellName(cell)} has to be lower.`),
    rest: "The other crossed-out notes don't fit either.",
  };
});

export const dot = clueFinder("dot", "dot", ({ cells }, _now, _next, { cell, digit }) => ({
  nudge: `Look at the dot between ${listOf(cells.map(cellName))}.`,
  explanation:
    `The digits beside a dot are one apart. If ${cellName(cell)} were ${digit}, the cell across the dot ` +
    `would have to be ${listDigits(neighborsOf(bit(digit)), "or")}, which it can't be.`,
  rest: "The other crossed-out notes don't fit either.",
}));

export const cage = clueFinder("cage", "cage", ({ cells, sum }, now) => {
  const mixes = cageMixes(cells, sum, now).map((mix) => listDigits(mix)).sort();
  return {
    nudge: `Look at the cage that adds up to ${sum}.`,
    explanation:
      `These ${cells.length} cells add up to ${sum}. ` +
      (mixes.length > 3
        ? "There are several ways to get there, but none with a crossed-out note."
        : `With the notes left, that only works with ${mixes.join(", or with ")}. The crossed-out notes don't fit.`),
    rest: "",
  };
});
