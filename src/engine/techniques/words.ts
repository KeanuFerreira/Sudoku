import { cellName, columnHouse, digitsIn, houseName, rowHouse } from "../grid";
import type { Cell, Digit, House, Mask } from "../grid";
import { say } from "../../language";

type Joiner = "and" | "or";

/** "3", "3 and 7", "2, 5 and 9" */
export const listOf = (items: readonly string[], joiner: Joiner = "and"): string =>
  items.length < 2 ? items.join() : `${items.slice(0, -1).join(", ")} ${say(joiner, joiner === "and" ? "und" : "oder")} ${items[items.length - 1]}`;

export const listDigits = (mask: Mask, joiner?: Joiner) => listOf(digitsIn(mask).map(String), joiner);

/** Like `listDigits`, but with runs of three or more shortened: "1 to 4 and 7". */
export function listRanges(mask: Mask): string {
  const digits = digitsIn(mask);
  const parts: string[] = [];
  for (let from = 0; from < digits.length; ) {
    let to = from;
    while (digits[to + 1] === digits[to] + 1) to++;
    if (to - from >= 2) parts.push(say(`${digits[from]} to ${digits[to]}`, `${digits[from]} bis ${digits[to]}`));
    else for (let i = from; i <= to; i++) parts.push(String(digits[i]));
    from = to + 1;
  }
  return listOf(parts);
}

/** "a 7", "an 8" */
export const aDigit = (digit: Digit) => say(`${digit === 8 ? "an" : "a"} ${digit}`, `eine ${digit}`);

/** Sizes of the patterns made of several cells or lines. */
export type Size = 2 | 3 | 4;
export const numberWord = (size: Size) => (say({ 2: "two", 3: "three", 4: "four" }, { 2: "zwei", 3: "drei", 4: "vier" }))[size];
/** "both", "all three", "all four" */
export const allOf = (size: Size) => say(
  (size === 2 ? "both" : `all ${numberWord(size)}`),
  (size === 2 ? "beide" : `alle ${numberWord(size)}`),
);

/** Where a cell is, once its house has been named: "column 4" in a row, "row 2" in a column. */
export const spotIn = (house: House, cell: Cell) =>
  house < 9 ? houseName(columnHouse(cell)) : house < 18 ? houseName(rowHouse(cell)) : cellName(cell);

/** For a name such as "the center box" at the start of a sentence. */
export const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
