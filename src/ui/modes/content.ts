import { MODES } from "../../engine/modes/modes";
import type { Mode } from "../../engine/modes/modes";

export type TwistMode = Exclude<Mode, "classic">;
export const TWIST_MODES = MODES.filter((mode) => mode !== "classic");

/** What to know beyond the rule itself. */
export const MODE_ADVICE: Record<TwistMode, string> = {
  diagonal: "The middle cell is on both diagonals, so a digit there rules itself out in all four directions.",
  windows: "Each window covers a part of four boxes, so a digit in any of them helps to find its place in the window.",
  jigsaw: "Rows and columns are as straight as ever. Follow the thick lines to see which nine cells belong together.",
  knight: "The move is the one from chess: two cells along and one to the side. Select a cell to see all of its moves shaded, together with its row, column and box.",
  even: "Other cells can be even too. Each row, column and box has only four even digits, though. Once four of its cells are shaded, the rest are odd.",
  thermo: "Digits can skip, as in 2, 5, 6. The longer a thermometer is, the less fits: with six cells, the bulb is at most 4 and the tip at least 6.",
  dots: "Not every such pair gets a dot, so neighbors without one can still be one apart. Beside a dot, the only partner for 1 is 2, and for 9 it is 8.",
  cages: "No digit repeats in a cage, even where it crosses into another box. Start with small cages: two cells that add up to 3 are 1 and 2.",
};
