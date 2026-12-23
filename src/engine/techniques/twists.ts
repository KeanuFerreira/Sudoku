import { makeStep } from "../board";
import type { Board, CellDigit, Finder } from "../board";
import type { Technique } from "../difficulty";
import { ALL_DIGITS, bit, cellName, DIGITS, digitsIn, has } from "../grid";
import type { Cell } from "../grid";
import { cageMixes, highest, lowest, narrow, neighborsOf, sumCell } from "../modes/clues";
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
/** `now` and `next` are the notes in the clue's cells before and after the step. */
type Describe<Kind extends Clue["kind"]> = (
  clue: ClueOf<Kind>, eliminations: readonly CellDigit[], now: Options, next: Options,
) => { nudge: string; explanation: string };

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
      return makeStep({ technique, eliminations, area: [...clue.cells], ...describe(clue, eliminations, now, next) });
    }
    return null;
  };
};

const optionsOf = ({ values, candidates }: Board, { cells }: Clue): Options =>
  Object.fromEntries(cells.map((cell) => [cell, values[cell] ? bit(values[cell]) : candidates[cell]]));

/** Follows an explanation that leaves out `count` of the crossed-out notes. */
const andTheRest = (count: number) =>
  count ? ` The other crossed-out ${count > 1 ? "notes don't" : "note doesn't"} fit either.` : "";

export const thermometer = clueFinder("thermo", "thermometer", ({ cells }, eliminations, _, next) => {
  // One limit leads to the next, so this starts with the one that the notes show: the lowest digits go from the bulb
  // on, the highest from the other end back.
  const tooLow = eliminations.find(({ cell, digit }) => digit < lowest(next[cell]));
  const { cell } = tooLow ?? eliminations[eliminations.length - 1];
  const other = cells[cells.indexOf(cell) + (tooLow ? -1 : 1)];
  const limit = tooLow ? lowest(next[other]) : highest(next[other]);
  const isExplained = (out: CellDigit) => out.cell === cell && (tooLow ? out.digit <= limit : out.digit >= limit);
  return {
    nudge: `Follow the thermometer that starts in ${cellName(cells[0])}.`,
    explanation:
      `Digits rise from the bulb. ${capitalize(cellName(other))} is at ${tooLow ? "least" : "most"} ${limit}, ` +
      `so ${cellName(cell)} has to be ${tooLow ? "higher" : "lower"}.` +
      andTheRest(eliminations.filter((out) => !isExplained(out)).length),
  };
});

export const dot = clueFinder("dot", "dot", ({ cells }, eliminations) => {
  const [{ cell, digit }] = eliminations;
  return {
    nudge: `Look at the dot between ${listOf(cells.map(cellName))}.`,
    explanation:
      `The digits beside a dot are one apart. If ${cellName(cell)} were ${digit}, the cell across the dot ` +
      `would have to be ${listDigits(neighborsOf(bit(digit)), "or")}, which it can't be.${andTheRest(eliminations.length - 1)}`,
  };
});

export const cage = clueFinder("cage", "cage", ({ cells, sum }, eliminations, now) => {
  const mixes = cageMixes(cells, sum, now);
  const isInMix = ({ digit }: CellDigit) => mixes.some((mix) => has(mix, digit));
  // A list of what works says it all, unless it is long, or has a crossed-out digit because that fits in another cell.
  const puzzling = mixes.length > 3 ? eliminations[0] : eliminations.find(isInMix);
  return {
    nudge: `Look at the cage that starts in ${cellName(sumCell(cells))}.`,
    explanation:
      `These ${cells.length} cells add up to ${sum} with no repeats. ` +
      (puzzling
        ? whyNotInCage(puzzling, cells, sum, now) + andTheRest(eliminations.length - 1)
        : `With the notes left, that only works with ${mixes.map((mix) => listDigits(mix)).sort().join(", or with ")}. ` +
          `The crossed-out ${eliminations.length > 1 ? "notes don't" : "note doesn't"} fit.`),
  };
});

function whyNotInCage({ cell, digit }: CellDigit, cells: readonly Cell[], sum: number, now: Options) {
  const others = cells.filter((other) => other !== cell);
  const left = sum - digit;
  return `If ${cellName(cell)} were ${digit}, ` + (others.length === 1
    ? `the other cell would have to be ${left}, which it can't be.`
    : `the others would have to add up to ${left}, which they can't${canAddUp(others, left, now) ? " without a repeat" : ""}.`);
}

/** Whether the notes of these cells lead to this sum in any way, even one that repeats a digit. */
const canAddUp = ([cell, ...others]: readonly Cell[], sum: number, now: Options): boolean =>
  cell === undefined ? sum === 0 : digitsIn(now[cell]).some((digit) => canAddUp(others, sum - digit, now));
