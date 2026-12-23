import { DIFFICULTIES, DIFFICULTY_INFO } from "./difficulty";
import type { Difficulty } from "./difficulty";
import type { Puzzle } from "./generate";
import { MODE_INFO, MODES } from "./modes/modes";
import type { Mode } from "./modes/modes";

/** A mode and a difficulty, such as "knight-hard". Classic goes without its name: "hard". */
export type Level = Difficulty | `${Exclude<Mode, "classic">}-${Difficulty}`;

export const levelOf = ({ mode = "classic", difficulty }: Pick<Puzzle, "mode" | "difficulty">): Level =>
  mode === "classic" ? difficulty : `${mode}-${difficulty}`;

export const levelsOf = (mode: Mode) => DIFFICULTIES.map((difficulty) => levelOf({ mode, difficulty }));
export const LEVELS = MODES.flatMap(levelsOf);

export function parseLevel(level: Level): { mode: Mode; difficulty: Difficulty } {
  const [difficulty, mode = "classic"] = level.split("-").reverse() as [Difficulty, Mode?];
  return { mode, difficulty };
}

/** "Hard", or "Hard Knight" with a twist. */
export function levelName(level: Level): string {
  const { mode, difficulty } = parseLevel(level);
  const { name } = DIFFICULTY_INFO[difficulty];
  return mode === "classic" ? name : `${name} ${MODE_INFO[mode].name}`;
}
