import type { Board, CellDigit, Step } from "../board";
import { CELLS, columnOf, digitsIn, DIGITS, has, rowOf } from "../grid";
import type { Cell } from "../grid";
import type { Lesson } from "./chapters";

/**
 * One way a pattern can turn out: the digits that are right then, in the order in which they follow from each other.
 * All ways together cover every case, and each of them rules out the same notes. That is why those can go.
 */
export type Way = readonly CellDigit[];

/** Every way the pattern of a step can turn out. */
export function waysOf(step: Step, board: Board): Way[] {
  const { key, other, houses, eliminations, placements } = step;
  switch (step.technique as Lesson) {
    case "pointing":
    case "claiming":
      return key.map((note) => [note]);
    case "naked-pair":
    case "naked-triple":
    case "naked-quad":
    case "hidden-pair":
    case "hidden-triple":
    case "hidden-quad":
      return combine(groupBy(key, ({ cell }) => cell), (a, b) => a.digit !== b.digit);
    case "x-wing":
    case "swordfish":
    case "jellyfish":
      return combine(groupBy(key, ({ cell }) => (houses[0] < 9 ? rowOf : columnOf)(cell)), (a, b) => !board.sees(a.cell, b.cell));
    case "skyscraper":
    case "two-string-kite":
      // The first line has its digit at the green end, or else at the yellow one, which moves the other line's to its green end.
      return [[other[0]], [key[0], other[1]]];
    case "simple-coloring":
      // Two of one color in the same row, column or box can't both be right. Then only the other color is left.
      return houses.length ? [key] : [key, other];
    case "xy-wing":
    case "xyz-wing":
      return key.map((note) => {
        const wing = other.find(({ cell, digit }) => digit !== note.digit && has(board.candidates[cell], note.digit));
        return wing ? [note, wing] : [note];
      });
    case "w-wing":
      return key.map((link) => [link, other.find(({ cell }) => board.sees(link.cell, cell))!]);
    case "xy-chain":
      return [[other[0]], [...key, other[1]]];
    case "unique-rectangle": {
      const named = [...other, ...eliminations];
      const extras = (cell: Cell) => digitsIn(board.candidates[cell]).map((digit) => ({ cell, digit })).filter((note) => !includes(named, note));
      if (!other.length) return extras(eliminations[0].cell).map((note) => [note]);
      if (!houses.length) return other.map((note) => [note]);
      return other.flatMap((locked, i) => extras(other[1 - i].cell).map((extra) => [locked, extra]));
    }
    case "bug-plus-one":
      return [placements];
  }
}

/** Whether a note is one of these. */
export const includes = (notes: readonly CellDigit[], { cell, digit }: CellDigit) =>
  notes.some((note) => note.cell === cell && note.digit === digit);

/** Whether a note is out once these digits are on the board. */
export const isRuledOutBy = (way: Way, { cell, digit }: CellDigit, board: Board) =>
  way.some((right) => (right.cell === cell ? right.digit !== digit : right.digit === digit && board.sees(right.cell, cell)));

/**
 * Whether a note can be right together with these digits, as far as one look tells: every other cell still has a note, and
 * every row, column and box a place for each digit.
 */
export function worksWith(way: Way, note: CellDigit, board: Board) {
  if (isRuledOutBy(way, note, board)) return false;
  const next = board.clone();
  for (const { cell, digit } of [...way, note]) next.place(cell, digit);
  return CELLS.every((cell) => next.values[cell] || next.candidates[cell])
    && next.houses.every((cells) => DIGITS.every((digit) => cells.some((cell) => next.values[cell] === digit || next.allows(cell, digit))));
}

function groupBy(notes: readonly CellDigit[], keyOf: (note: CellDigit) => number): CellDigit[][] {
  const groups = new Map<number, CellDigit[]>();
  for (const note of notes) groups.set(keyOf(note), [...(groups.get(keyOf(note)) ?? []), note]);
  return [...groups.values()];
}

/** Every way to take one note from each group so that all of them can be right together. */
function combine(groups: readonly CellDigit[][], canBoth: (a: CellDigit, b: CellDigit) => boolean): CellDigit[][] {
  const [first, ...rest] = groups;
  if (!first) return [[]];
  return first.flatMap((note) =>
    combine(rest.map((group) => group.filter((next) => canBoth(note, next))), canBoth).map((way) => [note, ...way]));
}
