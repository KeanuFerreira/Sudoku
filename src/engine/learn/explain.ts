import type { Board, CellDigit, Step } from "../board";
import { digitsIn } from "../grid";
import type { Lesson } from "./chapters";
import { wing, wWing, xyChain } from "./explain/cells";
import { fish } from "./explain/fish";
import { coloring, joinedLines } from "./explain/links";
import { lockedDigit } from "./explain/locked";
import { digitsOf } from "./explain/stage";
import type { Case, Explainer, Stage } from "./explain/stage";
import { hiddenSubset, nakedSubset } from "./explain/subsets";
import { bugPlusOne, uniqueRectangle } from "./explain/uniqueness";
import { isRuledOutBy } from "./ways";
import { say } from "../../language";

/** A step taken apart for someone who is learning the technique. */
export interface Explanation {
  /** Everything up to the reason: "look" first, then "pattern", then "why". */
  stages: Stage[];
  /** What the player does then. The conclusion is still open. */
  turn: Stage;
  /** The conclusion. */
  result: Stage;
}

export function explain(step: Step, board: Board): Explanation {
  const { stages, task = "", result } = EXPLAINERS[step.technique as Lesson](step, board);
  const last = stages.at(-1)!;
  const { eliminations } = result;
  const turn: Stage = canCompare(last.cases, eliminations, board)
    ? { ...last, beat: "turn", text: compare(last.cases.length, eliminations) }
    : { ...result, beat: "turn", text: task, lines: [], eliminations: [] };
  return { stages, turn, result };
}

/** Two or three cases can be kept in mind. The notes to find have to be crossed out in each, and in plain sight. */
const canCompare = (cases: readonly Case[], gone: readonly CellDigit[], board: Board) =>
  (cases.length === 2 || cases.length === 3) &&
  cases.every(({ right }) => gone.every((note) => isRuledOutBy(right, note, board) && right.every(({ cell }) => cell !== note.cell)));

function compare(count: number, gone: readonly CellDigit[]) {
  const digits = digitsIn(digitsOf(gone));
  return say(
    `Which ${digits.length > 1 ? "notes" : `${digits[0]}s`} are crossed out ${count === 2 ? "both ways" : "all three ways"}? Tap them.`,
    `Welche ${digits.length > 1 ? "Notizen" : `${digits[0]}en`} sind in ${count === 2 ? "beiden" : "allen drei"} Fällen gestrichen? Tippe sie an.`,
  );
}

const EXPLAINERS: Record<Lesson, Explainer> = {
  pointing: lockedDigit,
  claiming: lockedDigit,
  "naked-pair": nakedSubset,
  "hidden-pair": hiddenSubset,
  "naked-triple": nakedSubset,
  "hidden-triple": hiddenSubset,
  "naked-quad": nakedSubset,
  "hidden-quad": hiddenSubset,
  "x-wing": fish,
  swordfish: fish,
  jellyfish: fish,
  skyscraper: joinedLines,
  "two-string-kite": joinedLines,
  "simple-coloring": coloring,
  "xy-wing": wing,
  "xyz-wing": wing,
  "w-wing": wWing,
  "xy-chain": xyChain,
  "unique-rectangle": uniqueRectangle,
  "bug-plus-one": bugPlusOne,
};
