import { makeStep } from "../board";
import type { Finder } from "../board";
import { bit, digitsIn, DIGITS } from "../grid";
import type { House } from "../grid";
import { candidatesIn, findGroup, spotsFor } from "./subsets";
import { allOf, listDigits } from "./words";
import type { Size } from "./words";
import { say } from "../../language";

const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
/** Where the houses of each direction start, and what one is called and several are. */
const ROW = { first: 0, name: say("row", "Zeile"), names: say("rows", "Zeilen") };
const COLUMN = { first: 9, name: say("column", "Spalte"), names: say("columns", "Spalten") };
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
      const lineNames = `${base.names} ${listDigits(lines)}`;
      const houses = housesOf(base.first, lines);
      const crossingCells = housesOf(cover.first, crossings).flatMap((house) =>
        board.houses[house].filter((_, i) => !(lines & (1 << i))),
      );
      return makeStep({
        technique,
        key: candidatesIn(board, houses.flatMap((house) => board.houses[house]), bit(digit)),
        eliminations: candidatesIn(board, crossingCells, bit(digit)),
        houses,
        nudge: say(
          `Look at where ${digit} can go in ${lineNames}.`,
          `Sieh dir an, wo die ${digit} in den ${lineNames} hinpasst.`,
        ),
        explanation:
          say(
            `In ${lineNames}, the only places for ${digit} are in ${cover.names} ${listDigits(crossings)}. ` +
            `Each of these ${base.names} needs its own ${digit} in a different ${cover.name}, so they use up ${allOf(size)} ${cover.names}. ` +
            `That leaves no room for ${digit} anywhere else in those ${cover.names}.`,
            `In den ${lineNames} passt die ${digit} nur in die ${cover.names} ${listDigits(crossings)}. ` +
            `Jede dieser ${base.names} braucht ihre eigene ${digit} in einer anderen ${cover.name}, also belegen sie ${allOf(size)} ${cover.names}. ` +
            `Damit ist in diesen ${cover.names} sonst nirgends Platz für die ${digit}.`,
          ),
      });
    }
  }
  return null;
};

export const xWing = fish("x-wing", 2);
export const swordfish = fish("swordfish", 3);
export const jellyfish = fish("jellyfish", 4);
