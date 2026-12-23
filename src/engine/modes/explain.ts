import type { Board, Step } from "../board";
import { cellName, DIGITS, has } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { ruledOutByClue } from "./clues";
import type { Clue } from "./clues";
import { REMINDERS } from "./twists";
import { aDigit, capitalized, cellList, digitRanges, spotsIn } from "./words";

/** Why a digit can't go in a cell. */
type Reason =
  /** The digit is in the same row, column or box. */
  | { kind: "line" }
  /** The digit is in the same diagonal or window. */
  | { kind: "house"; house: House; holder: Cell }
  | { kind: "knight"; holder: Cell }
  | { kind: "clue"; clue: Clue }
  /** Only the player's notes say so. */
  | { kind: "notes" };

function reasonAgainst(cell: Cell, digit: Digit, { values, rules }: Board): Reason {
  const holders = rules.peers[cell].filter((peer) => values[peer] === digit);
  const sharedHouse = (holder: Cell, from: House, to: House) =>
    rules.houses.findIndex((cells, i) => i >= from && i < to && cells.includes(cell) && cells.includes(holder));
  if (holders.some((holder) => sharedHouse(holder, 0, 27) >= 0)) return { kind: "line" };
  for (const holder of holders) {
    const house = sharedHouse(holder, 27, rules.houses.length);
    if (house >= 0) return { kind: "house", house, holder };
  }
  const clue = rules.cluesAt[cell].find((clue) => has(ruledOutByClue(clue, cell, values), digit));
  if (clue) return { kind: "clue", clue };
  return holders.length ? { kind: "knight", holder: holders[0] } : { kind: "notes" };
}

const isTwist = ({ kind }: Reason) => kind === "house" || kind === "knight" || kind === "clue";

/** The cells to shade so that the reason can be seen. */
const evidence = (reason: Reason): readonly Cell[] =>
  reason.kind === "house" || reason.kind === "knight" ? [reason.holder]
    : reason.kind === "clue" && reason.clue.kind !== "even" ? reason.clue.cells : [];

const CLUE_NAMES: Record<Clue["kind"], string> = { even: "shading", thermo: "thermometer", dot: "dot", cage: "cage" };
/** "The dot rules out", or "The dots rule out" when several of them do. */
const clueDoes = (reasons: readonly Reason[], verb: string) => {
  const clues = new Set(reasons.map((reason) => reason.kind === "clue" && reason.clue));
  const name = CLUE_NAMES[[...clues].find((clue) => clue !== false)!.kind];
  return clues.size > 1 ? `The ${name}s ${verb}` : `The ${name} ${verb}s`;
};

/**
 * The wording of classic singles only knows rows, columns and boxes. When the twist is what rules the other spots or
 * digits out, this says so and shades the evidence. Other steps, and singles that don't need the twist, stay as they are.
 */
export function explainTwist(step: Step, board: Board): Step {
  const [placement] = step.placements;
  if (!placement || board.rules.mode === "classic") return step;
  if (step.technique === "hidden-single") return explainHidden(step, board, placement.cell, placement.digit);
  if (step.technique === "naked-single") return explainNaked(step, board, placement.cell, placement.digit);
  return step;
}

function explainHidden(step: Step, board: Board, target: Cell, digit: Digit): Step {
  const [house] = step.houses;
  const others = board.houses[house].filter((cell) => cell !== target && !board.values[cell]);
  const reasons = new Map(others.map((cell) => [cell, reasonAgainst(cell, digit, board)]));
  const twisted = others.filter((cell) => isTwist(reasons.get(cell)!));
  if (!twisted.length) return step;

  const because = groupBy(twisted, (cell) => groupKey(reasons.get(cell)!)).map((cells) => {
    const reason = reasons.get(cells[0])!;
    const [where, are] = [cellList(cells), cells.length === 1 ? "is" : "are"];
    switch (reason.kind) {
      case "house":
        return `${capitalized(where)} ${are} ${reason.house < 29 && board.rules.mode === "diagonal" ? "on" : "in"} ` +
          `${board.houseName(reason.house)}, which already has ${aDigit(digit)}.`;
      case "knight":
        return cells.length === 1
          ? `${capitalized(where)} is a knight's move from the ${digit} in ${cellName(reason.holder)}.`
          : `${capitalized(where)} are a knight's move from ${aDigit(digit)}.`;
      case "clue":
        return reason.clue.kind === "even"
          ? "The shaded cells there only take even digits."
          : `${clueDoes(cells.map((cell) => reasons.get(cell)!), "leave")} no room for ${aDigit(digit)} in ${where}.`;
      default:
        return "";
    }
  });
  const inLine = others.filter((cell) => reasons.get(cell)!.kind === "line").length;
  const inNotes = others.filter((cell) => reasons.get(cell)!.kind === "notes").length;
  if (inLine) because.push(`${inLine === 1 ? "The other one already sees" : "The others already see"} ${aDigit(digit)}.`);
  if (inNotes) because.push("Your notes rule out the rest.");

  return {
    ...step,
    area: [...new Set(twisted.flatMap((cell) => evidence(reasons.get(cell)!)))],
    nudge: `${step.nudge.replace(/\.$/, "")}, and ${REMINDERS[board.rules.mode]}.`,
    explanation: `In ${board.houseName(house)}, ${digit} only fits in ${spotsIn(house, [target])}. ${because.join(" ")}`,
  };
}

function explainNaked(step: Step, board: Board, target: Cell, digit: Digit): Step {
  const others = DIGITS.filter((other) => other !== digit);
  const reasons = new Map(others.map((other) => [other, reasonAgainst(target, other, board)]));
  const twisted = others.filter((other) => isTwist(reasons.get(other)!));
  if (!twisted.length) return step;

  const because = groupBy(twisted, (other) => groupKey(reasons.get(other)!)).map((digits) => {
    const reason = reasons.get(digits[0])!;
    const which = digitRanges(digits);
    switch (reason.kind) {
      case "house": return `${capitalized(board.houseName(reason.house))} already has ${which}.`;
      case "knight":
        return digits.length === 1
          ? `${capitalized(aDigit(digits[0]))} is a knight's move away.`
          : `${capitalized(which)} are a knight's move away.`;
      case "clue":
        return reason.clue.kind === "even"
          ? "It is shaded, so it has to be even."
          : `${clueDoes(digits.map((other) => reasons.get(other)!), "rule")} out ${which}.`;
      default: return "";
    }
  });
  const inLine = others.filter((other) => reasons.get(other)!.kind === "line");
  const box = board.rules.mode === "jigsaw" ? "shape" : "box";
  if (inLine.length) because.unshift(`Its row, column and ${box} already have ${digitRanges(inLine)}.`);
  if (others.some((other) => reasons.get(other)!.kind === "notes")) because.push("Your notes rule out the rest.");

  return {
    ...step,
    area: [...new Set(twisted.flatMap((other) => evidence(reasons.get(other)!)))],
    nudge: `${step.nudge.replace(/\.$/, "")}, and ${REMINDERS[board.rules.mode]}.`,
    explanation: `Only ${digit} fits in ${cellName(target)}. ${because.join(" ")}`,
  };
}

/** Reasons that can share one sentence have the same key. */
const groupKey = (reason: Reason) =>
  reason.kind === "house" ? `house ${reason.house}` : reason.kind;

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return [...groups.values()];
}
