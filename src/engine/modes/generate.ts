import { Board } from "../board";
import { isHarder } from "../difficulty";
import type { Difficulty } from "../difficulty";
import { fits } from "../generate";
import type { Puzzle, Random } from "../generate";
import { CELLS, formatGrid } from "../grid";
import type { Cell, Values } from "../grid";
import { nextStep } from "../logic";
import { CLASSIC, cluesAt } from "../rules";
import type { Rules } from "../rules";
import type { Clue } from "./clues";
import { bendBoxes } from "./layouts";
import { drawCages, layThermometers, placeDots, shadeEvens } from "./makeClues";
import type { Mode } from "./modes";
import { rulesFor } from "./rulesFor";
import type { Twist } from "./rulesFor";
import { isImplied, searchWithRules, shuffled } from "./search";

/**
 * Makes a puzzle with a twist that needs exactly the requested difficulty. The digits alone, without the twist,
 * always leave more than one solution, so ignoring the twist never works.
 */
export function generateTwist(mode: Mode, difficulty: Difficulty, random: Random = Math.random): Puzzle {
  for (;;) {
    const puzzle = attempt(mode, difficulty, random);
    if (puzzle) return puzzle;
  }
}

/** One try. Null when the puzzle came out easier than asked, or can be solved without the twist. */
export function attempt(mode: Mode, difficulty: Difficulty, random: Random): Puzzle | null {
  const start = layOut(mode, difficulty, random);
  if (!start) return null;
  const { solution, twist } = start;
  const rules = rulesFor(twist);
  const givens = thin(solution, rules, random);
  help(givens, solution, rules, difficulty, random);
  if (!fits(givens, difficulty, rules) || !needsTwist(givens)) return null;
  return {
    id: Math.floor(random() * 2 ** 48).toString(36),
    givens: formatGrid(givens),
    solution: formatGrid(solution),
    difficulty,
    ...twist,
  };
}

const EMPTY: Values = CELLS.map(() => 0);

/** A full grid and the twist it obeys. Null when a layout is hard to fill. */
function layOut(mode: Mode, difficulty: Difficulty, random: Random): { solution: Values; twist: Twist } | null {
  const layout: Twist = mode === "jigsaw" ? { mode, regions: bendBoxes(random) } : { mode };
  const [solution] = searchWithRules(EMPTY, rulesFor(layout), { limit: 1, random, maxGuesses: 500 }).solutions;
  if (!solution) return null;
  // With many clues a puzzle rarely needs the harder techniques.
  const isSparse = isHarder(difficulty, "hard");
  const clues = cluesFor(mode, solution, isSparse, random);
  return { solution, twist: clues ? { mode, clues } : layout };
}

function cluesFor(mode: Mode, solution: Values, isSparse: boolean, random: Random): Clue[] | null {
  switch (mode) {
    case "even": return shadeEvens(solution, random, 16);
    case "thermo": return layThermometers(solution, random, 6);
    case "dots": return placeDots(solution, random, isSparse ? 10 : 18);
    case "cages": return drawCages(solution, random, isSparse ? 8 : 12);
    default: return null;
  }
}

/** A digit that takes more guesses than this to do without stays. That keeps the slowest puzzles quick to make. */
const PATIENCE = 60;

/** Takes away every given the puzzle can do without. */
function thin(solution: Values, rules: Rules, random: Random): number[] {
  const givens = [...solution];
  // Cells with a clue first: a digit there would waste the clue.
  const order = [...shuffled(CELLS, random)].sort((a, b) => Number(isPlain(a, rules)) - Number(isPlain(b, rules)));
  for (const cell of order) if (isImplied(givens, cell, rules, PATIENCE)) givens[cell] = 0;
  return givens;
}

/** Puts givens back, in place, until logic up to the difficulty can finish the puzzle. */
function help(givens: number[], solution: Values, rules: Rules, difficulty: Difficulty, random: Random) {
  const board = Board.from(givens, undefined, rules);
  while (!board.isFull) {
    const step = difficulty === "easy" && isFiddly(board) ? null : nextStep(board, difficulty);
    if (step) {
      board.apply(step);
      continue;
    }
    const open = CELLS.filter((cell) => !board.values[cell]);
    const plain = open.filter((cell) => isPlain(cell, rules));
    const [cell] = shuffled(plain.length ? plain : open, random);
    givens[cell] = solution[cell];
    board.place(cell, solution[cell]);
  }
}

const isPlain = (cell: Cell, rules: Rules) => !cluesAt(rules)[cell].length;

/** True when a beginner would have to hunt, because fewer than three cells can be filled right now. */
function isFiddly(board: Board): boolean {
  const ready = new Set<Cell>();
  for (const house of board.rules.houses) {
    let once = 0;
    let twice = 0;
    for (const cell of house) {
      twice |= once & board.candidates[cell];
      once |= board.candidates[cell];
    }
    for (const cell of house) if (board.candidates[cell] & once & ~twice) ready.add(cell);
  }
  return ready.size < Math.min(3, board.values.filter((value) => !value).length);
}

/** True when the digits by themselves, played by classic rules, leave more than one solution. */
const needsTwist = (givens: Values) => searchWithRules(givens, CLASSIC, { maxGuesses: 200 }).solutions.length > 1;
