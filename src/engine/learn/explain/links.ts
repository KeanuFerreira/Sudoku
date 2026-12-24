import type { CellDigit } from "../../board";
import { boxHouse, columnHouse, rowHouse } from "../../grid";
import type { Cell, House } from "../../grid";
import { notesOf, twoSpots } from "../../techniques/patterns";
import { capitalize } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, kindOf, line, oneGreenIsRight, placesIn, searchFor, stage, why, word } from "./stage";
import type { Explainer, Line, Objection } from "./stage";

/** Skyscraper and Two-String Kite: two lines with two places each, joined at one end. */
export const joinedLines: Explainer = (step, board) => {
  const { key: near, other: far, houses } = step;
  const { digit } = near[0];
  const [a, b] = houses.map(board.houseName);
  const isKite = step.technique === "two-string-kite";
  const base = kindOf(houses[0]);
  const joint = [rowHouse, columnHouse, boxHouse].find((houseOf) => houseOf(near[0].cell) === houseOf(near[1].cell))!(near[0].cell);
  const clue = isKite
    ? `Take the ${digit}. One row and one column have only two places for it, and one end of each is in the same box.`
    : `Take the ${digit}. Two ${base}s have only two places for it, and one end of each is in the same ${kindOf(joint)}.`;
  const shown = { focus: digit, key: near, other: far };
  const lines = [line("one", near[0], far[0]), line("one", near[1], far[1])];
  const [stays, moves] = waysOf(step, board);
  const alone = (house: House, partner: string): Objection => ({
    text: `${capitalize(board.houseName(house))} has only two places too, but no ${partner} goes with it.`,
    cells: board.houses[house],
  });
  const objection = (cell: Cell): Objection => {
    const [row, column] = [rowHouse(cell), columnHouse(cell)];
    if (!isKite) {
      const house = base === "row" ? row : column;
      return placesIn(board, digit, house, 2) ?? alone(house, `other ${base}`);
    }
    const [inRow, inColumn] = [row, column].map((house) => placesIn(board, digit, house, 2));
    if (!inRow) return alone(row, "column");
    if (!inColumn) return alone(column, "row");
    // One of the two is enough to say. The one with more to see comes first.
    return board.cellsFor(digit, row).length ? inRow : inColumn;
  };
  return {
    stages: [
      stage("look", `Follow one digit at a time. Look for ${isKite ? "a row and a column" : "two rows, or two columns,"} where it has only two places.`),
      stage("look", clue, {
        focus: digit,
        search: searchFor(`${clue} Which ${isKite ? "ones" : `${base}s`}? Tap them.`, houses.map((house) => board.houses[house]), objection),
      }),
      stage(
        "pattern",
        `The ${digit} has two places in ${a} and two in ${b}. The yellow ones share ${isKite ? "a box" : board.houseName(joint)}, so only one can be right.`,
        { ...shown, houses, lines },
      ),
      why([
        { name: "It is right", text: `Take the green ${digit} in ${a}. Say it is right.`, right: stays, isChain: false },
        {
          name: "It is wrong",
          text: `Say it is wrong. Then ${a} takes its yellow ${digit}, so ${b} takes its green one.`,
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
  const clash = houses.length ? board.houseName(houses[0]) : null;
  const seesBoth = (gone: CellDigit) => [key, other].map((color) => color.find(({ cell }) => board.sees(cell, gone.cell))!);
  const start = `Start with the yellow ${digit}. Its partners are green`;
  /** What keeps a note from being the partner of a colored one. */
  const objection = (cell: Cell, found: readonly Cell[]): Objection | null => {
    if (!board.allows(cell, digit)) return { text: `There is no ${digit} in this cell.`, cells: [cell] };
    if (found.includes(cell)) return { text: "This one has its color already.", cells: [cell] };
    if (found.some((other) => isPair(cell, other))) return null;
    const shared = [...board.houses.keys()].filter((house) => board.houses[house].includes(cell) && board.houses[house].some((c) => found.includes(c)));
    if (!shared.length) return { text: `This ${digit} shares no row, column or box with a colored one.`, cells: [cell] };
    const count = (house: House) => board.cellsFor(digit, house).length;
    const house = shared.reduce((a, b) => (count(b) < count(a) ? b : a));
    return { text: `${capitalize(board.houseName(house))} has ${word(count(house))} places for the ${digit}, so these two aren't partners.`, cells: [cell] };
  };
  return {
    stages: [
      stage("look", "Follow one digit at a time. Look for all the rows, columns and boxes where it has only two places."),
      stage(
        "look",
        `Take the ${digit}. Where a row, column or box has only two places for it, those two are partners: one is right, the other is wrong.`,
        { focus: digit },
      ),
      stage("look", `${start}, their partners are yellow again, and so on.`, {
        focus: digit,
        key: [{ cell: first, digit }],
        search: {
          ask: (found) => (found ? `Partners always have different colors. Tap a partner of any colored ${digit}.` : `${start}. Tap one.`),
          targets: rest.map((cell) => [cell]),
          objection: (cell, found) => objection(cell, [first, ...found.map((i) => rest[i])]),
        },
      }),
      stage("pattern", "Each line joins two partners. One of them is yellow and the other is green.", shown),
      why([
        { name: "Yellow is right", text: `If one yellow ${digit} is right, its partners are wrong, and so all yellow ones are right.`, right: key, isChain: false },
        {
          name: "Green is right",
          text: `If one green ${digit} is right, all green ones are.` + (clash ? ` But two of them share ${clash}, and that can't be.` : ""),
          right: other,
          isChain: false,
        },
      ], shown),
    ],
    ...(clash
      ? {
        task: `Cross out every green ${digit}.`,
        result: stage("result", `Green can't be right, and that crosses out every green ${digit}.`, { ...shown, houses, eliminations }),
      }
      : {
        result: stage("result", `One of the colors is right, so a cell that sees both can't be ${digit}.`, {
          ...shown, eliminations,
          lines: eliminations.flatMap((gone) => seesBoth(gone).map((cause) => line("not-both", gone, cause))),
        }),
      }),
  };
};
