import { Board } from "./board";
import type { Finder, Step } from "./board";
import { CLASSIC_TECHNIQUES, DIFFICULTIES, isHarder, TECHNIQUE_IDS, TECHNIQUES } from "./difficulty";
import type { Difficulty, Technique } from "./difficulty";
import type { Values } from "./grid";
import { CLASSIC } from "./rules";
import type { Rules } from "./rules";
import { xyChain } from "./techniques/chains";
import { jellyfish, swordfish, xWing } from "./techniques/fish";
import { claiming, pointing } from "./techniques/locked";
import { simpleColoring, skyscraper, twoStringKite } from "./techniques/patterns";
import { fullHouse, hiddenSingle, nakedSingle } from "./techniques/singles";
import { hiddenPair, hiddenQuad, hiddenTriple, nakedPair, nakedQuad, nakedTriple } from "./techniques/subsets";
import { cage, dot, sharedView, thermometer } from "./techniques/twists";
import { bugPlusOne, uniqueRectangle } from "./techniques/uniqueness";
import { wWing, xyWing, xyzWing } from "./techniques/wings";

export const FINDERS: Record<Technique, Finder> = {
  "full-house": fullHouse,
  "hidden-single": hiddenSingle,
  "naked-single": nakedSingle,
  pointing,
  claiming,
  "shared-view": sharedView,
  thermometer,
  dot,
  cage,
  "naked-pair": nakedPair,
  "hidden-pair": hiddenPair,
  "naked-triple": nakedTriple,
  "hidden-triple": hiddenTriple,
  "naked-quad": nakedQuad,
  "hidden-quad": hiddenQuad,
  "x-wing": xWing,
  skyscraper,
  "two-string-kite": twoStringKite,
  "xy-wing": xyWing,
  "unique-rectangle": uniqueRectangle,
  "xyz-wing": xyzWing,
  swordfish,
  "w-wing": wWing,
  "simple-coloring": simpleColoring,
  "bug-plus-one": bugPlusOne,
  jellyfish,
  "xy-chain": xyChain,
};

/** These argue that the digits of a rectangle, or of the whole board, could trade places. Extra rules can forbid that. */
const CLASSIC_ONLY: readonly Technique[] = ["unique-rectangle", "bug-plus-one"];
const WITH_A_TWIST = TECHNIQUE_IDS.filter((id) => !CLASSIC_ONLY.includes(id));
export const techniquesFor = (rules: Rules) => (rules === CLASSIC ? CLASSIC_TECHNIQUES : WITH_A_TWIST);

/** The easiest step available, or null when no known technique (up to `limit`) applies. */
export function nextStep(board: Board, limit: Difficulty = "master"): Step | null {
  for (const technique of techniquesFor(board.rules)) {
    if (isHarder(TECHNIQUES[technique].difficulty, limit)) return null;
    const step = FINDERS[technique](board);
    if (step) return step;
  }
  return null;
}

export interface Path {
  steps: Step[];
  board: Board;
  /** The difficulty of the hardest step; null when logic (up to the limit) did not finish the puzzle. */
  difficulty: Difficulty | null;
}

/** Solves the way a person does, as far as the techniques up to `limit` allow. */
export function solveByLogic(values: Values, limit: Difficulty = "master", rules: Rules = CLASSIC): Path {
  const board = Board.from(values, undefined, rules);
  const steps: Step[] = [];
  let hardest = 0;
  while (!board.isFull) {
    const step = nextStep(board, limit);
    if (!step) return { steps, board, difficulty: null };
    board.apply(step);
    steps.push(step);
    hardest = Math.max(hardest, DIFFICULTIES.indexOf(TECHNIQUES[step.technique].difficulty));
  }
  return { steps, board, difficulty: DIFFICULTIES[hardest] };
}
