import { cellName, columnOf, rowOf } from "../grid";
import type { Cell, Digit, House } from "../grid";

/** "a", "a and b" or "a, b and c". */
export const list = (items: readonly (string | number)[], joiner = "and"): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${joiner} ${items.at(-1)}`;

/** Names up to two cells; more would be hard to follow, so they are counted instead. */
export const cellList = (cells: readonly Cell[]): string =>
  cells.length > 2 ? `${cells.length} cells` : list(cells.map(cellName));

/** Says where in a house some cells are, right after the house was named: "column 2 or 5", "the 3 marked cells". */
export function spotsIn(house: House, cells: readonly Cell[]): string {
  if (house < 9) return `column ${list(cells.map((cell) => columnOf(cell) + 1), "or")}`;
  if (house < 18) return `row ${list(cells.map((cell) => rowOf(cell) + 1), "or")}`;
  return cells.length > 2 ? `the ${cells.length} marked cells` : list(cells.map(cellName), "or");
}

/** "a 7", but "an 8". */
export const aDigit = (digit: Digit): string => `${digit === 8 ? "an" : "a"} ${digit}`;

export const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "2", "2 and 3", "2 to 5" or "1, 4 and 6 to 9": runs of three or more are shortened. */
export function digitRanges(digits: readonly Digit[], joiner = "and"): string {
  const parts: string[] = [];
  for (let i = 0; i < digits.length; ) {
    let end = i;
    while (digits[end + 1] === digits[end] + 1) end++;
    if (end - i >= 2) parts.push(`${digits[i]} to ${digits[end]}`);
    else for (let k = i; k <= end; k++) parts.push(String(digits[k]));
    i = end + 1;
  }
  return list(parts, joiner);
}
