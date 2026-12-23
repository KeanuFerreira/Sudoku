import type { Difficulty } from "./difficulty";
import type { Clue } from "./modes/clues";
import type { Regions } from "./modes/layouts";
import type { Mode } from "./modes/modes";

/** A puzzle with exactly one solution, solvable by logic alone. Grids are 81 characters, `.` for empty. */
export interface Puzzle {
  id: string;
  givens: string;
  solution: string;
  difficulty: Difficulty;
  /** The game mode. Classic when missing. */
  mode?: Mode;
  /** The clues printed on the board, in modes that have them. */
  clues?: readonly Clue[];
  /** The odd-shaped boxes of a jigsaw. */
  regions?: Regions;
}

/** Returns a number from 0 up to but not including 1, like `Math.random`. */
export type Random = () => number;

/** Makes a new puzzle that needs exactly the requested difficulty: no easier, no harder. */
export function generatePuzzle(difficulty: Difficulty, random: Random = Math.random): Puzzle {
  throw new Error(`Not written yet: ${difficulty} ${random()}`);
}
