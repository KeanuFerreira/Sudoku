import { makeStep } from "../board";
import type { Finder } from "../board";
import { bit, digitsIn } from "../grid";
import type { Cell, House, Mask } from "../grid";
import { perRules } from "../rules";
import type { Rules } from "../rules";
import { candidatesIn } from "./subsets";
import { capitalize } from "./words";
import { say } from "../../language";

/** Two houses that share some cells. A digit confined to those cells in `home` is ruled out in the rest of `away`. */
interface Overlap {
  home: House;
  away: House;
  shared: Cell[];
  restOfHome: Cell[];
  restOfAway: Cell[];
}

const LINES: House[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const BOXES: House[] = [18, 19, 20, 21, 22, 23, 24, 25, 26];

const overlapsOf = ({ houses }: Rules, homes: House[], aways: House[]): Overlap[] =>
  homes
    .flatMap((home) => aways.map((away) => {
      const isShared = (cell: Cell) => houses[home].includes(cell) && houses[away].includes(cell);
      return {
        home,
        away,
        shared: houses[home].filter(isShared),
        restOfHome: houses[home].filter((cell) => !isShared(cell)),
        restOfAway: houses[away].filter((cell) => !isShared(cell)),
      };
    }))
    .filter(({ shared }) => shared.length > 1);

const locked = (technique: "pointing" | "claiming", overlapsIn: (rules: Rules) => readonly Overlap[]): Finder => (board) => {
  const { candidates, houseName, inHouse } = board;
  const unionOf = (cells: Cell[]) => {
    let union: Mask = 0;
    for (const cell of cells) union |= candidates[cell];
    return union;
  };

  for (const { home, away, shared, restOfHome, restOfAway } of overlapsIn(board.rules)) {
    let once: Mask = 0;
    let twice: Mask = 0;
    for (const cell of shared) {
      twice |= once & candidates[cell];
      once |= candidates[cell];
    }
    // A digit with a single spot is a hidden single, so at least two of the cells must have it.
    const digits = twice && twice & ~unionOf(restOfHome) & unionOf(restOfAway);
    if (!digits) continue;

    const [digit] = digitsIn(digits);
    return makeStep({
      technique,
      key: candidatesIn(board, shared, bit(digit)),
      eliminations: candidatesIn(board, restOfAway, bit(digit)),
      // Only where to look: shading both houses would give the answer away during the nudge.
      houses: [home],
      nudge: say(
        `Look at where ${digit} can go in ${houseName(home)}.`,
        `Sieh dir an, wo die ${digit} ${inHouse(home)} hinpasst.`,
      ),
      explanation:
        say(
          `In ${houseName(home)}, the only places for ${digit} are the yellow notes, and they are all in ${houseName(away)}. ` +
          `One of them has to be right, so ${digit} can't go anywhere else in ${houseName(away)}.`,
          `${capitalize(inHouse(home))} hat die ${digit} nur bei den gelben Notizen Platz, und die liegen alle ${inHouse(away)}. ` +
          `Eine davon muss stimmen, also passt die ${digit} ${inHouse(away)} nirgendwo sonst hin.`,
        ),
    });
  }
  return null;
};

export const pointing = locked("pointing", perRules((rules) => overlapsOf(rules, BOXES, LINES)));
export const claiming = locked("claiming", perRules((rules) => overlapsOf(rules, LINES, BOXES)));
