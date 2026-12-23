import type { Cell, Digit } from "../grid";
import { cellName } from "../grid";

/** "a", "a and b" or "a, b and c". */
export const list = (items: readonly (string | number)[], joiner = "and"): string =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${joiner} ${items.at(-1)}`;

/** Names up to two cells; more would be hard to follow, so they are counted instead. */
export const cellList = (cells: readonly Cell[]): string =>
  cells.length > 2 ? `${cells.length} cells` : list(cells.map(cellName));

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
