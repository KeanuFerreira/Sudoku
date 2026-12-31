import { makeStep } from "../board";
import type { Board, Finder } from "../board";
import { cellName, CELLS, digitsIn, has, sizeOf } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { boxesFirst, digitsSeenBy } from "../rules";
import { aDigit, capitalize, spotIn } from "./words";
import { say } from "../../language";

export const fullHouse: Finder = (board) => {
  const { values, candidates, houses } = board;
  for (const house of boxesFirst(board.rules)) {
    let empty = 0;
    let last: Cell = 0;
    for (const cell of houses[house]) {
      if (values[cell]) continue;
      empty++;
      last = cell;
    }
    if (empty !== 1 || sizeOf(candidates[last]) !== 1) continue;

    const [digit] = digitsIn(candidates[last]);
    const place = capitalize(board.houseName(house));
    return makeStep({
      technique: "full-house",
      placements: [{ cell: last, digit }],
      houses: [house],
      nudge: say(`${place} is almost full. See which digit is missing.`, `${place} ist fast voll. Welche Ziffer fehlt?`),
      explanation: say(
        `${place} has one empty cell left, and ${digit} is the only digit still missing. It goes in ${cellName(last)}.`,
        `${place} hat nur noch ein leeres Feld, und es fehlt nur noch die ${digit}. Sie gehört in ${cellName(last)}.`,
      ),
    });
  }
  return null;
};

export const hiddenSingle: Finder = (board) => {
  const { values, candidates, houses, inHouse } = board;
  for (const house of boxesFirst(board.rules)) {
    let empty = 0;
    let seen = 0;
    let repeated = 0;
    for (const cell of houses[house]) {
      if (!values[cell]) empty++;
      repeated |= seen & candidates[cell];
      seen |= candidates[cell];
    }
    const once = seen & ~repeated;
    // With one empty cell left there is nothing to compare: that is a full house.
    if (!once || empty === 1) continue;

    const [digit] = digitsIn(once);
    const cell = houses[house].find((c) => has(candidates[c], digit))!;
    const reason = isBlockedElsewhere(board, digit, cell, house)
      ? say(
        `Every other empty cell there already has ${aDigit(digit)} in its row, column or box.`,
        `Jedes andere leere Feld dort hat schon eine ${digit} in seiner Zeile, seiner Spalte oder seinem Block.`,
      )
      : say(
        "The notes already rule it out everywhere else there.",
        "Überall sonst ist sie dort durch die Notizen schon ausgeschlossen.",
      );
    return makeStep({
      technique: "hidden-single",
      placements: [{ cell, digit }],
      houses: [house],
      nudge: say(
        `Look at where ${digit} can go ${inHouse(house)}.`,
        `Sieh dir an, wo die ${digit} ${inHouse(house)} hinpasst.`,
      ),
      explanation: say(
        `${capitalize(inHouse(house))}, the only place for ${digit} is ${spotIn(house, cell)}. ${reason}`,
        `${capitalize(inHouse(house))} passt die ${digit} nur in ${spotIn(house, cell)}. ${reason}`,
      ),
    });
  }
  return null;
};

/** True when the digits on the board alone keep the digit out of the rest of the house. */
const isBlockedElsewhere = ({ values, houses, rules }: Board, digit: Digit, cell: Cell, house: House) =>
  houses[house].every((other) => other === cell || values[other] || has(digitsSeenBy(other, values, rules), digit));

export const nakedSingle: Finder = (board) => {
  const { values, candidates } = board;
  for (const cell of CELLS) {
    if (sizeOf(candidates[cell]) !== 1) continue;

    const [digit] = digitsIn(candidates[cell]);
    const box = board.boxOf(cell);
    const reason = sizeOf(digitsSeenBy(cell, values, board.rules)) === 8
      ? say(
        "Every other digit is already in its row, column or box.",
        "Jede andere Ziffer steht schon in seiner Zeile, seiner Spalte oder seinem Block.",
      )
      : say(
        "The notes already rule out every other digit there.",
        "Jede andere Ziffer ist dort durch die Notizen schon ausgeschlossen.",
      );
    return makeStep({
      technique: "naked-single",
      placements: [{ cell, digit }],
      // Shading the row and column as well would point straight at the cell during the nudge.
      houses: [box],
      nudge: say(
        `One empty cell in ${board.houseName(box)} has only one digit left that fits.`,
        `In ein leeres Feld ${board.inHouse(box)} passt nur noch eine Ziffer.`,
      ),
      explanation: say(
        `${capitalize(cellName(cell))} can only be ${digit}. ${reason}`,
        `Ins Feld in ${cellName(cell)} passt nur die ${digit}. ${reason}`,
      ),
    });
  }
  return null;
};
