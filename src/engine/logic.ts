import { Board } from "./board";
import type { Finder, Step } from "./board";
import { DIFFICULTIES, isHarder, TECHNIQUE_IDS } from "./difficulty";
import type { Difficulty, Technique } from "./difficulty";
import type { Values } from "./grid";
import { TWIST_FINDERS } from "./modes/techniques";
import { techniqueInfo, TWIST_TECHNIQUES } from "./modes/twists";
import type { TwistTechnique } from "./modes/twists";
import { CLASSIC } from "./rules";
import type { Rules } from "./rules";
import { xyChain } from "./techniques/chains";
import { jellyfish, swordfish, xWing } from "./techniques/fish";
import { claiming, pointing } from "./techniques/locked";
import { simpleColoring, skyscraper, twoStringKite } from "./techniques/patterns";
import { fullHouse, hiddenSingle, nakedSingle } from "./techniques/singles";
import { hiddenPair, hiddenQuad, hiddenTriple, nakedPair, nakedQuad, nakedTriple } from "./techniques/subsets";
import { bugPlusOne, uniqueRectangle } from "./techniques/uniqueness";
import { wWing, xyWing, xyzWing } from "./techniques/wings";

export const FINDERS: Record<Technique, Finder> = {
  "full-house": fullHouse,
  "hidden-single": hiddenSingle,
  "naked-single": nakedSingle,
  pointing,
  claiming,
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

interface Method {
  difficulty: Difficulty;
  find: Finder;
}
const CLASSIC_METHODS: readonly Method[] = TECHNIQUE_IDS.map((id) => ({
  difficulty: techniqueInfo(id).difficulty, find: FINDERS[id],
}));
/** With a twist, a puzzle's one solution can hinge on the extra rule, so arguments from uniqueness don't hold. */
const TWIST_METHODS: readonly Method[] = [
  ...TECHNIQUE_IDS.filter((id) => id !== "unique-rectangle" && id !== "bug-plus-one")
    .map((id) => ({ difficulty: techniqueInfo(id).difficulty, find: FINDERS[id] })),
  ...(Object.keys(TWIST_TECHNIQUES) as TwistTechnique[])
    .map((id) => ({ difficulty: techniqueInfo(id).difficulty, find: TWIST_FINDERS[id] })),
].sort((a, b) => DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty));

const methodsFor = (rules: Rules) => (rules === CLASSIC ? CLASSIC_METHODS : TWIST_METHODS);

/** The easiest step available, or null when no known technique (up to `limit`) applies. */
export function nextStep(board: Board, limit: Difficulty = "master"): Step | null {
  for (const { difficulty, find } of methodsFor(board.rules)) {
    if (isHarder(difficulty, limit)) return null;
    const step = find(board);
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
    hardest = Math.max(hardest, DIFFICULTIES.indexOf(techniqueInfo(step.technique).difficulty));
  }
  return { steps, board, difficulty: DIFFICULTIES[hardest] };
}
