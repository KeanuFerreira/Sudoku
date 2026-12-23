import { makeStep } from "../board";
import type { Finder } from "../board";
import { bit, digitsIn, DIGITS } from "../grid";
import type { House } from "../grid";
import { candidatesIn, findGroup, spotsFor } from "./subsets";
import { allOf, listDigits } from "./words";
import type { Size } from "./words";

const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** Where the houses of each direction start, and what one is called. */
const ROW = { first: 0, name: "row" };
const COLUMN = { first: 9, name: "column" };
const DIRECTIONS = [
  { base: ROW, cover: COLUMN },
  { base: COLUMN, cover: ROW },
];

const fish = (technique: "x-wing" | "swordfish" | "jellyfish", size: Size): Finder => (board) => {
  for (const digit of DIGITS) {
    for (const { base, cover } of DIRECTIONS) {
      const group = findGroup(NINE.map((i) => spotsFor(board, digit, base.first + i)), size);
      if (!group) continue;

      // Bit 0 stands for the first line, just as it stands for digit 1, so the sets read as line numbers.
      const { members: lines, taken: crossings } = group;
      const housesOf = (first: House, numbers: number): House[] => digitsIn(numbers).map((n) => first + n - 1);
      const lineNames = `${base.name}s ${listDigits(lines)}`;
      const houses = housesOf(base.first, lines);
      const crossingCells = housesOf(cover.first, crossings).flatMap((house) =>
        board.houses[house].filter((_, i) => !(lines & (1 << i))),
      );
      return makeStep({
        technique,
        key: candidatesIn(board, houses.flatMap((house) => board.houses[house]), bit(digit)),
        eliminations: candidatesIn(board, crossingCells, bit(digit)),
        houses,
        nudge: `Look at where ${digit} can go in ${lineNames}.`,
        explanation:
          `In ${lineNames}, the only places for ${digit} are in ${cover.name}s ${listDigits(crossings)}. ` +
          `Each of these ${base.name}s needs its own ${digit} in a different ${cover.name}, so they use up ${allOf(size)} ${cover.name}s. ` +
          `That leaves no room for ${digit} anywhere else in those ${cover.name}s.`,
      });
    }
  }
  return null;
};

export const xWing = fish("x-wing", 2);
export const swordfish = fish("swordfish", 3);
export const jellyfish = fish("jellyfish", 4);
