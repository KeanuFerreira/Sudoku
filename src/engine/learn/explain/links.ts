import type { CellDigit } from "../../board";
import { boxHouse, columnHouse, rowHouse } from "../../grid";
import type { Cell, House } from "../../grid";
import { notesOf, twoSpots } from "../../techniques/patterns";
import { capitalize } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, inSameGerman, kindOf, line, ONE_DIGIT, oneGreenIsRight, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer, Line, Objection } from "./stage";
import { say } from "../../../language";

/** Skyscraper and Two-String Kite: two lines with two places each, joined at one end. */
export const joinedLines: Explainer = (step, board) => {
  const { key: near, other: far, houses } = step;
  const { digit } = near[0];
  const [a, b] = houses.map(board.houseName);
  const [inA, inB] = houses.map(board.inHouse);
  const isKite = step.technique === "two-string-kite";
  const base = kindOf(houses[0]);
  const bases = say(`${base}s`, base === "row" ? "Zeilen" : "Spalten");
  const joint = [rowHouse, columnHouse, boxHouse].find((houseOf) => houseOf(near[0].cell) === houseOf(near[1].cell))!(near[0].cell);
  const clue = say(
    isKite
    ? `Take the ${digit}. One row and one column have only two places for it, and one end of each is in the same box.`
    : `Take the ${digit}. Two ${bases} have only two places for it, and one end of each is in the same ${kindOf(joint)}.`,
    isKite
    ? `Nimm die ${digit}. Eine Zeile und eine Spalte haben nur zwei Plätze dafür, und je ein Ende liegt im selben Block.`
    : `Nimm die ${digit}. Zwei ${bases} haben nur zwei Plätze dafür, und je ein Ende liegt ${inSameGerman(joint)}.`,
  );
  const shown = { focus: digit, key: near, other: far };
  const lines = [line("one", near[0], far[0]), line("one", near[1], far[1])];
  const [stays, moves] = waysOf(step, board);
  const alone = (house: House, partner: string): Objection => ({
    text: say(
      `${capitalize(board.houseName(house))} has only two places too, but no ${partner} goes with it.`,
      `${capitalize(board.houseName(house))} hat auch nur zwei Plätze, aber keine ${partner} passt dazu.`,
    ),
    cells: board.houses[house],
  });
  const objection = (cell: Cell): Objection => {
    const [row, column] = [rowHouse(cell), columnHouse(cell)];
    if (!isKite) {
      const house = base === "row" ? row : column;
      return placesIn(board, digit, house, 2) ?? alone(house, say(`other ${base}`, base === "row" ? "andere Zeile" : "andere Spalte"));
    }
    const [inRow, inColumn] = [row, column].map((house) => placesIn(board, digit, house, 2));
    if (!inRow) return alone(row, say("column", "Spalte"));
    if (!inColumn) return alone(column, say("row", "Zeile"));
    // One of the two is enough to say. The one with more to see comes first.
    return board.cellsFor(digit, row).length ? inRow : inColumn;
  };
  return {
    stages: [
      stage("look", `${ONE_DIGIT} ${say(
        `Look for ${isKite ? "a row and a column" : "two rows, or two columns,"} where it has only two places.`,
        `Suche ${isKite ? "eine Zeile und eine Spalte" : "zwei Zeilen oder zwei Spalten"}, in denen sie nur zwei Plätze hat.`,
      )}`),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} ${say(`Which ${isKite ? "ones" : bases}? Tap them.`, `Welche${isKite ? "" : ` ${bases}`}? Tippe sie an.`)}`, houses.map((house) => board.houses[house]), objection),
      }),
      stage(
        "pattern",
        say(
          `The ${digit} has two places in ${a} and two in ${b}. The yellow ones share ${isKite ? "a box" : board.houseName(joint)}, so only one can be right.`,
          `Die ${digit} hat ${inA} zwei Plätze und ${inB} auch. Die gelben liegen ${isKite ? "im selben Block" : `beide ${board.inHouse(joint)}`}, also kann nur eine stimmen.`,
        ),
        { ...shown, houses, lines },
      ),
      why([
        {
          name: say("It is right", "Sie stimmt"),
          text: say(`Take the green ${digit} in ${a}. Say it is right.`, `Nimm die grüne ${digit} ${inA}. Angenommen, sie stimmt.`),
          right: stays,
          isChain: false,
        },
        {
          name: say("It is wrong", "Sie ist falsch"),
          text: say(
            `Say it is wrong. Then ${a} takes its yellow ${digit}, so ${b} takes its green one.`,
            `Angenommen, sie ist falsch. Dann stimmt ${inA} die gelbe ${digit}, also ${inB} die grüne.`,
          ),
          right: moves,
          isChain: true,
        },
      ], { ...shown, houses, lines }),
    ],
    result: oneGreenIsRight(step, shown),
  };
};

export const coloring: Explainer = (step, board) => {
  const { key, other, houses, eliminations } = step;
  const { digit } = key[0];
  const [first, ...rest] = cellsIn([...key, ...other]);
  const colored = new Set([first, ...rest]);
  const links = new Map<string, Line>();
  for (const house of board.houses.keys()) {
    const spots = twoSpots(board, digit, house);
    if (!spots?.every((cell) => colored.has(cell))) continue;
    const [from, to] = notesOf(digit, spots);
    links.set(spots.join(), line("one", from, to));
  }
  const lines = [...links.values()];
  const isPair = (a: Cell, b: Cell) => links.has([a, b].sort((x, y) => x - y).join());
  const shown = { focus: digit, key, other, lines };
  const clash = houses.length ? { name: board.houseName(houses[0]), inside: board.inHouse(houses[0]) } : null;
  const seesBoth = (gone: CellDigit) => [key, other].map((color) => color.find(({ cell }) => board.sees(cell, gone.cell))!);
  const start = say(
    `Start with the yellow ${digit}. Its partners are green`,
    `Beginne mit der gelben ${digit}. Ihre Partner sind grün`,
  );
  /** What keeps a note from being the partner of a colored one. */
  const objection = (cell: Cell, found: readonly Cell[]): Objection | null => {
    if (!board.allows(cell, digit)) return { text: say(
      `There is no ${digit} in this cell.`,
      `In diesem Feld gibt es keine ${digit}.`,
    ), cells: [cell] };
    if (found.includes(cell)) return { text: say("This one has its color already.", "Diese hat ihre Farbe schon."), cells: [cell] };
    if (found.some((other) => isPair(cell, other))) return null;
    const shared = [...board.houses.keys()].filter((house) => board.houses[house].includes(cell) && board.houses[house].some((c) => found.includes(c)));
    if (!shared.length) return { text: say(
      `This ${digit} shares no row, column or box with a colored one.`,
      `Diese ${digit} teilt keine Zeile, keine Spalte und keinen Block mit einer gefärbten.`,
    ), cells: [cell] };
    const count = (house: House) => board.cellsFor(digit, house).length;
    const house = shared.reduce((a, b) => (count(b) < count(a) ? b : a));
    return { text: say(
      `${capitalize(board.houseName(house))} has ${word(count(house))} places for the ${digit}, so these two aren't partners.`,
      `${capitalize(board.houseName(house))} hat ${word(count(house))} Plätze für die ${digit}, also sind diese zwei keine Partner.`,
    ), cells: [cell] };
  };
  return {
    stages: [
      stage("look", say(
        "Follow one digit at a time. Look for all the rows, columns and boxes where it has only two places.",
        "Verfolge eine Ziffer nach der anderen. Suche alle Zeilen, Spalten und Blöcke, in denen sie nur zwei Plätze hat.",
      )),
      stage(
        "look",
        say(
          `Take the ${digit}. Where a row, column or box has only two places for it, those two are partners: one is right, the other is wrong.`,
          `Nimm die ${digit}. Wo eine Zeile, eine Spalte oder ein Block nur zwei Plätze dafür hat, sind das Partner: Einer stimmt, der andere nicht.`,
        ),
        { focus: digit },
      ),
      stage("look", `${start}, ${say("their partners are yellow again, and so on.", "deren Partner wieder gelb und so weiter.")}`, {
        focus: digit,
        key: [{ cell: first, digit }],
        search: {
          ask: (found) => (found
            ? say(
              `Partners always have different colors. Tap a partner of any colored ${digit}.`,
              `Partner haben immer verschiedene Farben. Tippe einen Partner einer gefärbten ${digit} an.`,
            )
            : `${start}. ${say("Tap one.", "Tippe einen an.")}`),
          targets: rest.map((cell) => [cell]),
          objection: (cell, found) => objection(cell, [first, ...found.map((i) => rest[i])]),
        },
      }),
      stage("pattern", say(
        "Each line joins two partners. One of them is yellow and the other is green.",
        "Jede Linie verbindet zwei Partner. Einer davon ist gelb und der andere grün.",
      ), shown),
      why([
        {
          name: say("Yellow is right", "Gelb stimmt"),
          text: say(
            `If one yellow ${digit} is right, its partners are wrong, and so all yellow ones are right.`,
            `Stimmt eine gelbe ${digit}, sind ihre Partner falsch, und damit stimmen alle gelben.`,
          ),
          right: key,
          isChain: false,
        },
        {
          name: say("Green is right", "Grün stimmt"),
          text: say(
            `If one green ${digit} is right, all green ones are.` + (clash ? ` But two of them share ${clash.name}, and that can't be.` : ""),
            `Stimmt eine grüne ${digit}, stimmen alle grünen.` + (clash ? ` Aber zwei davon liegen ${clash.inside}, und das geht nicht.` : ""),
          ),
          right: other,
          isChain: false,
        },
      ], shown),
    ],
    ...(clash
      ? {
        task: say(`Cross out every green ${digit}.`, `Streiche jede grüne ${digit}.`),
        result: stage("result", say(
          `Green can't be right, and that crosses out every green ${digit}.`,
          `Grün kann nicht stimmen, und damit ist jede grüne ${digit} gestrichen.`,
        ), { ...shown, houses, eliminations }),
      }
      : {
        result: stage("result", say(
          `One of the colors is right, so a cell that sees both can't be ${digit}.`,
          `Eine der Farben stimmt, also kann ein Feld, das beide sieht, nicht ${digit} sein.`,
        ), {
          ...shown, eliminations,
          lines: eliminations.flatMap((gone) => seesBoth(gone).map((cause) => line("not-both", gone, cause))),
        }),
      }),
  };
};
