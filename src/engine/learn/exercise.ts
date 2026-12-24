import { Board } from "../board";
import type { CellDigit } from "../board";
import { parseGrid } from "../grid";
import { FINDERS } from "../logic";
import type { Lesson } from "./chapters";
import { explain } from "./explain";
import type { Explanation } from "./explain";
import { POSITIONS } from "./positions";
import { randomFrom, redraw } from "./redraw";
import { includes, isRuledOutBy, waysOf, worksWith } from "./ways";
import type { Way } from "./ways";

/** A position to find a technique in, with all there is to say about it. */
export interface Exercise {
  technique: Lesson;
  /** Its number in the lesson, or in the mix. */
  index: number;
  /** The digits on the board, and every note they allow. */
  board: Board;
  explanation: Explanation;
  ways: readonly Way[];
  /** The notes that the technique crosses out. */
  answer: readonly CellDigit[];
}

/** How many rules a technique has. Each gets a walkthrough of its own. */
export const rulesOf = (technique: Lesson) => POSITIONS[technique].led.length;

/** Whether an exercise is about a rule of the technique that is new, so that the lesson leads through it. */
export const isLedAt = (technique: Lesson, index: number) => index % 2 === 0 && index < 2 * rulesOf(technique);

/** Each rule is explained and then practiced. After that come the other positions, over and over. */
function positionAt(technique: Lesson, index: number) {
  const { led, practice } = POSITIONS[technique];
  if (index < 2 * led.length) return (index % 2 ? practice : led)[index >> 1];
  return practice[(index - led.length) % practice.length];
}

/** The mix is so many boards ahead of the lesson, so that it never asks for one that the lesson has shown with its name. */
const AHEAD = 500;

/**
 * When the positions of a lesson start again, they look different each time. The same number always gives the same board, as
 * phones throw pages away and load them again.
 */
export function exerciseFor(technique: Lesson, index: number, isMixed = false): Exercise {
  const { led, practice } = POSITIONS[technique];
  const place = isMixed ? index + AHEAD : index;
  const values = parseGrid(positionAt(technique, place));
  const board = Board.from(place < led.length + practice.length ? values : redraw(values, randomFrom(place)));
  const step = FINDERS[technique](board)!;
  const explanation = explain(step, board);
  return { technique, index, board, explanation, ways: waysOf(step, board), answer: explanation.result.eliminations };
}

/**
 * Whether the pattern rules a note out, whichever way it turns out. Now and then that holds for more notes than the
 * answer lists: a digit that is certain also clears its own row, column and box.
 */
export const canGo = ({ ways, board }: Exercise, note: CellDigit) => ways.every((way) => isRuledOutBy(way, note, board));

/**
 * A way in which a note stays: the proof that the pattern doesn't rule it out. The best is one in which the note is right,
 * then one that leaves room for it. Now and then there is only one that goes wrong for another reason.
 */
export function counterTo({ ways, board }: Pick<Exercise, "ways" | "board">, note: CellDigit): Way | null {
  const open = ways.filter((way) => !isRuledOutBy(way, note, board));
  const good = open.filter((way) => worksWith(way, note, board));
  return good.find((way) => includes(way, note)) ?? good[0] ?? open[0] ?? null;
}
