import type { CellDigit } from "../../board";
import { ALL_DIGITS, bit, digitsIn, sizeOf } from "../../grid";
import type { Cell } from "../../grid";
import { twoSpots } from "../../techniques/patterns";
import { candidatesIn } from "../../techniques/subsets";
import { aDigit, capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, cellsWithNotes, digitsOf, line, oneGreenIsRight, searchFor, sightLines, stage, why, word } from "./stage";
import type { Case, Explainer, Objection } from "./stage";

/** XY-Wing and XYZ-Wing. */
export const wing: Explainer = (step, board) => {
  const { key, other } = step;
  const { digit } = other[0];
  const isThree = key.length === 3;
  const ways = waysOf(step, board);
  const pushed = ways.filter((way) => way.length === 2);
  const [x, y] = pushed.map(([from]) => from.digit);
  // Each digit of the yellow cell that would push a wing to the shared digit, and the note it takes there.
  const lines = pushed.map(([from, to]) => line("not-both", from, { cell: to.cell, digit: from.digit }));
  const cases = ways.map((right, i): Case => {
    const [{ digit: first }] = right;
    const start = i ? `Say it is ${first}.` : `Say the yellow cell is ${first}.`;
    return {
      name: `It is ${first}`,
      text: `${start} Then ${right.length === 1 ? `the ${first} is in the yellow cell itself.` : `the green cell with the ${first} has to be ${digit}.`}`,
      right,
      isChain: true,
    };
  });
  const digits = digitsOf([...key, ...other]);
  const clue = isThree
    ? `One cell has ${listDigits(digits)}. It sees two cells with two of these each, but not the same two.`
    : `The colored cells have only ${listDigits(digits)}. Three of them are all different, and one sees both others.`;
  const objection = (cell: Cell) => {
    const notes = board.candidates[cell];
    const [stranger] = digitsIn(notes & ~digits);
    if (stranger) return `This cell has ${aDigit(stranger)}, which isn't one of the three digits.`;
    if (!isThree && sizeOf(notes) === 3) return "This cell has three notes.";
    return "No two others go together with this cell.";
  };
  const shown = { key, other };
  const result = oneGreenIsRight(step, shown);
  return {
    stages: [
      isThree
        ? stage("look", "Look for a cell with three notes that sees cells with two of them.", { area: cellsWithNotes(board, 2, 3) })
        : stage("look", "Look only at the cells with two notes. Start with one that sees many of the others.", { area: cellsWithNotes(board, 2) }),
      stage("look", clue, {
        area: cellsWithNotes(board, 2, isThree ? 3 : 2).filter((cell) => !(board.candidates[cell] & ~digits)),
        search: searchFor(
          `${clue} Which three? Tap them.`,
          cellsIn([...key, ...other]).map((cell) => [cell]),
          (cell) => ({ text: objection(cell), cells: [cell] }),
        ),
      }),
      stage(
        "pattern",
        `The yellow cell is ${listDigits(digitsOf(key), "or")}. It sees both green cells: one is ${x} or ${digit}, the other is ${y} or ${digit}.`,
        { ...shown, lines },
      ),
      why(cases, shown),
    ],
    result: isThree
      ? {
        ...result,
        text: `At least one of the three cells is ${digit}, so a cell that sees all three can't be ${digit}.`,
        lines: sightLines(step, [{ cell: key[0].cell, digit }, ...other]),
      }
      : result,
  };
};

