import { Board } from "../board";
import type { CellDigit } from "../board";
import { parseGrid } from "../grid";
import { FINDERS } from "../logic";
import type { Lesson } from "./chapters";
import { explain } from "./explain";
import type { Explanation } from "./explain";
import { POSITIONS } from "./positions";
import { randomFrom, redraw } from "./redraw";
import { isRuledOutBy, waysOf } from "./ways";
import type { Way } from "./ways";

/** A position to find a technique in, with all there is to say about it. */
export interface Exercise {
  technique: Lesson;
  /** The digits on the board, and every note they allow. */
  board: Board;
  explanation: Explanation;
  ways: readonly Way[];
  /** The notes that the technique crosses out. */
  answer: readonly CellDigit[];
}

/** Whether an exercise is about a rule of the technique that is new, so that the lesson leads through it. */
export const isLedAt = (technique: Lesson, index: number) => index % 2 === 0 && index < 2 * POSITIONS[technique].led.length;

/** Each rule is explained and then practiced. After that come the other positions, over and over. */
function positionAt(technique: Lesson, index: number) {
  const { led, practice } = POSITIONS[technique];
  if (index < 2 * led.length) return (index % 2 ? practice : led)[index >> 1];
  return practice[(index - led.length) % practice.length];
}

/**
 * When the positions of a lesson start again, they look different each time. The same number always gives the same board, as
 * phones throw pages away and load them again.
 */
export function exerciseFor(technique: Lesson, index: number): Exercise {
  const { led, practice } = POSITIONS[technique];
  const values = parseGrid(positionAt(technique, index));
  const board = Board.from(index < led.length + practice.length ? values : redraw(values, randomFrom(index)));
  const step = FINDERS[technique](board)!;
  const explanation = explain(step, board);
  return { technique, board, explanation, ways: waysOf(step, board), answer: explanation.result.eliminations };
}

const isSame = (a: CellDigit, b: CellDigit) => a.cell === b.cell && a.digit === b.digit;

/**
 * Whether the pattern rules a note out, whichever way it turns out. Now and then that holds for more notes than the
 * answer lists: a digit that is certain also clears its own row, column and box.
 */
export const canGo = ({ ways, board }: Exercise, note: CellDigit) => ways.every((way) => isRuledOutBy(way, note, board));

/** A way in which a note stays possible or is even right: the proof that the pattern doesn't rule it out. */
export const counterTo = ({ ways, board }: Exercise, note: CellDigit): Way | null =>
  ways.find((way) => way.some((right) => isSame(right, note))) ?? ways.find((way) => !isRuledOutBy(way, note, board)) ?? null;
