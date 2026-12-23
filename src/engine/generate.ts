import { Board } from "./board";
import { TECHNIQUES } from "./difficulty";
import type { Difficulty } from "./difficulty";
import { cellAt, CELLS, DIGITS, formatGrid } from "./grid";
import type { Values } from "./grid";
import { nextStep, solveByLogic } from "./logic";
import { CLASSIC } from "./rules";
import type { Rules } from "./rules";
import { findSolutions, hasUniqueSolution } from "./search";

/** A puzzle with exactly one solution, solvable by logic alone. Grids are 81 characters, `.` for empty. */
export interface Puzzle {
  id: string;
  givens: string;
  solution: string;
  difficulty: Difficulty;
}

/** Returns a number from 0 up to but not including 1, like `Math.random`. */
export type Random = () => number;

interface Recipe {
  fewestGivens: number;
  mostGivens: number;
  /** How many steps must need the difficulty itself. With only one, a puzzle feels like the level below. */
  leastSteps: number;
}

const RECIPES: Record<Difficulty, Recipe> = {
  easy: { fewestGivens: 36, mostGivens: 44, leastSteps: 1 },
  medium: { fewestGivens: 30, mostGivens: 36, leastSteps: 3 },
  hard: { fewestGivens: 26, mostGivens: 30, leastSteps: 2 },
  expert: { fewestGivens: 24, mostGivens: 28, leastSteps: 2 },
  master: { fewestGivens: 23, mostGivens: 28, leastSteps: 2 },
};

/**
 * Makes a new puzzle that needs exactly the requested difficulty: no easier, no harder.
 * Most attempts turn out too easy, so this simply tries again until one fits.
 */
export function generatePuzzle(difficulty: Difficulty, random: Random = Math.random, rules: Rules = CLASSIC): Puzzle {
  for (;;) {
    const solution = rules === CLASSIC ? fillClassicGrid(random) : fillGrid(rules, random);
    const grid = takeAway(solution, RECIPES[difficulty], rules, random);
    if (!grid || !fits(grid, difficulty, rules) || !tipsReachTheEnd(grid, difficulty, rules)) continue;
    const givens = formatGrid(grid);
    return { id: givens, givens, solution: formatGrid(solution), difficulty };
  }
}

const fillGrid = (rules: Rules, random: Random): number[] =>
  findSolutions(CELLS.map(() => 0), 1, rules, (digits) => shuffled(digits, random))[0];

/** Several times faster than filling an empty grid, but only right for square boxes and nothing else. */
function fillClassicGrid(random: Random): number[] {
  // The three boxes on the diagonal don't see each other, so any digits will do there.
  const start = CELLS.map(() => 0);
  for (const corner of [0, 3, 6]) {
    shuffled(DIGITS, random).forEach((digit, i) => {
      start[cellAt(corner + Math.floor(i / 3), corner + (i % 3))] = digit;
    });
  }
  // The search tries low digits first. Swapping the digits around hides that.
  const names = shuffled(DIGITS, random);
  return findSolutions(start, 1)[0].map((digit) => names[digit - 1]);
}

/** Empties cells two by two, mirrored through the center, while one solution remains. Null when too many are left. */
function takeAway(solution: Values, { fewestGivens, mostGivens }: Recipe, rules: Rules, random: Random): number[] | null {
  const grid = [...solution];
  const goal = fewestGivens + Math.floor(random() * (mostGivens - fewestGivens + 1));
  let givens = 81;
  for (const cell of shuffled(CELLS.slice(0, 41), random)) {
    const mirror = 80 - cell;
    const taken = cell === mirror ? 1 : 2;
    if (givens - taken < goal) continue;
    grid[cell] = grid[mirror] = 0;
    if (hasUniqueSolution(grid, rules)) {
      givens -= taken;
    } else {
      grid[cell] = solution[cell];
      grid[mirror] = solution[mirror];
    }
  }
  return givens > mostGivens ? null : grid;
}

function fits(grid: Values, difficulty: Difficulty, rules: Rules) {
  const path = solveByLogic(grid, difficulty, rules);
  const steps = path.steps.filter(({ technique }) => TECHNIQUES[technique].difficulty === difficulty);
  return path.difficulty === difficulty && steps.length >= RECIPES[difficulty].leastSteps;
}

/**
 * Tips start again from the digits alone after each one placed. That can lose something a unique rectangle ruled
 * out, because the pattern is gone once a corner is filled. Such a puzzle would later need a harder step, or a guess.
 */
function tipsReachTheEnd(grid: Values, difficulty: Difficulty, rules: Rules) {
  let board = Board.from(grid, undefined, rules);
  while (!board.isFull) {
    const step = nextStep(board, difficulty);
    if (!step) return false;
    board.apply(step);
    if (step.placements.length) board = Board.from(board.values, undefined, rules);
  }
  return true;
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