export const wWing: Explainer = (step, board) => {
  const { key, other, houses } = step;
  const { digit } = other[0];
  const linked = key[0].digit;
  const ways = waysOf(step, board);
  const lines = [
    line("one", key[0], key[1]),
    ...ways.map(([link, end]) => line("not-both", link, { cell: end.cell, digit: linked })),
  ];
  const pair = bit(linked) | bit(digit);
  const twins = cellsIn(other);
  const shown = { key, other };
  const start = `There are two cells with only ${listDigits(pair)} that don't see each other.`;
  const between = `Look for a row, column or box where the ${linked} has only two places, one in sight of each green cell.`;
  const objection = (cell: Cell) => {
    if (twins.includes(cell)) return "This is one of the green cells.";
    if (!board.allows(cell, linked)) return `There is no ${linked} in this cell.`;
    const seen = twins.filter((twin) => board.sees(cell, twin)).length;
    if (!seen) return `This ${linked} sees neither of the green cells.`;
    const home = [...board.houses.keys()].find((house) => twoSpots(board, linked, house)?.includes(cell));
    return home === undefined
      ? `Its row, column and box all have more than two places for the ${linked}.`
      : `The other ${linked} in ${board.houseName(home)} ${seen === 2 ? "sees neither green cell" : "doesn't see the other green cell"}.`;
  };
  return {
    stages: [
      stage("look", "Look for two cells with the same two notes that don't see each other.", { area: cellsWithNotes(board, 2) }),
      stage("look", start, {
        search: searchFor(`${start} Where are they? Tap them.`, twins.map((cell) => [cell]), (cell) => ({
          text: "This cell has other notes.",
          cells: [cell],
        })),
      }),
      stage("look", between, {
        focus: linked,
        other: candidatesIn(board, twins, pair),
        search: searchFor(`${between} Tap the two.`, cellsIn(key).map((cell) => [cell]), (cell) => ({ text: objection(cell), cells: [cell] })),
      }),
      stage(
        "pattern",
        `${capitalize(board.inHouse(houses[0]))}, the ${linked} has only two places, the yellow ones. Each of them sees one of the green cells.`,
        { houses, ...shown, lines },
      ),
      why(ways.map((right, i) => ({
        name: i ? "The other way" : "One way",
        text: `Say this yellow ${linked} is right. Then the green cell that it sees can't be ${linked}, so it is ${digit}.`,
        right,
        isChain: true,
      })), { houses, ...shown }),
    ],
    result: oneGreenIsRight(step, shown),
  };
};

export const xyChain: Explainer = (step, board) => {
  const { key, other } = step;
  const [start, end] = other;
  const { digit } = start;
  const chain = [...key.map(({ cell }) => cell), end.cell];
  // Each forced digit pushes the same digit out of the next cell.
  const lines = key.map((note, i) => line("not-both", note, { cell: chain[i + 1], digit: note.digit }));
  const isEnd = (note: CellDigit) => other.some(({ cell }) => cell === note.cell) && note.digit === digit;
  const inner = candidatesIn(board, chain, ALL_DIGITS).filter((note) => !isEnd(note));
  const [stays, moves] = waysOf(step, board);
  const [{ digit: first }] = key;
  const beginning = `The chain starts in the framed cell. Say it isn't ${digit}. Then it is ${first}.`;
  const next = (forced: number) => `Which cell with two notes can't be ${forced} then? Tap it.`;
  const objection = (cell: Cell, found: number): Objection | null => {
    const [last, { digit: forced }] = [chain[found], key[found]];
    if (cell === chain[found + 1]) return null;
    const text = cell === chain[0]
      ? "This is where the chain starts."
      : sizeOf(board.candidates[cell]) !== 2
        ? `This cell has ${word(sizeOf(board.candidates[cell]))} notes. The chain only uses cells with two.`
        : !board.sees(last, cell)
          ? "The last cell of the chain doesn't see this one."
          : !board.allows(cell, forced)
            ? `There is no ${forced} in this cell.`
            : `That one can't be ${forced} either, but this chain goes on in another cell.`;
    return { text, cells: [cell] };
  };
  return {
    stages: [
      stage("look", "Look only at the cells with two notes. Walk from one to the next that it sees and shares a digit with.", {
        area: cellsWithNotes(board, 2),
      }),
      stage("look", beginning, {
        area: cellsWithNotes(board, 2),
        key: [key[0]],
        other: [start],
        search: {
          ask: (found) => (found ? `So this one is ${key[found]?.digit}. ${next(key[found]?.digit)}` : `${beginning} ${next(first)}`),
          targets: chain.slice(1).map((cell) => [cell]),
          objection: (cell, found) => objection(cell, found.length),
        },
      }),
      stage(
        "pattern",
        `These ${word(chain.length)} cells make a chain: each sees the next one and shares a digit with it. Both ends have ${aDigit(digit)}.`,
        { key: inner, other, lines },
      ),
      why([
        { name: `It is ${digit}`, text: `Take the cell at one end. Say it is ${digit}.`, right: stays, isChain: false },
        {
          name: `It is ${first}`,
          text: `Say it is ${first}. Then the next cell can't be, and so on down the chain: ${moves.map((note) => note.digit).join(", ")}.`,
          right: moves,
          isChain: true,
        },
      ], { key: inner, other }),
    ],
    result: oneGreenIsRight(step, { area: chain }),
  };
};
