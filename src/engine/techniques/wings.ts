import { makeStep } from "../board";
import type { Board, CellDigit, Finder } from "../board";
import { bit, CELLS, cellName, digitsIn, sizeOf } from "../grid";
import type { Cell, Digit } from "../grid";
import { notesOf, notesSeeing, twoSpots } from "./patterns";
import { listDigits } from "./words";

interface Wing {
  pivot: Cell;
  pincers: [Cell, Cell];
  /** The digit that ends up in one of the wing's cells. */
  digit: Digit;
  eliminations: CellDigit[];
}

/** A pivot with two or three notes that sees two cells with two notes each, together made of just three digits. */
function findWing(board: Board, pivotSize: 2 | 3): Wing | null {
  const { candidates } = board;
  for (const pivot of CELLS) {
    const notes = candidates[pivot];
    if (sizeOf(notes) !== pivotSize) continue;
    const peers = board.peers[pivot];
    for (let i = 0; i < peers.length; i++) {
      const a = candidates[peers[i]];
      if (sizeOf(a) !== 2 || !(a & notes)) continue;
      for (let j = i + 1; j < peers.length; j++) {
        const b = candidates[peers[j]];
        if (sizeOf(b) !== 2 || (pivotSize === 2 ? a ^ b : a | b) !== notes) continue;
        // Three cells that all see each other are a Naked Triple.
        if (board.sees(peers[i], peers[j])) continue;
        const pincers: [Cell, Cell] = [peers[i], peers[j]];
        const [digit] = digitsIn(a & b);
        const eliminations = notesSeeing(board, digit, pivotSize === 2 ? pincers : [pivot, ...pincers]);
        if (eliminations.length) return { pivot, pincers, digit, eliminations };
      }
    }
  }
  return null;
}

export const xyWing: Finder = (board) => {
  const wing = findWing(board, 2);
  if (!wing) return null;
  const { pivot, pincers, digit, eliminations } = wing;
  const notes = board.candidates[pivot];
  const [x, y] = digitsIn(notes);
  return makeStep({
    technique: "xy-wing",
    eliminations,
    key: [{ cell: pivot, digit: x }, { cell: pivot, digit: y }],
    other: notesOf(digit, pincers),
    nudge: `Look for three cells with two notes each, made from ${listDigits(notes | bit(digit))}.`,
    explanation:
      `The yellow cell, ${cellName(pivot)}, is either ${x} or ${y}. ` +
      `If it is ${x}, one green ${digit} must be right. If it is ${y}, the other one must be. ` +
      `So any cell that sees both green ${digit}s can't be ${digit}.`,
  });
};

export const xyzWing: Finder = (board) => {
  const wing = findWing(board, 3);
  if (!wing) return null;
  const { pivot, pincers, digit, eliminations } = wing;
  const notes = board.candidates[pivot];
  const [x, y] = digitsIn(notes).filter((d) => d !== digit);
  return makeStep({
    technique: "xyz-wing",
    eliminations,
    key: digitsIn(notes).map((d) => ({ cell: pivot, digit: d })),
    other: notesOf(digit, pincers),
    nudge: `Look for a cell with the notes ${listDigits(notes)}, and two cells near it that share them.`,
    explanation:
      `The yellow cell, ${cellName(pivot)}, has the notes ${listDigits(notes)}. ` +
      `If it is ${x} or ${y}, that digit is gone from a green cell, which must then be ${digit}. ` +
      `So one of the three cells is ${digit}, and any cell that sees all three can't be ${digit}.`,
  });
};

export const wWing: Finder = (board) => {
  const { candidates } = board;
  for (const first of CELLS) {
    const notes = candidates[first];
    if (sizeOf(notes) !== 2) continue;
    for (let second = first + 1; second < 81; second++) {
      if (candidates[second] !== notes || board.sees(first, second)) continue;
      const [x, y] = digitsIn(notes);
      const step = wWingWith(board, [first, second], x, y) ?? wWingWith(board, [first, second], y, x);
      if (step) return step;
    }
  }
  return null;
};

/** Two cells that can't both be `linked`, because some house would have no spot left for it, so one is `digit`. */
function wWingWith(board: Board, ends: [Cell, Cell], linked: Digit, digit: Digit) {
  const eliminations = notesSeeing(board, digit, ends);
  if (!eliminations.length) return null;
  for (let house = 0; house < board.houses.length; house++) {
    const spots = twoSpots(board, linked, house);
    if (!spots) continue;
    const isLink =
      (board.sees(spots[0], ends[0]) && board.sees(spots[1], ends[1])) ||
      (board.sees(spots[0], ends[1]) && board.sees(spots[1], ends[0]));
    if (!isLink) continue;
    return makeStep({
      technique: "w-wing",
      eliminations,
      key: notesOf(linked, spots),
      other: notesOf(digit, ends),
      houses: [house],
      nudge:
        `Two cells that don't see each other both have the notes ${listDigits(bit(linked) | bit(digit))}. ` +
        `What links them?`,
      explanation:
        `Both green cells are either ${linked} or ${digit}. If both were ${linked}, the two yellow ${linked}s would be ` +
        `ruled out and ${board.houseName(house)} would have no spot left for ${linked}. ` +
        `So at least one green ${digit} is right, and any cell that sees both can't be ${digit}.`,
    });
  }
  return null;
}
