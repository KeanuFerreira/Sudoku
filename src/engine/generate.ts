import type { Difficulty } from "./difficulty";

/** A puzzle with exactly one solution, solvable by logic alone. Grids are 81 characters, `.` for empty. */
export interface Puzzle {
  id: string;
  givens: string;
  solution: string;
  difficulty: Difficulty;
}

/** Returns a number from 0 up to but not including 1, like `Math.random`. */
export type Random = () => number;

/** Makes a new puzzle that needs exactly the requested difficulty: no easier, no harder. */
export function generatePuzzle(difficulty: Difficulty, random: Random = Math.random): Puzzle {
  throw new Error(`Not written yet: ${difficulty} ${random()}`);
}
