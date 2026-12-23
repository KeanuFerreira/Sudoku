/** One of the 81 squares, 0...80, left to right and top to bottom. */
export type Cell = number;
/** 1...9 */
export type Digit = number;
/** A set of digits as bits: bit `d - 1` stands for digit `d`. */
export type Mask = number;
/** A row, column or box as an index into `HOUSES`: rows 0-8, columns 9-17, boxes 18-26. */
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

/** True when two different cells share a row, column or box. */
export const sees = (a: Cell, b: Cell) =>
  a !== b && (rowOf(a) === rowOf(b) || columnOf(a) === columnOf(b) || boxOf(a) === boxOf(b));

/** The 20 cells each cell sees. */
export const PEERS: readonly (readonly Cell[])[] = CELLS.map((cell) => CELLS.filter((other) => sees(cell, other)));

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

/** Digits already used in the cell's row, column and box, not counting the cell itself. */
export function digitsSeenBy(cell: Cell, values: Values): Mask {
  let mask = 0;
  for (const peer of PEERS[cell]) if (values[peer]) mask |= bit(values[peer]);
  return mask;
}

/** Cells whose digit is repeated in their row, column or box. */
export const conflictsIn = (values: Values): Cell[] =>
  CELLS.filter((cell) => values[cell] && has(digitsSeenBy(cell, values), values[cell]));

// Names for people

const BOX_NAMES = [
  "top-left", "top-middle", "top-right",
  "middle-left", "center", "middle-right",
  "bottom-left", "bottom-middle", "bottom-right",
];
/** "row 4", "column 7" or "the top-left box". */
export const houseName = (house: House) =>
  house < 9 ? `row ${house + 1}` : house < 18 ? `column ${house - 8}` : `the ${BOX_NAMES[house - 18]} box`;
/** "row 4, column 7" */
export const cellName = (cell: Cell) => `row ${rowOf(cell) + 1}, column ${columnOf(cell) + 1}`;
