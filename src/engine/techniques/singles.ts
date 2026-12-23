import { makeStep } from "../board";
import type { Finder } from "../board";
import {
  boxHouse, cellName, CELLS, columnHouse, digitsIn, digitsSeenBy, has, HOUSES, houseName, rowHouse, sizeOf,
} from "../grid";
import type { Cell, Digit, House, Values } from "../grid";
import { aDigit, capitalize } from "./words";

/** People spot patterns in a box more easily than along a line, so tips look there first. */
export const BOXES_FIRST: readonly House[] = [
  18, 19, 20, 21, 22, 23, 24, 25, 26, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17,
];

export const fullHouse: Finder = ({ values, candidates }) => {
  for (const house of BOXES_FIRST) {
    let empty = 0;
    let last: Cell = 0;
    for (const cell of HOUSES[house]) {
      if (values[cell]) continue;
      empty++;
      last = cell;
    }
    if (empty !== 1 || sizeOf(candidates[last]) !== 1) continue;

    const [digit] = digitsIn(candidates[last]);
    const place = capitalize(houseName(house));
    return makeStep({
      technique: "full-house",
      placements: [{ cell: last, digit }],
      houses: [house],
      nudge: `${place} is almost full. See which digit is missing.`,
      explanation: `${place} has one empty cell left, and ${digit} is the only digit still missing. It goes in ${cellName(last)}.`,
    });
  }
  return null;
};

export const hiddenSingle: Finder = ({ values, candidates }) => {
  for (const house of BOXES_FIRST) {
    let empty = 0;
    let seen = 0;
    let repeated = 0;
    for (const cell of HOUSES[house]) {
      if (!values[cell]) empty++;
      repeated |= seen & candidates[cell];
      seen |= candidates[cell];
    }
    const once = seen & ~repeated;
    // With one empty cell left there is nothing to compare: that is a full house.
    if (!once || empty === 1) continue;

    const [digit] = digitsIn(once);
    const cell = HOUSES[house].find((c) => has(candidates[c], digit))!;
    const spot = house < 9 ? houseName(columnHouse(cell)) : house < 18 ? houseName(rowHouse(cell)) : cellName(cell);
    const reason = isBlockedElsewhere(digit, cell, house, values)
      ? `Every other empty cell there already has ${aDigit(digit)} in its row, column or box.`
      : "The notes already rule it out everywhere else there.";
    return makeStep({
      technique: "hidden-single",
      placements: [{ cell, digit }],
      houses: [house],
      nudge: `Look at where ${digit} can go in ${houseName(house)}.`,
      explanation: `In ${houseName(house)}, the only place for ${digit} is ${spot}. ${reason}`,
    });
  }
  return null;
};

/** True when the digits on the board alone keep the digit out of the rest of the house. */
const isBlockedElsewhere = (digit: Digit, cell: Cell, house: House, values: Values) =>
  HOUSES[house].every((other) => other === cell || values[other] || has(digitsSeenBy(other, values), digit));

export const nakedSingle: Finder = ({ values, candidates }) => {
  for (const cell of CELLS) {
    if (sizeOf(candidates[cell]) !== 1) continue;

    const [digit] = digitsIn(candidates[cell]);
    const box = boxHouse(cell);
    const reason = sizeOf(digitsSeenBy(cell, values)) === 8
      ? "Every other digit is already in its row, column or box."
      : "The notes already rule out every other digit there.";
    return makeStep({
      technique: "naked-single",
      placements: [{ cell, digit }],
      // Shading the row and column as well would point straight at the cell during the nudge.
      houses: [box],
      nudge: `One empty cell in ${houseName(box)} has only one digit left that fits.`,
      explanation: `${capitalize(cellName(cell))} can only be ${digit}. ${reason}`,
    });
  }
  return null;
};
