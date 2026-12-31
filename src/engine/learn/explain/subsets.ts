import type { Cell } from "../../grid";
import { digitsIn, sizeOf } from "../../grid";
import { capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, digitsOf, inTurn, searchCells, stage, theDigits, why, word } from "./stage";
import type { Explainer } from "./stage";
import { say } from "../../../language";

export const nakedSubset: Explainer = (step, board) => {
  const { key, houses, eliminations } = step;
  const inPlace = board.inHouse(houses[0]);
  const digits = digitsOf(key);
  const size = sizeOf(digits);
  const [cells, few] = [cellsIn(key), word(size)];
  const isFull = cells.every((cell) => board.candidates[cell] === digits);
  const [first, second] = digitsIn(digits);
  const clue = say(
    size === 2
    ? `Look ${inPlace}. Two cells there have the same two notes.`
    : `Look ${inPlace}. ${capitalize(few)} cells there have only ${few} digits between them.`,
    size === 2
    ? `Such ${inPlace}. Zwei Felder dort haben dieselben zwei Notizen.`
    : `Such ${inPlace}. ${capitalize(few)} Felder dort haben zusammen nur ${few} Ziffern.`,
  );
  const reason = say(
    size === 2
    ? `One of them is the ${first}, the other is the ${second}. Either way, both digits are taken.`
    : `Each of them takes a different digit, so together they use up ${listDigits(digits)}.`,
    size === 2
    ? `Eines davon ist die ${first}, das andere die ${second}. So oder so sind beide Ziffern vergeben.`
    : `Jedes davon nimmt eine andere Ziffer, also verbrauchen sie zusammen ${listDigits(digits)}.`,
  );
  const objection = (cell: Cell) => {
    const notes = sizeOf(board.candidates[cell]);
    if (!board.houses[houses[0]].includes(cell)) return say(
      `This cell isn't ${inPlace}.`,
      `Dieses Feld liegt nicht ${inPlace}.`,
    );
    if (notes > size) return say(
      `This cell has ${word(notes)} notes, so it can't be one of them.`,
      `Dieses Feld hat ${word(notes)} Notizen, also gehört es nicht dazu.`,
    );
    return say(
      size === 2
      ? `No other cell ${inPlace} has the same two notes.`
      : `Any ${few} cells with this one have more than ${few} digits between them.`,
      size === 2
      ? `Kein anderes Feld ${inPlace} hat dieselben zwei Notizen.`
      : `Mit diesem haben ${few} Felder zusammen immer mehr als ${few} Ziffern.`,
    );
  };
  return {
    stages: [
      stage(
        "look",
        say(
          size === 2
          ? "Look for two cells with the same two notes, in one row, column or box."
          : `Look for ${few} cells in one row, column or box that have only ${few} digits between them.`,
          size === 2
          ? "Suche zwei Felder mit denselben zwei Notizen in einer Zeile, einer Spalte oder einem Block."
          : `Suche in einer Zeile, einer Spalte oder einem Block ${few} Felder, die zusammen nur ${few} Ziffern haben.`,
        ),
      ),
      stage("look", clue, {
        houses,
        search: searchCells(`${clue} ${say("Which ones? Tap them.", "Welche? Tippe sie an.")}`, cells, objection),
      }),
      stage(
        "pattern",
        say(
          `These ${few} cells can only be ${listDigits(digits, "or")}.` + (isFull ? "" : ` A cell doesn't need all ${few}.`),
          `Diese ${few} Felder können nur ${listDigits(digits, "or")} sein.` + (isFull ? "" : ` Ein Feld braucht nicht alle ${few}.`),
        ),
        { houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { houses, key }),
    ],
    task: say(
      `Cross out every other ${listDigits(digits)} ${inPlace}.`,
      `Streiche jede andere ${listDigits(digits)} ${inPlace}.`,
    ),
    result: stage("result", say(
      `${theDigits(digits)} are taken, so no other cell ${inPlace} can have them.`,
      `${theDigits(digits)} sind vergeben, also kann kein anderes Feld ${inPlace} sie haben.`,
    ), { houses, key, eliminations }),
  };
};

export const hiddenSubset: Explainer = (step, board) => {
  const { key, houses, eliminations } = step;
  const inPlace = board.inHouse(houses[0]);
  const digits = digitsOf(key);
  const size = sizeOf(digits);
  const [cells, few] = [cellsIn(key), word(size)];
  const [first, second] = digitsIn(digits);
  const isFull = cells.every((cell) => (board.candidates[cell] & digits) === digits);
  const fit = say(
    `${capitalize(inPlace)}, ${theDigits(digits).replace("The", "the")} only fit in`,
    `${capitalize(inPlace)} passen ${theDigits(digits).replace("Die", "die")} nur in`,
  );
  const clue = `${fit} ${say(`the same ${few} cells`, `dieselben ${few} Felder`)}.`;
  const reason = say(
    `${capitalize(few)} digits need ${few} cells. ${size === 2 ? "Either way" : "However they fall"}, these cells are full.`,
    `${capitalize(few)} Ziffern brauchen ${few} Felder. ${size === 2 ? "So oder so" : "Wie auch immer"} sind diese Felder voll.`,
  );
  const objection = (cell: Cell) => {
    if (!board.houses[houses[0]].includes(cell)) return say(
      `This cell isn't ${inPlace}.`,
      `Dieses Feld liegt nicht ${inPlace}.`,
    );
    return say(
      size === 2 ? `Neither the ${first} nor the ${second} fits in this cell.` : `None of the ${few} digits fits in this cell.`,
      size === 2 ? `Weder die ${first} noch die ${second} passt in dieses Feld.` : `Keine der ${few} Ziffern passt in dieses Feld.`,
    );
  };
  return {
    stages: [
      stage("look", say(
        `Look for ${few} digits that only fit in the same ${few} cells of a row, column or box.`,
        `Suche ${few} Ziffern, die in einer Zeile, einer Spalte oder einem Block nur in dieselben ${few} Felder passen.`,
      )),
      stage("look", clue, {
        houses,
        search: searchCells(`${clue} ${say("Which ones? Tap them.", "Welche? Tippe sie an.")}`, cells, objection),
      }),
      stage(
        "pattern",
        `${fit} ${say(`these ${few} cells`, `diese ${few} Felder`)}.` +
          (isFull ? "" : say(` A digit doesn't need to fit in all ${few}.`, ` Eine Ziffer muss nicht in alle ${few} passen.`)),
        { houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { houses, key }),
    ],
    task: say(
      `Cross out every other note in these ${few} cells.`,
      `Streiche alle anderen Notizen in diesen ${few} Feldern.`,
    ),
    result: stage("result", say(
      `${theDigits(digits)} fill these cells, so there is no room in them for anything else.`,
      `${theDigits(digits)} füllen diese Felder, also ist darin für nichts anderes Platz.`,
    ), { houses, key, eliminations }),
  };
};
