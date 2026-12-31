import { say } from "../language";

/** One of the 81 squares, 0...80, left to right and top to bottom. */
export type Cell = number;
/** 1...9 */
export type Digit = number;
/** A set of digits as bits: bit `d - 1` stands for digit `d`. */
export type Mask = number;
/** A group of nine cells by its number: rows 0-8, columns 9-17, boxes 18-26, and from 27 on what a game mode adds. */
export type House = number;
/** 81 digits, 0 for empty. */
export type Values = readonly number[];

export const ALL_DIGITS: Mask = 0x1ff;
export const DIGITS: readonly Digit[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
export const CELLS: readonly Cell[] = Array.from({ length: 81 }, (_, i) => i);

export const rowOf = (cell: Cell) => Math.floor(cell / 9);
export const columnOf = (cell: Cell) => cell % 9;
export const boxOf = (cell: Cell) => Math.floor(rowOf(cell) / 3) * 3 + Math.floor(columnOf(cell) / 3);
export const cellAt = (row: number, column: number): Cell => row * 9 + column;

export const rowHouse = (cell: Cell): House => rowOf(cell);
export const columnHouse = (cell: Cell): House => 9 + columnOf(cell);
export const boxHouse = (cell: Cell): House => 18 + boxOf(cell);

const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const HOUSES: readonly (readonly Cell[])[] = [
  ...nine.map((row) => nine.map((i) => cellAt(row, i))),
  ...nine.map((column) => nine.map((i) => cellAt(i, column))),
  ...nine.map((box) => CELLS.filter((cell) => boxOf(cell) === box)),
];

// Digit sets

export const bit = (digit: Digit): Mask => 1 << (digit - 1);
export const has = (mask: Mask, digit: Digit) => (mask & bit(digit)) !== 0;
export const maskOf = (digits: Iterable<Digit>): Mask => {
  let mask = 0;
  for (const digit of digits) mask |= bit(digit);
  return mask;
};

const DIGITS_IN: readonly (readonly Digit[])[] = Array.from({ length: 512 }, (_, mask) =>
  DIGITS.filter((digit) => mask & bit(digit)),
);
/** The digits of a set in ascending order. The array is shared; do not change it. */
export const digitsIn = (mask: Mask) => DIGITS_IN[mask];
export const sizeOf = (mask: Mask) => DIGITS_IN[mask].length;

// Grids

/** Reads 81 characters: 1-9 are digits, `.` or `0` is empty, whitespace is ignored. */
export function parseGrid(text: string): number[] {
  const characters = text.replace(/\s/g, "");
  if (!/^[0-9.]{81}$/.test(characters)) throw new Error("A grid needs exactly 81 digits or dots");
  return Array.from(characters, (c) => (c === "." ? 0 : Number(c)));
}
export const formatGrid = (values: Values) => values.map((v) => v || ".").join("");

// Names for people

const BOX_NAMES = say(
  [
    "the top-left box", "the top-middle box", "the top-right box",
    "the middle-left box", "the center box", "the middle-right box",
    "the bottom-left box", "the bottom-middle box", "the bottom-right box",
  ],
  [
    "der Block oben links", "der Block oben in der Mitte", "der Block oben rechts",
    "der Block links in der Mitte", "der Block in der Mitte", "der Block rechts in der Mitte",
    "der Block unten links", "der Block unten in der Mitte", "der Block unten rechts",
  ],
);
/** "row 4", "column 7" or "the top-left box". */
export const houseName = (house: House) =>
  house < 9 ? rowName(house) : house < 18 ? columnName(house - 9) : BOX_NAMES[house - 18];
const rowName = (row: number) => `${say("row", "Zeile")} ${row + 1}`;
const columnName = (column: number) => `${say("column", "Spalte")} ${column + 1}`;
/** "row 4, column 7" */
export const cellName = (cell: Cell) => `${rowName(rowOf(cell))}, ${columnName(columnOf(cell))}`;
