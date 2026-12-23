import type { Board, Step } from "../board";
import { cellName, DIGITS, has, maskOf } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { cluesAt, inLine } from "../rules";
import { aDigit, capitalize, listOf, listRanges, spotIn } from "../techniques/words";
import { ruledOutByClue } from "./clues";
import type { Clue } from "./clues";
import type { Mode } from "./modes";

/** Added to a nudge that depends on the twist. In a jigsaw none does, as it has rows, columns and boxes and no more. */
const REMINDERS: Record<Mode, string> = {
  classic: "",
  diagonal: "Mind the diagonals.",
  windows: "Mind the windows.",
  jigsaw: "",
  knight: "Mind the knight's moves.",
  even: "Mind the shaded cells.",
  thermo: "Mind the thermometers.",
  dots: "Mind the dots.",
  cages: "Mind the cages.",
};

/** The extra ways to see that a mode adds. */
const ALSO_SEE: Partial<Record<Mode, string>> = {
  diagonal: "Cells on the same diagonal see each other too.",
  windows: "Cells in the same window see each other too.",
  knight: "Cells a knight's move apart see each other too.",
  cages: "Cells in the same cage see each other too.",
};

/**
 * The words of a step only know rows, columns and boxes. When the twist plays a part in it, this says so and shades
 * the evidence. A step that would work the same in classic sudoku stays as it is.
 */
export function explainTwist(step: Step, board: Board): Step {
  const alsoSee = ALSO_SEE[board.rules.mode];
  if (step.technique === "hidden-single") return explainHidden(step, board);
  if (step.technique === "naked-single") return explainNaked(step, board);
  const isNew = ([a, b]: Pair) => board.sees(a, b) && !inLine(a, b, board.rules);
  return alsoSee && sightLines(step, board).some(isNew) ? { ...step, explanation: `${step.explanation} ${alsoSee}` } : step;
}

type Pair = readonly [Cell, Cell];

/** The pairs of cells that see each other in the explanation of a step. */
function sightLines({ technique, key, other, eliminations, houses }: Step, board: Board): Pair[] {
  const [yellow, green, out] = [key, other, eliminations].map((marks) => marks.map(({ cell }) => cell));
  const between = (some: readonly Cell[], others: readonly Cell[]) => some.flatMap((a) => others.map((b): Pair => [a, b]));
  switch (technique) {
    case "shared-view": return between(out, yellow);
    case "skyscraper": case "two-string-kite": return between(out, green);
    case "xy-wing": return between([...out, ...yellow], green);
    case "w-wing": {
      const [[a, b], [c, d]] = [yellow, green];
      // Each yellow cell has to see one of the green ones. When both ways round work, the plain one is meant.
      const waysRound: Pair[][] = [[[a, c], [b, d]], [[a, d], [b, c]]];
      const plain = waysRound.find((pairs) => pairs.every(([one, other]) => inLine(one, other, board.rules)));
      return [...between(out, green), ...(plain ?? waysRound.flat())];
    }
    case "xyz-wing": return [...between([...out, ...yellow], green), ...between(out, yellow)];
    case "xy-chain": {
      const chain = [...yellow, green[1]];
      return [...between(out, green), ...chain.slice(1).map((cell, i): Pair => [chain[i], cell])];
    }
    case "simple-coloring": {
      // Either two cells of a color share a house, or the other cells see one of each color. Any one will do.
      const nearest = (cell: Cell, color: readonly Cell[]) =>
        color.find((other) => inLine(cell, other, board.rules)) ?? color.find((other) => board.sees(cell, other))!;
      return houses.length ? [] : out.flatMap((cell) => [yellow, green].map((color): Pair => [cell, nearest(cell, color)]));
    }
    default: return [];
  }
}

/** Why a digit can't go in a cell. */
type Reason =
  /** The digit is in the same row, column or box. */
  | { kind: "line" }
  /** The digit is in the same diagonal or window. */
  | { kind: "house"; house: House; holder: Cell }
  | { kind: "knight"; holder: Cell }
  | { kind: "clue"; clue: Clue }
  /** An earlier step ruled it out. */
  | { kind: "notes" };

function reasonAgainst(cell: Cell, digit: Digit, { values, rules }: Board): Reason {
  const holders = rules.peers[cell].filter((peer) => values[peer] === digit);
  if (holders.some((holder) => inLine(cell, holder, rules))) return { kind: "line" };
  for (const holder of holders) {
    const house = rules.houses.findIndex((cells) => cells.includes(cell) && cells.includes(holder));
    if (house >= 0) return { kind: "house", house, holder };
  }
  const clue = cluesAt(rules)[cell].find((clue) => has(ruledOutByClue(clue, cell, values), digit));
  if (clue) return { kind: "clue", clue };
  return holders.length ? { kind: "knight", holder: holders[0] } : { kind: "notes" };
}

const isByTwist = ({ kind }: Reason) => kind === "house" || kind === "knight" || kind === "clue";

/** The cells to shade so that the reason can be seen. */
const evidence = (reason: Reason): readonly Cell[] =>
  reason.kind === "house" || reason.kind === "knight" ? [reason.holder]
    : reason.kind === "clue" && reason.clue.kind !== "even" ? reason.clue.cells : [];

