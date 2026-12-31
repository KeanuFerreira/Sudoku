import { makeStep } from "../board";
import type { Board, CellDigit, Finder } from "../board";
import { bit, CELLS, cellName, digitsIn, sizeOf } from "../grid";
import type { Cell, Digit, Mask } from "../grid";
import { notesOf, notesSeeing } from "./patterns";
import { say } from "../../language";

/** The last cell of a chain so far, pointing back to the ones before it. */
interface Link {
  cell: Cell;
  /** The digit this cell must hold if the start of the chain does not hold its end digit. */
  forced: Mask;
  previous: Link | null;
  length: number;
}

export const xyChain: Finder = (board) => {
  const pairs = CELLS.filter((cell) => sizeOf(board.candidates[cell]) === 2);
  let best: Link | null = null;
  let bestDigit = 0;
  for (const start of pairs) {
    for (const digit of digitsIn(board.candidates[start])) {
      const chain = shortestChain(board, pairs, start, digit, best ? best.length - 1 : pairs.length);
      if (chain) [best, bestDigit] = [chain, digit];
    }
  }
  return best && chainStep(board, cellsOf(best), bestDigit);
};

/** Searches outward from the start, so the first chain that rules something out is the shortest. */
function shortestChain(board: Board, pairs: readonly Cell[], start: Cell, digit: Digit, maxLength: number): Link | null {
  const end = bit(digit);
  const reached = new Set<number>();
  const links: Link[] = [{ cell: start, forced: board.candidates[start] & ~end, previous: null, length: 1 }];
  for (const link of links) {
    if (link.length >= maxLength) return null;
    for (const cell of pairs) {
      const notes = board.candidates[cell];
      if (!(notes & link.forced) || !board.sees(link.cell, cell)) continue;
      const forced = notes & ~link.forced;
      const state = cell * 512 + forced;
      if (reached.has(state) || isInChain(link, cell)) continue;
      reached.add(state);
      const next: Link = { cell, forced, previous: link, length: link.length + 1 };
      // Two cells are a Naked Pair and three are an XY-Wing.
      if (forced === end && next.length >= 4 && ruledOut(board, cellsOf(next), digit).length) return next;
      links.push(next);
    }
  }
  return null;
}

function isInChain(last: Link, cell: Cell) {
  for (let link: Link | null = last; link; link = link.previous) if (link.cell === cell) return true;
  return false;
}

function cellsOf(last: Link): Cell[] {
  const cells: Cell[] = [];
  for (let link: Link | null = last; link; link = link.previous) cells.unshift(link.cell);
  return cells;
}

const ruledOut = (board: Board, chain: readonly Cell[], digit: Digit) =>
  notesSeeing(board, digit, [chain[0], chain[chain.length - 1]]).filter(({ cell }) => !chain.includes(cell));

function chainStep(board: Board, chain: readonly Cell[], digit: Digit) {
  const [start, end] = [chain[0], chain[chain.length - 1]];
  const key: CellDigit[] = [];
  let previous = digit;
  for (const cell of chain.slice(0, -1)) {
    [previous] = digitsIn(board.candidates[cell] & ~bit(previous));
    key.push({ cell, digit: previous });
  }
  const [first, ...rest] = key;
  return makeStep({
    technique: "xy-chain",
    eliminations: ruledOut(board, chain, digit),
    key,
    other: notesOf(digit, [start, end]),
    nudge: say(
      `Look for a chain of cells with two notes each that starts and ends with ${digit}.`,
      `Suche eine Kette aus Feldern mit je zwei Notizen, die mit ${digit} beginnt und endet.`,
    ),
    explanation:
      say(
        `If the green ${digit} in ${cellName(start)} is wrong, that cell is ${first.digit}. ` +
        `This forces the other yellow notes in turn: ${rest.map((note) => note.digit).join(", then ")}, ` +
        `and finally the green ${digit} in ${cellName(end)}. ` +
        `So one green ${digit} is always right, and any cell that sees both can't be ${digit}.`,
        `Ist die grüne ${digit} in ${cellName(start)} falsch, steht dort eine ${first.digit}. ` +
        `Das erzwingt der Reihe nach die anderen gelben Notizen: ${rest.map((note) => note.digit).join(", dann ")} ` +
        `und zuletzt die grüne ${digit} in ${cellName(end)}. ` +
        `Eine grüne ${digit} stimmt also immer, und ein Feld, das beide sieht, kann keine ${digit} haben.`,
      ),
  });
}
