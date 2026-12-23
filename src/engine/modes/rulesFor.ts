import type { Puzzle } from "../generate";
import { HOUSES } from "../grid";
import { CLASSIC, makeRules } from "../rules";
import type { Rules } from "../rules";
import { DIAGONAL_RULES, jigsawRules, KNIGHT_RULES, WINDOWS_RULES } from "./layouts";

/** What makes a puzzle different from classic sudoku. */
export type Twist = Pick<Puzzle, "mode" | "clues" | "regions">;

const known = new WeakMap<Twist, Rules>();

/** The rules a puzzle is played by. Remembered per puzzle, since jigsaws and clues need their own. */
export function rulesFor(puzzle: Twist): Rules {
  let rules = known.get(puzzle);
  if (!rules) known.set(puzzle, (rules = build(puzzle)));
  return rules;
}

function build({ mode = "classic", clues = [], regions }: Twist): Rules {
  switch (mode) {
    case "classic": return CLASSIC;
    case "diagonal": return DIAGONAL_RULES;
    case "windows": return WINDOWS_RULES;
    case "knight": return KNIGHT_RULES;
    case "jigsaw": return regions ? jigsawRules(regions) : CLASSIC;
    case "even":
    case "thermo":
    case "dots":
    case "cages": return makeRules({ mode, houses: HOUSES, clues });
  }
}