/** "The dot rules", or "The dots rule" when several of them do. */
function cluesDo(reasons: readonly Reason[], verb: string) {
  const clues = [...new Set(reasons.flatMap((reason) => (reason.kind === "clue" ? [reason.clue] : [])))];
  const [{ kind }] = clues;
  const name = kind === "thermo" ? "thermometer" : kind;
  return clues.length > 1 ? `The ${name}s ${verb}` : `The ${name} ${verb}s`;
}

/** Names up to two cells. More would be hard to follow, so they are counted instead. */
const cellList = (cells: readonly Cell[]) =>
  cells.length > 2 ? `${cells.length} cells` : listOf(cells.map(cellName));

function explainHidden(step: Step, board: Board): Step {
  const { rules, values } = board;
  const [{ cell: target, digit }] = step.placements;
  const [house] = step.houses;
  const others = rules.houses[house].filter((cell) => cell !== target && !values[cell]);
  const reasons = new Map(others.map((cell) => [cell, reasonAgainst(cell, digit, board)]));
  const twisted = others.filter((cell) => isByTwist(reasons.get(cell)!));
  if (!twisted.length) return step;

  const because = groupBy(twisted, (cell) => groupKey(reasons.get(cell)!)).map((cells) => {
    const reason = reasons.get(cells[0])!;
    const [where, are] = [cellList(cells), cells.length === 1 ? "is" : "are"];
    switch (reason.kind) {
      case "house":
        return `${capitalize(where)} ${are} ${rules.inHouse(reason.house)}, which already has ${aDigit(digit)}.`;
      case "knight":
        return cells.length === 1
          ? `${capitalize(where)} is a knight's move from the ${digit} in ${cellName(reason.holder)}.`
          : `${capitalize(where)} are a knight's move from ${aDigit(digit)}.`;
      case "clue":
        return reason.clue.kind === "even"
          ? `${capitalize(where)} ${are} shaded, so ${cells.length === 1 ? "it only takes" : "they only take"} even digits.`
          : `${cluesDo(cells.map((cell) => reasons.get(cell)!), "leave")} no room for ${aDigit(digit)} in ${where}.`;
      default:
        return "";
    }
  });
  const count = (kind: Reason["kind"]) => others.filter((cell) => reasons.get(cell)!.kind === kind).length;
  const [lineCount, noteCount] = [count("line"), count("notes")];
  if (lineCount === 1) because.push(`${noteCount ? "Another" : "The other"} one has ${aDigit(digit)} in its row, column or box.`);
  if (lineCount > 1) because.push(`${noteCount ? "Others" : "The others"} have ${aDigit(digit)} in their row, column or box.`);
  if (noteCount) because.push("The notes rule out the rest.");

  return {
    ...step,
    area: [...new Set(twisted.flatMap((cell) => evidence(reasons.get(cell)!)))],
    nudge: `${step.nudge} ${REMINDERS[rules.mode]}`,
    explanation: `${capitalize(rules.inHouse(house))}, the only place for ${digit} is ${spotIn(house, target)}. ${because.join(" ")}`,
  };
}

function explainNaked(step: Step, board: Board): Step {
  const { rules } = board;
  const [{ cell: target, digit }] = step.placements;
  const others = DIGITS.filter((other) => other !== digit);
  const reasons = new Map(others.map((other) => [other, reasonAgainst(target, other, board)]));
  const twisted = others.filter((other) => isByTwist(reasons.get(other)!));
  if (!twisted.length) return step;

  const because = groupBy(twisted, (other) => groupKey(reasons.get(other)!)).map((digits) => {
    const reason = reasons.get(digits[0])!;
    const which = listRanges(maskOf(digits));
    switch (reason.kind) {
      case "house": return `${capitalize(rules.houseName(reason.house))} already has ${which}.`;
      case "knight":
        return digits.length === 1
          ? `${capitalize(aDigit(digits[0]))} is a knight's move away.`
          : `${capitalize(which)} are a knight's move away.`;
      case "clue":
        return reason.clue.kind === "even"
          ? "It is shaded, so it has to be even."
          : `${cluesDo(digits.map((other) => reasons.get(other)!), "rule")} out ${which}.`;
      default: return "";
    }
  });
  const lineDigits = others.filter((other) => reasons.get(other)!.kind === "line");
  if (lineDigits.length) because.unshift(`Its row, column and box already have ${listRanges(maskOf(lineDigits))}.`);
  if (others.some((other) => reasons.get(other)!.kind === "notes")) because.push("The notes rule out the rest.");

  return {
    ...step,
    area: [...new Set(twisted.flatMap((other) => evidence(reasons.get(other)!)))],
    nudge: `${step.nudge} ${REMINDERS[rules.mode]}`,
    explanation: `${capitalize(cellName(target))} can only be ${digit}. ${because.join(" ")}`,
  };
}

/** Reasons that can share one sentence have the same key. */
const groupKey = (reason: Reason) => (reason.kind === "house" ? `house ${reason.house}` : reason.kind);

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return [...groups.values()];
}
