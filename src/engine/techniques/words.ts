import { cellName, columnOf, digitsIn, rowOf } from "../grid";
import type { Cell, Digit, House, Mask } from "../grid";

type Joiner = "and" | "or";

/** "3", "3 and 7", "2, 5 and 9" */
export const listOf = (items: readonly string[], joiner: Joiner = "and") =>
  items.length < 2 ? items.join() : `${items.slice(0, -1).join(", ")} ${joiner} ${items[items.length - 1]}`;

export const listDigits = (mask: Mask, joiner?: Joiner) => listOf(digitsIn(mask).map(String), joiner);

/** Like `listDigits`, but with runs of three or more shortened: "1 to 4 and 7". */
export function listRanges(mask: Mask): string {
  const digits = digitsIn(mask);
  const parts: string[] = [];
  for (let from = 0; from < digits.length; ) {
    let to = from;
    while (digits[to + 1] === digits[to] + 1) to++;
    if (to - from >= 2) parts.push(`${digits[from]} to ${digits[to]}`);
    else for (let i = from; i <= to; i++) parts.push(String(digits[i]));
    from = to + 1;
  }
  return listOf(parts);
}

/** "a 7", "an 8" */
export const aDigit = (digit: Digit) => `${digit === 8 ? "an" : "a"} ${digit}`;

/** Sizes of the patterns made of several cells or lines. */
export type Size = 2 | 3 | 4;
export const numberWord = (size: Size) => ({ 2: "two", 3: "three", 4: "four" })[size];
/** "both", "all three", "all four" */
export const allOf = (size: Size) => (size === 2 ? "both" : `all ${numberWord(size)}`);

/** Where a cell is, once its house has been named: "column 4" in a row, "row 2" in a column. */
export const spotIn = (house: House, cell: Cell) =>
  house < 9 ? `column ${columnOf(cell) + 1}` : house < 18 ? `row ${rowOf(cell) + 1}` : cellName(cell);

/** For a name such as "the center box" at the start of a sentence. */
export const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
