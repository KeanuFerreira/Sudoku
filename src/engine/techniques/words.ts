import { digitsIn } from "../grid";
import type { Digit, Mask } from "../grid";

/** "3", "3 and 7", "2, 5 and 9" */
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join() : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

export const listDigits = (mask: Mask) => listOf(digitsIn(mask).map(String));

/** "a 7", "an 8" */
export const aDigit = (digit: Digit) => `${digit === 8 ? "an" : "a"} ${digit}`;

/** Sizes of the patterns made of several cells or lines. */
export type Size = 2 | 3 | 4;
export const numberWord = (size: Size) => ({ 2: "two", 3: "three", 4: "four" })[size];
/** "both", "all three", "all four" */
export const allOf = (size: Size) => (size === 2 ? "both" : `all ${numberWord(size)}`);

/** For a name such as "the center box" at the start of a sentence. */
export const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
