import type { Board, Step } from "../board";
import { cellName, DIGITS, has, maskOf } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { cluesAt, inLine } from "../rules";
import { aDigit, capitalize, listOf, listRanges, spotIn } from "../techniques/words";
import { ruledOutByClue } from "./clues";
import type { Clue } from "./clues";
import type { Mode } from "./modes";
import { say } from "../../language";

/** Added to a nudge that depends on the twist. In a jigsaw none does, as it has rows, columns and boxes and no more. */
const REMINDERS: Record<Mode, string> = {
  classic: "",
  diagonal: say("Mind the diagonals.", "Denk an die Diagonalen."),
  windows: say("Mind the windows.", "Denk an die Fenster."),
  jigsaw: "",
  knight: say("Mind the knight's moves.", "Denk an die Springerzüge."),
  even: say("Mind the shaded cells.", "Denk an die schattierten Felder."),
  thermo: say("Mind the thermometers.", "Denk an die Thermometer."),
  dots: say("Mind the dots.", "Denk an die Punkte."),
  cages: say("Mind the cages.", "Denk an die Käfige."),
};

/** The extra ways to see that a mode adds. */
const ALSO_SEE: Partial<Record<Mode, string>> = {
  diagonal: say("Cells on the same diagonal see each other too.", "Felder auf derselben Diagonale sehen sich auch."),
  windows: say("Cells in the same window see each other too.", "Felder im selben Fenster sehen sich auch."),
  knight: say(
    "Cells a knight's move apart see each other too.",
    "Felder, die einen Springerzug auseinanderliegen, sehen sich auch.",
  ),
  cages: say("Cells in the same cage see each other too.", "Felder im selben Käfig sehen sich auch."),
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

/** The clues that rule something out, all of one kind. */
function cluesIn(reasons: readonly Reason[]) {
  const clues = new Set(reasons.flatMap((reason) => (reason.kind === "clue" ? [reason.clue] : [])));
  const [{ kind }] = clues;
  return { kind, areMany: clues.size > 1 };
}

/** "The dot rules", or "The dots rule" when several of them do. */
function cluesDo(reasons: readonly Reason[], verb: string) {
  const { kind, areMany } = cluesIn(reasons);
  const name = kind === "thermo" ? "thermometer" : kind;
  return areMany ? `The ${name}s ${verb}` : `The ${name} ${verb}s`;
}

const GERMAN_CLUES = {
  even: { one: "Die Schattierung", many: "Die Schattierungen", ofOne: "der Schattierung", ofMany: "der Schattierungen" },
  thermo: { one: "Das Thermometer", many: "Die Thermometer", ofOne: "des Thermometers", ofMany: "der Thermometer" },
  dot: { one: "Der Punkt", many: "Die Punkte", ofOne: "des Punkts", ofMany: "der Punkte" },
  cage: { one: "Der Käfig", many: "Die Käfige", ofOne: "des Käfigs", ofMany: "der Käfige" },
} as const satisfies Record<Clue["kind"], object>;

/** "Wegen des Punkts", or "Wegen der Punkte" when there are several. */
function becauseOfClues(reasons: readonly Reason[]) {
  const { kind, areMany } = cluesIn(reasons);
  return `Wegen ${GERMAN_CLUES[kind][areMany ? "ofMany" : "ofOne"]}`;
}

/** "Der Punkt schließt 5 aus." */
function cluesRuleOut(reasons: readonly Reason[], which: string) {
  const { kind, areMany } = cluesIn(reasons);
  return `${GERMAN_CLUES[kind][areMany ? "many" : "one"]} ${areMany ? "schließen" : "schließt"} ${which} aus.`;
}

/** Names up to two cells. More would be hard to follow, so they are counted instead. */
const cellList = (cells: readonly Cell[]) =>
  cells.length > 2 ? say(`${cells.length} cells`, `${cells.length} Felder`) : listOf(cells.map(cellName));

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
    const where = cellList(cells);
    const isOne = cells.length === 1;
    const are = say(isOne ? "is" : "are", isOne ? "liegt" : "liegen");
    switch (reason.kind) {
      case "house":
        return say(
          `${capitalize(where)} ${are} ${rules.inHouse(reason.house)}, which already has ${aDigit(digit)}.`,
          `${where} ${are} ${rules.inHouse(reason.house)}, und dort steht schon eine ${digit}.`,
        );
      case "knight":
        return isOne
          ? say(
            `${capitalize(where)} is a knight's move from the ${digit} in ${cellName(reason.holder)}.`,
            `${where} liegt einen Springerzug von der ${digit} in ${cellName(reason.holder)} entfernt.`,
          )
          : say(
            `${capitalize(where)} are a knight's move from ${aDigit(digit)}.`,
            `${where} liegen einen Springerzug von einer ${digit} entfernt.`,
          );
      case "clue": {
        const those = cells.map((cell) => reasons.get(cell)!);
        return reason.clue.kind === "even"
          ? say(
            `${capitalize(where)} ${are} shaded, so ${isOne ? "it only takes" : "they only take"} even digits.`,
            `${where} ${isOne ? "ist" : "sind"} schattiert, also passen dort nur gerade Ziffern hin.`,
          )
          : say(
            `${cluesDo(those, "leave")} no room for ${aDigit(digit)} in ${where}.`,
            `${becauseOfClues(those)} ist in ${where.replace(/Felder$/, "Feldern")} kein Platz für eine ${digit}.`,
          );
      }
      default:
        return "";
    }
  });
  const count = (kind: Reason["kind"]) => others.filter((cell) => reasons.get(cell)!.kind === kind).length;
  const [lineCount, noteCount] = [count("line"), count("notes")];
  if (lineCount === 1) because.push(say(
    `${noteCount ? "Another" : "The other"} one has ${aDigit(digit)} in its row, column or box.`,
    `${noteCount ? "Ein weiteres" : "Das andere"} hat eine ${digit} in seiner Zeile, seiner Spalte oder seinem Block.`,
  ));
  if (lineCount > 1) because.push(say(
    `${noteCount ? "Others" : "The others"} have ${aDigit(digit)} in their row, column or box.`,
    `${noteCount ? "Andere" : "Die anderen"} haben eine ${digit} in ihrer Zeile, ihrer Spalte oder ihrem Block.`,
  ));
  if (noteCount) because.push(say("The notes rule out the rest.", "Den Rest schließen die Notizen aus."));

  return {
    ...step,
    area: [...new Set(twisted.flatMap((cell) => evidence(reasons.get(cell)!)))],
    nudge: `${step.nudge} ${REMINDERS[rules.mode]}`,
    explanation: say(
      `${capitalize(rules.inHouse(house))}, the only place for ${digit} is ${spotIn(house, target)}. ${because.join(" ")}`,
      `${capitalize(rules.inHouse(house))} passt die ${digit} nur in ${spotIn(house, target)}. ${because.join(" ")}`,
    ),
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
      case "house":
        return say(
          `${capitalize(rules.houseName(reason.house))} already has ${which}.`,
          `${capitalize(rules.inHouse(reason.house))} ${stand(digits)} schon ${which}.`,
        );
      case "knight":
        return digits.length === 1
          ? say(`${capitalize(aDigit(digits[0]))} is a knight's move away.`, `Eine ${digits[0]} ist einen Springerzug entfernt.`)
          : say(`${capitalize(which)} are a knight's move away.`, `${which} sind einen Springerzug entfernt.`);
      case "clue": {
        const those = digits.map((other) => reasons.get(other)!);
        return reason.clue.kind === "even"
          ? say("It is shaded, so it has to be even.", "Es ist schattiert, also muss die Ziffer gerade sein.")
          : say(`${cluesDo(those, "rule")} out ${which}.`, cluesRuleOut(those, which));
      }
      default: return "";
    }
  });
  const lineDigits = others.filter((other) => reasons.get(other)!.kind === "line");
  if (lineDigits.length) because.unshift(say(
    `Its row, column and box already have ${listRanges(maskOf(lineDigits))}.`,
    `In seiner Zeile, seiner Spalte und seinem Block ${stand(lineDigits)} schon ${listRanges(maskOf(lineDigits))}.`,
  ));
  if (others.some((other) => reasons.get(other)!.kind === "notes")) because.push(say(
    "The notes rule out the rest.",
    "Den Rest schließen die Notizen aus.",
  ));

  return {
    ...step,
    area: [...new Set(twisted.flatMap((other) => evidence(reasons.get(other)!)))],
    nudge: `${step.nudge} ${REMINDERS[rules.mode]}`,
    explanation: say(
      `${capitalize(cellName(target))} can only be ${digit}. ${because.join(" ")}`,
      `Ins Feld in ${cellName(target)} passt nur die ${digit}. ${because.join(" ")}`,
    ),
  };
}

const stand = (digits: readonly Digit[]) => (digits.length === 1 ? "steht" : "stehen");

/** Reasons that can share one sentence have the same key. */
const groupKey = (reason: Reason) => (reason.kind === "house" ? `house ${reason.house}` : reason.kind);

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return [...groups.values()];
}
