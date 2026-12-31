import { makeStep } from "../board";
import type { Board, Finder, Step } from "../board";
import {
  bit, boxHouse, boxOf, cellAt, cellName, CELLS, columnHouse, columnOf, digitsIn, houseName, HOUSES, rowHouse, rowOf,
  sizeOf,
} from "../grid";
import type { Cell, Digit, House, Mask } from "../grid";
import { notesOf, notesSeeing, twoSpots } from "./patterns";
import { capitalize, listDigits } from "./words";
import { say } from "../../language";

/** Four cells going around a rectangle, so neighbors in the list share a row or column. */
type Corners = readonly [Cell, Cell, Cell, Cell];

/** Every rectangle that lies in exactly two rows, two columns and two boxes. */
const RECTANGLES: readonly Corners[] = CELLS.flatMap((from) =>
  CELLS.filter((to) => rowOf(to) > rowOf(from) && columnOf(to) > columnOf(from))
    .map((to): Corners => [from, cellAt(rowOf(from), columnOf(to)), to, cellAt(rowOf(to), columnOf(from))])
    .filter((corners) => new Set(corners.map(boxOf)).size === 2),
);

interface Rectangle {
  corners: Corners;
  /** Two digits that are the only notes in at least two corners. */
  pair: Mask;
}

export const uniqueRectangle: Finder = (board) => {
  const rectangles: Rectangle[] = [];
  for (const corners of RECTANGLES) {
    const pair = sharedPair(board, corners);
    if (pair) rectangles.push({ corners, pair });
  }
  for (const find of [oneOpenCorner, sharedExtraDigit, lockedDigit]) {
    for (const rectangle of rectangles) {
      const step = find(board, rectangle);
      if (step) return step;
    }
  }
  return null;
};

/** The two notes shared by at least two corners, or 0 when there is no such pair or a corner is filled. */
function sharedPair({ candidates }: Board, corners: Corners): Mask {
  let pair = 0;
  for (let i = 0; i < 4; i++) {
    const notes = candidates[corners[i]];
    if (!notes) return 0;
    if (sizeOf(notes) !== 2) continue;
    for (let j = i + 1; j < 4; j++) if (candidates[corners[j]] === notes) pair = notes;
  }
  return pair;
}

const rectangleNudge = (pair: Mask) => say(
  `Look for four cells in a rectangle that share the notes ${listDigits(pair)}.`,
  `Suche vier Felder in einem Rechteck, die alle die Notizen ${listDigits(pair)} haben.`,
);
const pairNotes = (pair: Mask, cells: readonly Cell[]) => digitsIn(pair).flatMap((digit) => notesOf(digit, cells));

/** Type 1: three corners hold only the pair, so the fourth can hold neither digit. */
function oneOpenCorner({ candidates }: Board, { corners, pair }: Rectangle): Step | null {
  const [open, ...others] = corners.filter((cell) => candidates[cell] !== pair);
  if (others.length || !(candidates[open] & pair)) return null;
  const removed = candidates[open] & pair;
  const either = listDigits(removed, "or");
  const [first, second] = digitsIn(removed);
  return makeStep({
    technique: "unique-rectangle",
    eliminations: pairNotes(removed, [open]),
    key: pairNotes(pair, corners.filter((cell) => cell !== open)),
    nudge: rectangleNudge(pair),
    explanation:
      say(
        `Three corners of this rectangle are ${digitsIn(pair).join(" or ")}. If ${cellName(open)} were ${either} too, ` +
        `the two digits could trade places in all four corners and the puzzle would have two solutions. ` +
        `It has only one, so that cell can't be ${either}.`,
        `In drei Ecken dieses Rechtecks steht ${listDigits(pair, "or")}. Stünde auch in ${cellName(open)} ${either}, ` +
        `könnten die beiden Ziffern in allen vier Ecken die Plätze tauschen, und das Rätsel hätte zwei Lösungen. ` +
        `Es hat aber nur eine, also kann dort ${second ? `weder ${first} noch ${second}` : `keine ${first}`} stehen.`,
      ),
  });
}

/** Type 2: the other two corners share one extra digit, and one of them must hold it. */
function sharedExtraDigit(board: Board, { corners, pair }: Rectangle): Step | null {
  const { candidates } = board;
  const others = corners.filter((cell) => candidates[cell] !== pair);
  if (others.length !== 2 || candidates[others[0]] !== candidates[others[1]]) return null;
  const extra = candidates[others[0]] & ~pair;
  if (sizeOf(extra) !== 1 || candidates[others[0]] !== (pair | extra)) return null;
  const [digit] = digitsIn(extra);
  const eliminations = notesSeeing(board, digit, others);
  if (!eliminations.length) return null;
  return makeStep({
    technique: "unique-rectangle",
    eliminations,
    key: pairNotes(pair, corners),
    other: notesOf(digit, others),
    nudge: rectangleNudge(pair),
    explanation:
      say(
        `If neither green ${digit} were right, all four corners would be ${digitsIn(pair).join(" or ")}. ` +
        `The two digits could then trade places and the puzzle would have two solutions. ` +
        `It has only one, so one green ${digit} is right, and any cell that sees both can't be ${digit}.`,
        `Wäre keine der grünen ${digit}en richtig, stünde in allen vier Ecken ${listDigits(pair, "or")}. ` +
        `Dann könnten die beiden Ziffern die Plätze tauschen, und das Rätsel hätte zwei Lösungen. ` +
        `Es hat aber nur eine, also stimmt eine grüne ${digit}, und ein Feld, das beide sieht, kann keine ${digit} haben.`,
      ),
  });
}

