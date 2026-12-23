import { Board } from "../board";
import { isHarder } from "../difficulty";
import type { Difficulty } from "../difficulty";
import { fits, shuffled } from "../generate";
import type { Puzzle, Random } from "../generate";
import { CELLS, formatGrid } from "../grid";
import type { Cell, Values } from "../grid";
import { nextStep } from "../logic";
import { CLASSIC, cluesAt } from "../rules";
import type { Rules } from "../rules";
import type { Clue } from "./clues";
import { bendBoxes } from "./layouts";
import { drawCages, layThermometers, placeDots, shadeEvens } from "./makeClues";
import type { TwistMode } from "./modes";
import { rulesFor } from "./rulesFor";
import type { Twist } from "./rulesFor";
import { isImplied, searchWithRules } from "./search";

/**
 * Makes a puzzle with a twist that needs exactly the requested difficulty. The digits alone, without the twist,
 * never lead to one solution, so ignoring the twist never works.
 */
export function generateTwist(mode: TwistMode, difficulty: Difficulty, random: Random = Math.random): Puzzle {
  for (;;) {
    const puzzle = attempt(mode, difficulty, random);
    if (puzzle) return puzzle;
  }
}

/** Taking digits away is most of the work, so each result gets this many chances to become a puzzle. */
const REPAIRS = 8;

/** One try. Null when the puzzle came out easier than asked, or can be solved without the twist. */
function attempt(mode: TwistMode, difficulty: Difficulty, random: Random): Puzzle | null {
  const start = layOut(mode, difficulty, random);
  if (!start) return null;
  const { solution, twist } = start;
  const rules = rulesFor(twist);
  const fewest = thin(solution, rules, random);
  for (let i = 0; i < REPAIRS; i++) {
    const givens = [...fewest];
    const isChanged = help(givens, solution, rules, difficulty, random);
    if (fits(givens, difficulty, rules) && needsTwist(givens)) {
      return {
        id: Math.floor(random() * 2 ** 48).toString(36),
        givens: formatGrid(givens),
        solution: formatGrid(solution),
        difficulty,
        ...twist,
      };
    }
    if (!isChanged) return null; // It would come out the same every time.
  }
  return null;
}

const EMPTY: Values = CELLS.map(() => 0);

/** A full grid and the twist it obeys. Null when a layout is hard to fill. */
function layOut(mode: TwistMode, difficulty: Difficulty, random: Random): { solution: Values; twist: Twist } | null {
  const layout: Twist = mode === "jigsaw" ? { mode, regions: bendBoxes(random) } : { mode };
  const [solution] = searchWithRules(EMPTY, rulesFor(layout), { limit: 1, random, maxGuesses: 500 }).solutions;
  if (!solution) return null;
  // With many clues a puzzle rarely needs the harder techniques.
  const isSparse = isHarder(difficulty, "hard");
  const clues = cluesFor(mode, solution, isSparse, random);
  return { solution, twist: clues ? { mode, clues } : layout };
}

function cluesFor(mode: TwistMode, solution: Values, isSparse: boolean, random: Random): Clue[] | null {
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

/** Puts givens back, in place, until logic up to the difficulty can finish the puzzle. False when it already could. */
function help(givens: number[], solution: Values, rules: Rules, difficulty: Difficulty, random: Random): boolean {
  let board = Board.from(givens, undefined, rules);
  let isChanged = false;
  /** Steps since the last digit. */
  let idle = 0;
  while (!board.isFull) {
    const step = isSlow(board, difficulty, idle) ? null : nextStep(board, difficulty);
    if (step) {
      board.apply(step);
      idle = step.placements.length ? 0 : idle + 1;
      continue;
    }
    const open = CELLS.filter((cell) => !board.values[cell]);
    const plain = open.filter((cell) => isPlain(cell, rules));
    const [cell] = shuffled(plain.length ? plain : open, random);
    givens[cell] = solution[cell];
    isChanged = true;
    if (isHarder(difficulty, "medium")) {
      board.place(cell, solution[cell]);
    } else {
      // The new digit changes the way to this point too, so it starts over to see if that is quick enough now.
      board = Board.from(givens, undefined, rules);
      idle = 0;
    }
  }
  return isChanged;
}

const isPlain = (cell: Cell, rules: Rules) => !cluesAt(rules)[cell].length;

/**
 * True when the next digit is too hard to get to for the level. Clues and extra ways to see leave far fewer givens and
 * far more to rule out than classic sudoku has. From hard on, that is what notes are for.
 */
const isSlow = (board: Board, difficulty: Difficulty, idle: number) =>
  difficulty === "easy" ? isFiddly(board) : difficulty === "medium" && idle > 3;

/**
 * True when a beginner would have to hunt, because few cells can be filled right now. This only sees the order in which
 * the solver fills them. With five ready cells there, nearly any other order leaves three or more too.
 */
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
  return ready.size < Math.min(5, board.values.filter((value) => !value).length);
}

/** True when the digits by themselves, played by classic rules, have several solutions or, in a jigsaw, maybe none. */
function needsTwist(givens: Values): boolean {
  const { solutions, isComplete } = searchWithRules(givens, CLASSIC, { maxGuesses: 200 });
  return solutions.length > 1 || (isComplete && !solutions.length);
}
