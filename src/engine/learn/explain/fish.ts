import { columnHouse, rowHouse } from "../../grid";
import type { House } from "../../grid";
import { capitalize, listOf } from "../../techniques/words";
import { waysOf } from "../ways";
import { all, inTurn, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer } from "./stage";

/** X-Wing, Swordfish and Jellyfish. */
export const fish: Explainer = (step, board) => {
  const { key, houses, eliminations } = step;
  const { digit } = key[0];
  const isRows = houses[0] < 9;
  const [base, cover] = isRows ? ["row", "column"] : ["column", "row"];
  const covers = [...new Set(key.map(({ cell }) => (isRows ? columnHouse : rowHouse)(cell)))].sort((a, b) => a - b);
  const numbers = (lines: readonly House[]) => listOf(lines.map((house) => String((house % 9) + 1)));
  const [bases, crossings] = [numbers(houses), numbers(covers)];
  const size = houses.length;
  const few = word(size);
  const isFull = key.length === size * size;
  const clue = size === 2
    ? `Take the ${digit}. Two ${base}s have only two places for it, in the same two ${cover}s.`
    : `Take the ${digit}. In ${few} ${base}s, all its places are in the same ${few} ${cover}s.`;
  const reason = size === 2
    ? `The ${digit}s take two opposite corners. Either way, both ${cover}s get their ${digit} here.`
    : `Each ${base} needs its ${digit} in a ${cover} of its own. So ${few} ${base}s fill ${few} ${cover}s.`;
  return {
    stages: [
      stage(
        "look",
        size === 2
          ? "Follow one digit at a time. Look for two rows, or two columns, where it has only two places."
          : `Follow one digit at a time. Look for rows, or columns, where it has no more than ${few} places.`,
      ),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} Which ${base}s? Tap them.`, houses.map((house) => board.houses[house]), (cell) => {
          const house = (isRows ? rowHouse : columnHouse)(cell);
          const others = size === 2 ? `no other ${base} has the same two` : `no ${word(size - 1)} other ${base}s go with it`;
          return placesIn(board, digit, house, size) ?? {
            text: `${capitalize(board.houseName(house))} has only ${word(board.cellsFor(digit, house).length)} places too, but ${others}.`,
            cells: board.houses[house],
          };
        }),
      }),
      stage(
        "pattern",
        size === 2
          ? `In ${base}s ${bases}, the ${digit} has only two places each, and they line up in ${cover}s ${crossings}.`
          : `In ${base}s ${bases}, the ${digit} only fits in ${cover}s ${crossings}.` + (isFull ? "" : ` A ${base} doesn't need a place in all ${few}.`),
        { focus: digit, houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { focus: digit, houses, key }),
    ],
    task: `Cross out every other ${digit} in ${cover}s ${crossings}.`,
    result: stage(
      "result",
      `${capitalize(all(size))} ${cover}s get their ${digit} from these ${base}s, so no other cell in them can be ${digit}.`,
      { focus: digit, houses: covers, key, eliminations },
    ),
  };
};
