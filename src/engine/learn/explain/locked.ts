import { boxHouse, columnHouse, rowHouse } from "../../grid";
import { capitalize } from "../../techniques/words";
import { waysOf } from "../ways";
import { all, cellsIn, inTurn, kindOf, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer } from "./stage";

/** Pointing and Claiming Digits. */
export const lockedDigit: Explainer = (step, board) => {
  const { key, houses: [home], eliminations } = step;
  const { digit } = key[0];
  const cells = cellsIn(key);
  const away = [rowHouse, columnHouse, boxHouse].map((houseOf) => houseOf(cells[0]))
    .find((house) => house !== home && [...cells, eliminations[0].cell].every((cell) => board.houses[house].includes(cell)))!;
  const [here, there] = [kindOf(home), kindOf(away)];
  const homeOf = { row: rowHouse, column: columnHouse, box: boxHouse }[here];
  const clue = `Take the ${digit}. In one ${here}, all its places are in the same ${there}.`;
  const shown = { focus: digit, houses: [home], key };
  const reason = `One of them has to be the ${digit}. Whichever it is, ${board.houseName(away)} gets its ${digit} here.`;
  return {
    stages: [
      stage(
        "look",
        here === "box"
          ? "Go box by box. Look for a digit whose only places in the box are all in one row or column."
          : "Go row by row and column by column. Look for a digit whose only places there are all in one box.",
      ),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} Which ${here}? Tap it.`, [board.houses[home]], (cell) => {
          const house = homeOf(cell);
          return placesIn(board, digit, house, 9) ?? {
            text: `${capitalize(board.inHouse(house))}, the ${digit} has places in more than one ${there}.`,
            cells: board.houses[house],
          };
        }),
      }),
      stage(
        "pattern",
        `The ${digit} has only ${word(cells.length)} places ${board.inHouse(home)}, and ${all(cells.length)} are ${board.inHouse(away)}.`,
        shown,
      ),
      why(inTurn(waysOf(step, board), reason), shown),
    ],
    result: stage(
      "result",
      `${capitalize(board.houseName(away))} has its ${digit} in one of these cells, so no other cell there can be ${digit}.`,
      { ...shown, houses: [away], eliminations },
    ),
  };
};
