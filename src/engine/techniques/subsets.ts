import { makeStep } from "../board";
import type { Board, CellDigit, Finder } from "../board";
import { ALL_DIGITS, bit, digitsIn, DIGITS, sizeOf } from "../grid";
import type { Cell, Digit, House, Mask } from "../grid";
import { boxesFirst } from "../rules";
import { allOf, capitalize, listDigits, numberWord } from "./words";
import type { Size } from "./words";
import { say } from "../../language";

/** `size` rows of a table (`members`) whose options add up to only `size` columns (`taken`). Both are sets of bits. */
export interface Group {
  members: number;
  taken: number;
}

/**
 * Naked subsets, hidden subsets and fish are the same idea on different tables: when some rows have only as many
 * options as there are rows, they use up all of those options, and every other row loses them.
 * Finds the first such group that takes something away from another row.
 */
export function findGroup(options: readonly number[], size: number): Group | null {
  const extend = (from: number, count: number, members: number, taken: number): Group | null => {
    if (count === size) return isUseful(options, members, taken) ? { members, taken } : null;
    for (let row = from; row <= 9 - size + count; row++) {
      const joined = taken | options[row];
      if (sizeOf(options[row]) < 2 || sizeOf(joined) > size) continue;
      const found = extend(row + 1, count + 1, members | (1 << row), joined);
      if (found) return found;
    }
    return null;
  };
  return extend(0, 0, 0, 0);
}

const isUseful = (options: readonly number[], members: number, taken: number) =>
  options.some((columns, row) => !(members & (1 << row)) && columns & taken) && !hasSmallerGroup(options, members);

/** True when some of the members already form a group, which an easier technique covers. */
function hasSmallerGroup(options: readonly number[], members: number) {
  for (let some = (members - 1) & members; some; some = (some - 1) & members) {
    let taken = 0;
    for (let row = 0; row < 9; row++) if (some & (1 << row)) taken |= options[row];
    if (sizeOf(taken) <= sizeOf(some)) return true;
  }
  return false;
}

/** Which cells of a house could hold the digit, as bits in house order. */
export function spotsFor(board: Board, digit: Digit, house: House): number {
  const mask = bit(digit);
  let spots = 0;
  for (let i = 0; i < 9; i++) if (board.candidates[board.houses[house][i]] & mask) spots |= 1 << i;
  return spots;
}

/** The candidates in these cells that belong to a set of digits. */
export const candidatesIn = (board: Board, cells: readonly Cell[], digits: Mask): CellDigit[] =>
  cells.flatMap((cell) => digitsIn(board.candidates[cell] & digits).map((digit) => ({ cell, digit })));

const naked = (technique: "naked-pair" | "naked-triple" | "naked-quad", size: Size): Finder => (board) => {
  for (const house of boxesFirst(board.rules)) {
    const cells = board.houses[house];
    const group = findGroup(cells.map((cell) => board.candidates[cell]), size);
    if (!group) continue;

    const inGroup = (_: Cell, i: number) => (group.members & (1 << i)) !== 0;
    const inPlace = board.inHouse(house);
    return makeStep({
      technique,
      key: candidatesIn(board, cells.filter(inGroup), ALL_DIGITS),
      eliminations: candidatesIn(board, cells.filter((cell, i) => !inGroup(cell, i)), group.taken),
      houses: [house],
      nudge: say(
        `${capitalize(inPlace)}, look for ${numberWord(size)} cells that share just ${numberWord(size)} digits.`,
        `Suche ${inPlace} ${numberWord(size)} Felder, die zusammen nur ${numberWord(size)} Ziffern haben.`,
      ),
      explanation:
        say(
          `${capitalize(inPlace)}, the ${numberWord(size)} cells with yellow notes can only hold ${listDigits(group.taken)}. ` +
          `Between them they use up ${allOf(size)} digits, so no other cell ${inPlace} can have them.`,
          `${capitalize(inPlace)} passen in die ${numberWord(size)} Felder mit gelben Notizen nur ${listDigits(group.taken)}. ` +
          `Zusammen verbrauchen sie ${allOf(size)} Ziffern, also kann kein anderes Feld ${inPlace} sie haben.`,
        ),
    });
  }
  return null;
};

const hidden = (technique: "hidden-pair" | "hidden-triple" | "hidden-quad", size: Size): Finder => (board) => {
  for (const house of boxesFirst(board.rules)) {
    const group = findGroup(DIGITS.map((digit) => spotsFor(board, digit, house)), size);
    if (!group) continue;

    const digits: Mask = group.members;
    const cells = board.houses[house].filter((_, i) => group.taken & (1 << i));
    return makeStep({
      technique,
      key: candidatesIn(board, cells, digits),
      eliminations: candidatesIn(board, cells, ALL_DIGITS & ~digits),
      houses: [house],
      nudge: say(
        `Look at where ${listDigits(digits)} can go ${board.inHouse(house)}.`,
        `Sieh dir an, wo ${listDigits(digits)} ${board.inHouse(house)} hinpassen.`,
      ),
      explanation:
        say(
          `The digits ${listDigits(digits)} fit in only ${numberWord(size)} cells of ${board.houseName(house)}, the ones with yellow notes. ` +
          `Those cells have to hold ${allOf(size)} digits, so nothing else can go there.`,
          `Die Ziffern ${listDigits(digits)} passen ${board.inHouse(house)} nur in ${numberWord(size)} Felder, die mit den gelben Notizen. ` +
          `Diese Felder müssen ${allOf(size)} Ziffern aufnehmen, also passt dort nichts anderes hin.`,
        ),
    });
  }
  return null;
};

export const nakedPair = naked("naked-pair", 2);
export const hiddenPair = hidden("hidden-pair", 2);
export const nakedTriple = naked("naked-triple", 3);
export const hiddenTriple = hidden("hidden-triple", 3);
export const nakedQuad = naked("naked-quad", 4);
export const hiddenQuad = hidden("hidden-quad", 4);