/** Type 4: one digit of the pair must go in one of the other two corners, so the other digit fits in neither. */
function lockedDigit(board: Board, { corners, pair }: Rectangle): Step | null {
  const { candidates } = board;
  const open = corners.filter((cell) => candidates[cell] !== pair);
  if (open.length !== 2) return null;
  for (const locked of digitsIn(pair)) {
    const [digit] = digitsIn(pair & ~bit(locked));
    const eliminations = notesOf(digit, open.filter((cell) => board.allows(cell, digit)));
    const house = eliminations.length ? houseWithOnly(board, locked, open) : undefined;
    if (house === undefined) continue;
    return makeStep({
      technique: "unique-rectangle",
      eliminations,
      key: pairNotes(pair, corners.filter((cell) => !open.includes(cell))),
      other: notesOf(locked, open),
      houses: [house],
      nudge: rectangleNudge(pair),
      explanation:
        say(
          `In ${houseName(house)}, one of the green ${locked}s must be right. If the other green cell were ${digit}, ` +
          `the two digits could trade places in all four corners and the puzzle would have two solutions. ` +
          `It has only one, so ${digit} fits in neither green cell.`,
          `${capitalize(board.inHouse(house))} muss eine der grünen ${locked}en stimmen. Stünde im anderen grünen Feld eine ${digit}, ` +
          `könnten die beiden Ziffern in allen vier Ecken die Plätze tauschen, und das Rätsel hätte zwei Lösungen. ` +
          `Es hat aber nur eine, also passt die ${digit} in keines der grünen Felder.`,
        ),
    });
  }
  return null;
}

/** A house where the digit fits in the two given cells and nowhere else. */
const houseWithOnly = (board: Board, digit: Digit, [a, b]: readonly Cell[]): House | undefined =>
  [rowHouse, columnHouse, boxHouse]
    .filter((houseOf) => houseOf(a) === houseOf(b))
    .map((houseOf) => houseOf(a))
    .find((house) => {
      const spots = twoSpots(board, digit, house);
      return spots?.includes(a) && spots.includes(b);
    });

export const bugPlusOne: Finder = (board) => {
  const { candidates } = board;
  let odd = -1;
  for (const cell of CELLS) {
    if (board.values[cell] || sizeOf(candidates[cell]) === 2) continue;
    if (odd >= 0 || sizeOf(candidates[cell]) !== 3) return null;
    odd = cell;
  }
  if (odd < 0) return null;
  const digit = digitsIn(candidates[odd]).find((d) => everyDigitHasTwoSpots(candidates, odd, bit(d)));
  if (!digit) return null;
  const box = boxHouse(odd);
  return makeStep({
    technique: "bug-plus-one",
    placements: [{ cell: odd, digit }],
    key: notesOf(digit, board.cellsFor(digit, box)),
    houses: [box],
    nudge: say(
      "All empty cells but one are down to two notes. Look at the odd one out.",
      "Alle leeren Felder bis auf eines haben nur noch zwei Notizen. Sieh dir dieses eine an.",
    ),
    explanation:
      say(
        `Every empty cell has two notes, except ${cellName(odd)} with three. ` +
        `The extra one is ${digit}: it has three spots in ${houseName(box)}, while every other digit has two. ` +
        `Without it, all the notes could be swapped for a second solution. The puzzle has only one, so ${digit} goes there.`,
        `Jedes leere Feld hat zwei Notizen, nur das in ${cellName(odd)} hat drei. ` +
        `Die überzählige ist die ${digit}: Sie hat ${board.inHouse(box)} drei Plätze, jede andere Ziffer nur zwei. ` +
        `Ohne sie ließen sich alle Notizen zu einer zweiten Lösung vertauschen. Das Rätsel hat aber nur eine, also gehört die ${digit} dorthin.`,
      ),
  });
};

/** Checks the board as if `without` were gone from the odd cell. */
function everyDigitHasTwoSpots(candidates: readonly Mask[], odd: Cell, without: Mask) {
  return HOUSES.every((house) => {
    let once = 0;
    let twice = 0;
    let more = 0;
    for (const cell of house) {
      const notes = cell === odd ? candidates[cell] & ~without : candidates[cell];
      more |= twice & notes;
      twice |= once & notes;
      once |= notes;
    }
    return !more && once === twice;
  });
}
