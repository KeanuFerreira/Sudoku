import { makeStep } from "../board";
import type { Finder } from "../board";
import { bit, digitsIn, HOUSES, houseName } from "../grid";
import type { Cell, House, Mask } from "../grid";
import { candidatesIn } from "./subsets";

/** Two houses that share three cells. A digit confined to those cells in `home` is ruled out in the rest of `away`. */
interface Overlap {
  home: House;
  away: House;
  shared: Cell[];
  restOfHome: Cell[];
  restOfAway: Cell[];
}

const LINES: House[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const BOXES: House[] = [18, 19, 20, 21, 22, 23, 24, 25, 26];

const overlapsOf = (homes: House[], aways: House[]): Overlap[] =>
  homes
    .flatMap((home) => aways.map((away) => {
      const isShared = (cell: Cell) => HOUSES[home].includes(cell) && HOUSES[away].includes(cell);
      return {
        home,
        away,
        shared: HOUSES[home].filter(isShared),
        restOfHome: HOUSES[home].filter((cell) => !isShared(cell)),
        restOfAway: HOUSES[away].filter((cell) => !isShared(cell)),
      };
    }))
    .filter(({ shared }) => shared.length);

const locked = (technique: "pointing" | "claiming", overlaps: readonly Overlap[]): Finder => (board) => {
  const { candidates } = board;
  const unionOf = (cells: Cell[]) => {
    let union: Mask = 0;
    for (const cell of cells) union |= candidates[cell];
    return union;
  };

  for (const { home, away, shared, restOfHome, restOfAway } of overlaps) {
    const [a, b, c] = [candidates[shared[0]], candidates[shared[1]], candidates[shared[2]]];
    // A digit with a single spot is a hidden single, so at least two of the cells must have it.
    const digits = ((a & b) | (a & c) | (b & c)) & ~unionOf(restOfHome) & unionOf(restOfAway);
    if (!digits) continue;

    const [digit] = digitsIn(digits);
    return makeStep({
      technique,
      key: candidatesIn(board, shared, bit(digit)),
      eliminations: candidatesIn(board, restOfAway, bit(digit)),
      // Only where to look: shading both houses would give the answer away during the nudge.
      houses: [home],
      nudge: `Look at where ${digit} can go in ${houseName(home)}.`,
      explanation:
        `In ${houseName(home)}, the only places for ${digit} are the yellow notes, and they are all in ${houseName(away)}. ` +
        `One of them has to be right, so ${digit} cannot go anywhere else in ${houseName(away)}.`,
    });
  }
  return null;
};

export const pointing = locked("pointing", overlapsOf(BOXES, LINES));
export const claiming = locked("claiming", overlapsOf(LINES, BOXES));
