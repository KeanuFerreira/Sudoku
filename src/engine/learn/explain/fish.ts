import { columnHouse, rowHouse } from "../../grid";
import type { House } from "../../grid";
import { capitalize, listOf } from "../../techniques/words";
import { waysOf } from "../ways";
import { all, inTurn, ONE_DIGIT, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer } from "./stage";
import { say } from "../../../language";

const ROW = say({ one: "row", many: "rows" }, { one: "Zeile", many: "Zeilen" });
const COLUMN = say({ one: "column", many: "columns" }, { one: "Spalte", many: "Spalten" });

/** X-Wing, Swordfish and Jellyfish. */
export const fish: Explainer = (step, board) => {
  const { key, houses, eliminations } = step;
  const { digit } = key[0];
  const isRows = houses[0] < 9;
  const [base, cover] = isRows ? [ROW, COLUMN] : [COLUMN, ROW];
  const covers = [...new Set(key.map(({ cell }) => (isRows ? columnHouse : rowHouse)(cell)))].sort((a, b) => a - b);
  const numbers = (lines: readonly House[]) => listOf(lines.map((house) => String((house % 9) + 1)));
  const [bases, crossings] = [numbers(houses), numbers(covers)];
  const size = houses.length;
  const few = word(size);
  const isFull = key.length === size * size;
  const clue = say(
    size === 2
    ? `Take the ${digit}. Two ${base.many} have only two places for it, in the same two ${cover.many}.`
    : `Take the ${digit}. In ${few} ${base.many}, all its places are in the same ${few} ${cover.many}.`,
    size === 2
    ? `Nimm die ${digit}. Zwei ${base.many} haben nur zwei Plätze dafür, in denselben zwei ${cover.many}.`
    : `Nimm die ${digit}. In ${few} ${base.many} liegen alle ihre Plätze in denselben ${few} ${cover.many}.`,
  );
  const reason = say(
    size === 2
    ? `The ${digit}s take two opposite corners. Either way, both ${cover.many} get their ${digit} here.`
    : `Each ${base.one} needs its ${digit} in a ${cover.one} of its own. So ${few} ${base.many} fill ${few} ${cover.many}.`,
    size === 2
    ? `Die ${digit}en nehmen zwei gegenüberliegende Ecken. So oder so bekommen beide ${cover.many} hier ihre ${digit}.`
    : `Jede ${base.one} braucht ihre ${digit} in einer eigenen ${cover.one}. Also füllen ${few} ${base.many} ${few} ${cover.many}.`,
  );
  return {
    stages: [
      stage(
        "look",
        size === 2
          ? `${ONE_DIGIT} ${say(
            "Look for two rows, or two columns, where it has only two places.",
            "Suche zwei Zeilen oder zwei Spalten, in denen sie nur zwei Plätze hat.",
          )}`
          : say(
            `Follow one digit at a time. Look for rows, or columns, where it has no more than ${few} places.`,
            `Verfolge eine Ziffer nach der anderen. Suche Zeilen oder Spalten, in denen sie höchstens ${few} Plätze hat.`,
          ),
      ),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} ${say(`Which ${base.many}? Tap them.`, `Welche ${base.many}? Tippe sie an.`)}`, houses.map((house) => board.houses[house]), (cell) => {
          const house = (isRows ? rowHouse : columnHouse)(cell);
          const others = say(
            size === 2 ? `no other ${base.one} has the same two` : `no ${word(size - 1)} other ${base.many} go with it`,
            size === 2 ? `keine andere ${base.one} hat dieselben zwei` : `keine ${word(size - 1)} anderen ${base.many} passen dazu`,
          );
          return placesIn(board, digit, house, size) ?? {
            text: say(
              `${capitalize(board.houseName(house))} has only ${word(board.cellsFor(digit, house).length)} places too, but ${others}.`,
              `${capitalize(board.houseName(house))} hat auch nur ${word(board.cellsFor(digit, house).length)} Plätze, aber ${others}.`,
            ),
            cells: board.houses[house],
          };
        }),
      }),
      stage(
        "pattern",
        size === 2
          ? say(
            `In ${base.many} ${bases}, the ${digit} has only two places each, and they line up in ${cover.many} ${crossings}.`,
            `In den ${base.many} ${bases} hat die ${digit} nur je zwei Plätze, und die liegen in den ${cover.many} ${crossings}.`,
          )
          : say(
            `In ${base.many} ${bases}, the ${digit} only fits in ${cover.many} ${crossings}.` + (isFull ? "" : ` A ${base.one} doesn't need a place in all ${few}.`),
            `In den ${base.many} ${bases} passt die ${digit} nur in die ${cover.many} ${crossings}.` + (isFull ? "" : ` Eine ${base.one} braucht nicht in allen ${few} einen Platz.`),
          ),
        { focus: digit, houses, key },
      ),
      why(inTurn(waysOf(step, board), reason), { focus: digit, houses, key }),
    ],
    task: say(
      `Cross out every other ${digit} in ${cover.many} ${crossings}.`,
      `Streiche jede andere ${digit} in den ${cover.many} ${crossings}.`,
    ),
    result: stage(
      "result",
      say(
        `${capitalize(all(size))} ${cover.many} get their ${digit} from these ${base.many}, so no other cell in them can be ${digit}.`,
        `${capitalize(all(size))} ${cover.many} bekommen ihre ${digit} aus diesen ${base.many}, also kann kein anderes Feld darin ${digit} sein.`,
      ),
      { focus: digit, houses: covers, key, eliminations },
    ),
  };
};
