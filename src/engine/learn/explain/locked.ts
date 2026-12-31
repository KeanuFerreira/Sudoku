import { boxHouse, columnHouse, rowHouse } from "../../grid";
import { capitalize } from "../../techniques/words";
import { waysOf } from "../ways";
import { all, cellsIn, inSameGerman, inTurn, kindOf, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer } from "./stage";
import { say } from "../../../language";

const GERMAN = {
  row: { aDative: "einer Zeile", question: "Welche Zeile? Tippe sie an." },
  column: { aDative: "einer Spalte", question: "Welche Spalte? Tippe sie an." },
  box: { aDative: "einem Block", question: "Welcher Block? Tippe ihn an." },
};

/** Pointing and Claiming Digits. */
export const lockedDigit: Explainer = (step, board) => {
  const { key, houses: [home], eliminations } = step;
  const { digit } = key[0];
  const cells = cellsIn(key);
  const away = [rowHouse, columnHouse, boxHouse].map((houseOf) => houseOf(cells[0]))
    .find((house) => house !== home && [...cells, eliminations[0].cell].every((cell) => board.houses[house].includes(cell)))!;
  const [here, there] = [kindOf(home), kindOf(away)];
  const homeOf = { row: rowHouse, column: columnHouse, box: boxHouse }[here];
  const clue = say(
    `Take the ${digit}. In one ${here}, all its places are in the same ${there}.`,
    `Nimm die ${digit}. In ${GERMAN[here].aDative} liegen alle ihre Plätze ${inSameGerman(away)}.`,
  );
  const shown = { focus: digit, houses: [home], key };
  const reason = say(
    `One of them has to be the ${digit}. Whichever it is, ${board.houseName(away)} gets its ${digit} here.`,
    `Eines davon muss die ${digit} sein. Welches auch immer: ${capitalize(board.inHouse(away))} steht die ${digit} dann hier.`,
  );
  return {
    stages: [
      stage(
        "look",
        say(
          here === "box"
          ? "Go box by box. Look for a digit whose only places in the box are all in one row or column."
          : "Go row by row and column by column. Look for a digit whose only places there are all in one box.",
          here === "box"
          ? "Geh Block für Block durch. Suche eine Ziffer, deren Plätze im Block alle in einer Zeile oder Spalte liegen."
          : "Geh Zeile für Zeile und Spalte für Spalte durch. Suche eine Ziffer, deren Plätze dort alle in einem Block liegen.",
        ),
      ),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} ${say(`Which ${here}? Tap it.`, GERMAN[here].question)}`, [board.houses[home]], (cell) => {
          const house = homeOf(cell);
          return placesIn(board, digit, house, 9) ?? {
            text: say(
              `${capitalize(board.inHouse(house))}, the ${digit} has places in more than one ${there}.`,
              `${capitalize(board.inHouse(house))} hat die ${digit} Plätze in mehr als ${GERMAN[there].aDative}.`,
            ),
            cells: board.houses[house],
          };
        }),
      }),
      stage(
        "pattern",
        say(
          `The ${digit} has only ${word(cells.length)} places ${board.inHouse(home)}, and ${all(cells.length)} are ${board.inHouse(away)}.`,
          `Die ${digit} hat ${board.inHouse(home)} nur ${word(cells.length)} Plätze, und ${all(cells.length)} liegen ${board.inHouse(away)}.`,
        ),
        shown,
      ),
      why(inTurn(waysOf(step, board), reason), shown),
    ],
    result: stage(
      "result",
      say(
        `${capitalize(board.houseName(away))} has its ${digit} in one of these cells, so no other cell there can be ${digit}.`,
        `${capitalize(board.inHouse(away))} steht die ${digit} in einem dieser Felder, also kann dort kein anderes Feld ${digit} sein.`,
      ),
      { ...shown, houses: [away], eliminations },
    ),
  };
};
