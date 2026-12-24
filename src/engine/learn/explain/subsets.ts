import type { Cell } from "../../grid";
import { digitsIn, sizeOf } from "../../grid";
import { capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, digitsOf, inTurn, searchFor, stage, theDigits, why, word } from "./stage";
import type { Explainer } from "./stage";

export const nakedSubset: Explainer = (step, board) => {
  const { key, houses, eliminations } = step;
  const inPlace = board.inHouse(houses[0]);
  const digits = digitsOf(key);
  const size = sizeOf(digits);
  const [cells, few] = [cellsIn(key), word(size)];
  const isFull = cells.every((cell) => board.candidates[cell] === digits);
  const [first, second] = digitsIn(digits);
  const clue = size === 2
    ? `Look ${inPlace}. Two cells there have the same two notes.`
    : `Look ${inPlace}. ${capitalize(few)} cells there have only ${few} digits between them.`;
  const reason = size === 2
    ? `One of them is the ${first}, the other is the ${second}. Either way, both digits are taken.`
    : `Each of them takes a different digit, so together they use up ${listDigits(digits)}.`;
  const objection = (cell: Cell) => {
    const notes = sizeOf(board.candidates[cell]);
    if (!board.houses[houses[0]].includes(cell)) return `This cell isn't ${inPlace}.`;
    if (notes > size) return `This cell has ${word(notes)} notes, so it can't be one of them.`;
    return size === 2
      ? `No other cell ${inPlace} has the same two notes.`
      : `Any ${few} cells with this one have more than ${few} digits between them.`;
  };
  return {
    stages: [
      stage(
        "look",
        size === 2
          ? "Look for two cells with the same two notes, in one row, column or box."
          : `Look for ${few} cells in one row, column or box that have only ${few} digits between them.`,
      ),
      stage("look", clue, {
        houses,
        search: searchFor(`${clue} Which ones? Tap them.`, cells.map((cell) => [cell]), (cell) => ({ text: objection(cell), cells: [cell] })),
      }),
      stage(
        "pattern",
        `These ${few} cells can only be ${listDigits(digits, "or")}.` + (isFull ? "" : ` A cell doesn't need all ${few}.`),
        { houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { houses, key }),
    ],
    task: `Cross out every other ${listDigits(digits)} ${inPlace}.`,
    result: stage("result", `${theDigits(digits)} are taken, so no other cell ${inPlace} can have them.`, { houses, key, eliminations }),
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
  const fit = `${capitalize(inPlace)}, ${theDigits(digits).replace("The", "the")} only fit in`;
  const clue = `${fit} the same ${few} cells.`;
  const reason = `${capitalize(few)} digits need ${few} cells. ${size === 2 ? "Either way" : "However they fall"}, these cells are full.`;
  const objection = (cell: Cell) => {
    if (!board.houses[houses[0]].includes(cell)) return `This cell isn't ${inPlace}.`;
    return size === 2 ? `Neither the ${first} nor the ${second} fits in this cell.` : `None of the ${few} digits fits in this cell.`;
  };
  return {
    stages: [
      stage("look", `Look for ${few} digits that only fit in the same ${few} cells of a row, column or box.`),
      stage("look", clue, {
        houses,
        search: searchFor(`${clue} Which ones? Tap them.`, cells.map((cell) => [cell]), (cell) => ({ text: objection(cell), cells: [cell] })),
      }),
      stage(
        "pattern",
        `${fit} these ${few} cells.` + (isFull ? "" : ` A digit doesn't need to fit in all ${few}.`),
        { houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { houses, key }),
    ],
    task: `Cross out every other note in these ${few} cells.`,
    result: stage("result", `${theDigits(digits)} fill these cells, so there is no room in them for anything else.`, { houses, key, eliminations }),
  };
};
