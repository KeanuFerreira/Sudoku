import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { CellDigit } from "../src/engine/board";
import { bit, boxOf, CELLS, columnOf, DIGITS, digitsIn, HOUSES, parseGrid, rowOf, sizeOf } from "../src/engine/grid";
import type { Cell, House, Mask } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import { explain } from "../src/engine/learn/explain";
import type { Explanation } from "../src/engine/learn/explain";
import type { Case, Stage } from "../src/engine/learn/explain/stage";
import { POSITIONS } from "../src/engine/learn/positions";
import { redraw } from "../src/engine/learn/redraw";
import { FINDERS } from "../src/engine/logic";
import { findSolutions } from "../src/engine/search";
import { choose, houseNamed, NUMBERS, placesFor, randomFrom, unionOf } from "./helpers";

// Reads every sentence of the lessons back, and checks it against the board and its solution.

interface Said {
  board: Board;
  solution: readonly number[];
  explanation: Explanation;
  stage: Stage;
  /** The case that the sentence belongs to. */
  shown: Case | undefined;
}

const cellsOf = (notes: readonly CellDigit[]) => [...new Set(notes.map(({ cell }) => cell))];
const maskOf = (text: string): Mask => unionOf((text.match(/\d/g) ?? []).map((digit) => bit(Number(digit))));
const isSame = (a: readonly number[], b: readonly number[]) => String([...a].sort((x, y) => x - y)) === String([...b].sort((x, y) => x - y));
const idsOf = (notes: readonly CellDigit[]) => notes.map(({ cell, digit }) => cell * 10 + digit);
const isOne = (items: readonly unknown[]) => new Set(items).size === 1;
const numberOf = (word: string) => NUMBERS.indexOf(word.toLowerCase());
const housesOf = (kind: string): House[] => [...HOUSES.keys()].filter((house) => ["row", "column", "box"][Math.floor(house / 9)] === kind);
const homeOf = (kind: string) => ({ row: rowOf, column: columnOf, box: boxOf })[kind]!;
const lines = (kind: string, numbers: string) => digitsIn(maskOf(numbers)).map((number) => housesOf(kind)[number - 1]);

function isTrue(sentence: string, { board, solution, explanation: { result }, stage, shown }: Said): boolean {
  const { candidates } = board;
  const { focus, houses, area, eliminations } = stage;
  const [yellow, green] = [cellsOf(stage.key), cellsOf(stage.other)];
  const right = shown?.right ?? [];
  const digit = focus!;
  const chain = [...stage.lines.map(({ from }) => from.cell), ...stage.lines.slice(-1).map(({ to }) => to.cell)];
  const isRight = (note: CellDigit) => solution[note.cell] === note.digit;
  const sees = (a: Cell, b: Cell) => board.sees(a, b);
  const places = (name: string, d: string | number = digit) => placesFor(board, Number(d), houseNamed(name));
  const twos = (kind: string) => housesOf(kind).map((house) => placesFor(board, digit, house)).filter((cells) => cells.length === 2);
  const notesIn = (cells: readonly Cell[], digits: Mask): CellDigit[] =>
    cells.flatMap((cell) => digitsIn(candidates[cell] & digits).map((d) => ({ cell, digit: d })));
  /** Whether the answer is all of these notes, and none of them is right. */
  const isAnswer = (notes: readonly CellDigit[]) => isSame(idsOf(notes), idsOf(result.eliminations)) && !notes.some(isRight);
  const elsewhere = (cells: readonly Cell[], d: Mask) => notesIn(cells.filter((cell) => !yellow.includes(cell)), d);
  const isRectangle = (cells: readonly Cell[]) =>
    cells.length === 4 && [rowOf, columnOf, boxOf].every((home) => new Set(cells.map(home)).size === 2);
  const cornersWith = (pair: Mask, plain: number) =>
    choose(CELLS.filter((cell) => candidates[cell] === pair), plain).some((cells) =>
      choose(CELLS.filter((cell) => !cells.includes(cell) && (plain === 3 || (candidates[cell] & pair) === pair)), 4 - plain)
        .some((others) => isRectangle([...cells, ...others])));

  const RULES: [RegExp, (...parts: string[]) => boolean][] = [
    // What to do, or what holds for every sudoku
    [/^(Go|Follow|Walk|Near the end|Look (for(?! two cells with only \d)|only at)|Start with one that|Tap|Which|A puzzle has only one solution|Cross out what would)\b/, () => true],
    [/^(Where a row, column or box has only two places for it, those two are partners|Its partners are green, their partners are yellow)\b/, () => true],
    [/^(If one (yellow|green) \d is right, |A board like that never has just one solution)/, () => true],
    [/^Look in (.+)\.$/, (name) => isSame(houses, [houseNamed(name)])],
    [/^Take the (\d)\.$/, (d) => digit === Number(d)],

    // Where to look
    [/^In one (row|column|box), all its places are in the same (row|column|box)\.$/, (here, there) =>
      housesOf(here).some((house) => isOne(placesFor(board, digit, house).map(homeOf(there))))],
    [/^Two cells there have the same two notes\.$/, () =>
      choose(HOUSES[houses[0]], 2).some(([a, b]) => candidates[a] === candidates[b] && sizeOf(candidates[a]) === 2)],
    [/^(\w+) cells there have only (\w+) digits between them\.$/, (count, digits) =>
      choose(HOUSES[houses[0]].filter((cell) => candidates[cell]), numberOf(count))
        .some((cells) => sizeOf(unionOf(cells.map((cell) => candidates[cell]))) === numberOf(digits))],
    [/^In (.+?), (the \d.*) only fit in (?:the same|these) (\w+) cells\.$/, (name, digits, count) => {
      const cells = [...new Set(digitsIn(maskOf(digits)).flatMap((d) => places(name, d)))];
      return cells.length === numberOf(count) && sizeOf(maskOf(digits)) === numberOf(count) && (!yellow.length || isSame(cells, yellow));
    }],
    [/^Two (row|column)s have only two places for it, in the same two (row|column)s\.$/, (base, cover) =>
      choose(twos(base), 2).some(([a, b]) => isSame(a.map(homeOf(cover)), b.map(homeOf(cover))))],
    [/^In (\w+) (row|column)s, all its places are in the same (\w+) (row|column)s\.$/, (count, base, width, cover) =>
      choose(housesOf(base).map((house) => placesFor(board, digit, house)).filter((cells) => cells.length), numberOf(count))
        .some((some) => new Set(some.flat().map(homeOf(cover))).size === numberOf(width))],
    [/^(?:Two (row|column)s|One row and one column) have only two places for it, and one end of each is in the same (row|column|box)\.$/, (base, joint) => {
      const pairs = base ? choose(twos(base), 2) : twos("row").flatMap((a) => twos("column").map((b) => [a, b]));
      return pairs.some(([a, b]) => a.some((one) => b.some((other) => one !== other && homeOf(joint)(one) === homeOf(joint)(other))));
    }],
    [/^One cell has (.+)\.$/, (digits) => candidates.includes(maskOf(digits)) && sizeOf(maskOf(digits)) === 3],
    [/^It sees two cells with two of these each, but not the same two\.$/, () => {
      const three = maskOf(stage.text.split(".")[0]);
      const wings = CELLS.filter((cell) => sizeOf(candidates[cell]) === 2 && !(candidates[cell] & ~three));
      return CELLS.some((pivot) => candidates[pivot] === three && !isOne(wings.filter((cell) => sees(pivot, cell)).map((cell) => candidates[cell])));
    }],
    [/^The colored cells have only (.+)\.$/, (digits) => area.every((cell) => sizeOf(candidates[cell]) === 2 && !(candidates[cell] & ~maskOf(digits)))],
    [/^Three of them are all different, and one sees both others\.$/, () =>
      choose(area, 3).some((cells) => new Set(cells.map((cell) => candidates[cell])).size === 3
        && cells.some((pivot) => cells.every((cell) => cell === pivot || sees(cell, pivot))))],
    [/^Look for two cells with only (\d) and (\d) that don't see each other\.$/, (a, b) =>
      choose(CELLS.filter((cell) => candidates[cell] === maskOf(a + b)), 2).some(([one, other]) => !sees(one, other))],
    [/^(Two|Three) cells with only (\d) and (\d) are corners of a rectangle (?:that lies )?in two boxes\.$/, (count, a, b) =>
      cornersWith(maskOf(a + b), numberOf(count))],
    [/^The other two have both digits, too\.$/, () => cornersWith(maskOf(stage.text.split(".")[0]), 2)],
    [/^Here every empty cell has two notes, except one\.$/, () => isSame(CELLS.filter((cell) => candidates[cell]).map((cell) => sizeOf(candidates[cell])).filter((size) => size !== 2), [3])],
    [/^Start with the yellow (\d)\.$/, (d) => stage.key.length === 1 && stage.key[0].digit === Number(d)],
    [/^The chain starts in the framed cell\.$/, () => isSame(yellow, green) && yellow.length === 1 && yellow[0] === cellsOf(result.other)[0]],
    [/^Say it isn't (\d)\.$/, (d) => stage.other[0].digit === Number(d)],
    [/^Then it is (\d)\.$/, (d) => candidates[yellow[0]] === (bit(Number(d)) | bit(stage.other[0].digit)) && stage.key[0].digit === Number(d)],

    // The pattern
    [/^The (\d) has only (\w+) places in (.+), and (?:both|all three) are in (.+)\.$/, (d, count, home, away) =>
      isSame(places(home, d), yellow) && yellow.length === numberOf(count) && yellow.every((cell) => HOUSES[houseNamed(away)].includes(cell))],
    [/^These (\w+) cells can only be (.+)\.$/, (count, digits) =>
      yellow.length === numberOf(count) && unionOf(yellow.map((cell) => candidates[cell])) === maskOf(digits)],
    [/^A cell doesn't need all (\w+)\.$/, (count) => yellow.some((cell) => sizeOf(candidates[cell]) < numberOf(count))],
    [/^A digit doesn't need to fit in all (\w+)\.$/, (count) => stage.key.length < numberOf(count) ** 2],
    [/^A (?:row|column) doesn't need a place in all (\w+)\.$/, (count) => stage.key.length < numberOf(count) ** 2],
    [/^In (row|column)s (.+), the (\d) (?:has only two places each, and they line up|only fits) in (row|column)s (.+)\.$/, (base, bases, d, cover, covers) => {
      const cells = lines(base, bases).map((house) => placesFor(board, Number(d), house));
      return isSame(cells.flat(), yellow) && isSame([...new Set(yellow.map(homeOf(cover)))].map((i) => i + 1), digitsIn(maskOf(covers)))
        && cells.length === sizeOf(maskOf(covers)) && (cells.length > 2 || cells.every((line) => line.length === 2));
    }],
    [/^The (\d) has two places in (.+) and two in (.+)\.$/, (d, a, b) =>
      [a, b].every((name) => places(name, d).length === 2) && isSame([...places(a, d), ...places(b, d)], [...yellow, ...green])],
    [/^The yellow ones share (.+), so only one can be right\.$/, (name) =>
      yellow.length === 2 && (name === "a box" ? isOne(yellow.map(boxOf)) : yellow.every((cell) => HOUSES[houseNamed(name)].includes(cell)))],
    [/^Each line joins two partners\.$/, () => stage.lines.length > 0 && stage.lines.every(({ from, to }) =>
      [...HOUSES.keys()].some((house) => isSame(placesFor(board, digit, house), [from.cell, to.cell])))],
    [/^One of them is yellow and the other is green\.$/, () => stage.lines.every(({ from, to }) => yellow.includes(from.cell) !== yellow.includes(to.cell)
      && [from, to].every(({ cell }) => yellow.includes(cell) !== green.includes(cell)))],
    [/^The yellow cell is (.+)\.$/, (digits) => yellow.length === 1 && candidates[yellow[0]] === maskOf(digits)],
    [/^It sees both green cells: one is (.+), the other is (.+)\.$/, (one, other) =>
      isSame(green.map((cell) => candidates[cell]), [maskOf(one), maskOf(other)]) && green.every((cell) => sees(cell, yellow[0]))],
    [/^In (.+), the (\d) has only two places, the yellow ones\.$/, (name, d) => isSame(places(name, d), yellow)],
    [/^Each of them sees one of the green cells\.$/, () => [yellow, [...yellow].reverse()].some((pair) => pair.every((cell, i) => sees(cell, green[i])))],
    [/^A chain of (\w+) cells: each shares one digit with the cell before and the other with the next\.$/, (count) => {
      // Each cell is entered by one digit and left by the other. Anything else would prove nothing.
      let enters = result.eliminations[0].digit;
      const isWalk = chain.every((cell, i) => {
        if (sizeOf(candidates[cell]) !== 2 || !board.allows(cell, enters) || (i > 0 && !sees(cell, chain[i - 1]))) return false;
        [enters] = digitsIn(candidates[cell] & ~bit(enters));
        return true;
      });
      return isWalk && chain.length === numberOf(count) && isSame(cellsOf([...stage.key, ...stage.other]), chain);
    }],
    [/^Both ends have an? (\d) left\.$/, (d) => [stage.lines[0].from, stage.lines.at(-1)!.to].every((shared, i) =>
      candidates[shared.cell] === (bit(Number(d)) | bit(shared.digit)) && isSame(green, [chain[0], chain.at(-1)!]) && shared.cell === chain.at(-i))],
    [/^The yellow cells are three corners of a rectangle in two rows, two columns and two boxes\.$/, () =>
      yellow.length === 3 && isRectangle([...yellow, ...area]) && isOne(yellow.map((cell) => candidates[cell]))],
    [/^The fourth has other notes, too\.$/, () => area.length === 1 && candidates[area[0]] !== candidates[yellow[0]]],
    [/^Two corners have only (.+)\.$/, (digits) => yellow.filter((cell) => candidates[cell] === maskOf(digits)).length === 2],
    [/^The other two have one more note: (\d)\.$/, (d) => {
      const pair = maskOf(stage.text.split(".")[0]);
      return isRectangle(yellow) && green.length === 2 && green.every((cell) => candidates[cell] === (pair | bit(Number(d))));
    }],
    [/^In (.+), the (\d) only fits in these two corners\.$/, (name, d) => isSame(places(name, d), green) && isRectangle([...yellow, ...green])],
    [/^So one of the green (\d)s is right\.$/, (d) => green.filter((cell) => solution[cell] === Number(d)).length === 1],
    [/^This cell has three\.$/, () => yellow.length === 1 && stage.key.length === 3 && sizeOf(candidates[yellow[0]]) === 3],

    // Why it works
    [/^One of them has to be the (\d)\.$/, (d) => yellow.filter((cell) => solution[cell] === Number(d)).length === 1],
    [/^Whichever it is, (.+) gets its (\d) here\.$/, (name, d) =>
      right.length === 1 && right[0].digit === Number(d) && yellow.every((cell) => HOUSES[houseNamed(name)].includes(cell))],
    [/^One of them is the (\d), the other is the (\d)\.$/, (a, b) => isSame(yellow.map((cell) => solution[cell]), [Number(a), Number(b)])],
    [/^Each of them takes a different digit, so together they use up (.+)\.$/, (digits) => isSame(yellow.map((cell) => solution[cell]), digitsIn(maskOf(digits)))],
    [/^(\w+) digits need (\w+) cells\.$/, (digits, cells) => numberOf(digits) === numberOf(cells) && right.length === numberOf(cells)],
    [/^(Either way, both digits are taken|(Either way|However they fall), these cells are full)\.$/, () =>
      isSame(cellsOf(right), yellow) && isSame(right.map((note) => note.digit), yellow.map((cell) => solution[cell]))],
    [/^The (\d)s take two opposite corners\.$/, (d) =>
      right.length === 2 && right.every((note) => note.digit === Number(d) && yellow.includes(note.cell)) && !sees(right[0].cell, right[1].cell)],
    [/^Either way, both (row|column)s get their \d here\.$/, (cover) => new Set(right.map(({ cell }) => homeOf(cover)(cell))).size === 2],
    [/^Each (row|column) needs its \d in a (row|column) of its own\.$/, (base, cover) => new Set([base, cover]).size === 2],
    [/^So (\w+) (row|column)s fill (\w+) (row|column)s\.$/, (count, base, width, cover) =>
      new Set(right.map(({ cell }) => homeOf(base)(cell))).size === numberOf(count) && new Set(right.map(({ cell }) => homeOf(cover)(cell))).size === numberOf(width)],
    [/^Take the green (\d) in (.+)\.$/, (d, name) => green.filter((cell) => places(name, d).includes(cell)).length === 1 && places(name, d).includes(right[0].cell)],
    [/^Say it is right\.$/, () => right.length === 1 && green.includes(right[0].cell)],
    [/^Say it is wrong\.$/, () => right.length === 2 && green.filter((cell) => cell !== right[1].cell).length === 1],
    [/^Then (.+) takes its yellow (\d), so (.+) takes its green one\.$/, (a, d, b) => {
      const [first, second] = right.map(({ cell }) => cell);
      const [wrong] = green.filter((cell) => cell !== second);
      const out = yellow.find((cell) => cell !== first)!;
      return isSame(places(a, d), [first, wrong]) && isSame(places(b, d), [out, second]) && sees(first, out);
    }],
    [/^But two of them share (.+), and that can't be\.$/, (name) => right.filter(({ cell }) => HOUSES[houseNamed(name)].includes(cell)).length > 1],
    [/^Say (?:the yellow cell|it) is (\d)\.$/, (d) => right[0].digit === Number(d) && board.allows(right[0].cell, Number(d))],
    [/^Then the green cell with the (\d) has to be (\d)\.$/, (a, b) =>
      right[1].digit === Number(b) && green.includes(right[1].cell) && candidates[right[1].cell] === maskOf(a + b) && sees(right[0].cell, right[1].cell)],
    [/^Then the (\d) is in the yellow cell itself\.$/, (d) => right.length === 1 && yellow.includes(right[0].cell) && result.eliminations.every((note) => note.digit === Number(d))],
    [/^Say this yellow (\d) is right\.$/, (d) => right[0].digit === Number(d) && yellow.includes(right[0].cell)],
    [/^Then the green cell that it sees can't be (\d), so it is (\d)\.$/, (a, b) =>
      right[1].digit === Number(b) && candidates[right[1].cell] === maskOf(a + b) && isSame(green.filter((cell) => sees(cell, right[0].cell)), [right[1].cell])],
    [/^Take the cell at one end\.$/, () => right.length === 1 && right[0].cell === green[0]],
    [/^Then the next cell can't be, and so on down the chain: (.+)\.$/, (digits) => digits === right.map((note) => note.digit).join(", ")
      && right.slice(1).every(({ cell, digit: d }, i) => sees(cell, right[i].cell) && candidates[cell] === (bit(d) | bit(right[i].digit)))],
    [/^Say the fourth corner is (.+) too\.$/, (digits) => isRectangle(cellsOf(right)) && isSame(area.filter((cell) => cellsOf(right).includes(cell)), area)
      && right.filter(({ cell }) => area.includes(cell)).every((note) => digitsIn(maskOf(digits)).includes(note.digit))],
    [/^Say no corner is (\d)\.$/, (d) => isRectangle(cellsOf(right)) && right.every((note) => note.digit !== Number(d)) && green.every((cell) => board.allows(cell, Number(d)))],
    [/^Say the other corner in (.+) is (\d)\.$/, (name, d) => {
      // One of the two takes the digit that has no other place there.
      const here = right.filter(({ cell }) => HOUSES[houseNamed(name)].includes(cell));
      const [one, ...more] = here.filter((note) => note.digit !== Number(d));
      return isRectangle(cellsOf(right)) && isSame(cellsOf(here), green) && !more.length && isSame(places(name, one.digit), green);
    }],
    [/^Then the (\d)s and (\d)s could trade places, and the puzzle would have two solutions\.$/, (a, b) =>
      right.every((note) => board.allows(note.cell, note.digit)) && [Number(a), Number(b)].every((d) => {
        const two = right.filter((note) => note.digit === d).map(({ cell }) => cell);
        return two.length === 2 && !sees(two[0], two[1]);
      })],
    [/^The puzzle has only one solution, so at least one green (\d) is right\.$/, (d) => green.some((cell) => solution[cell] === Number(d))],
    [/^In (.+), the (\d) still has three places\.$/, (name, d) => places(name, d).length === 3 && isSame(places(name, d), yellow)],
    [/^Every other missing digit has two\.$/, () => DIGITS.every((d) => d === digit || [0, 2].includes(placesFor(board, d, houses[0]).length))],
    [/^Without this (\d), every digit would have exactly two places wherever it is missing\.$/, (d) => [...HOUSES.keys()].every((house) =>
      DIGITS.every((other) => [0, 2].includes(placesFor(board, other, house).filter((cell) => other !== Number(d) || cell !== yellow[0]).length)))],

    // What follows
    [/^Cross out every other (.+) in (row|column)s (.+)\.$/, (d, kind, numbers) => isAnswer(elsewhere(lines(kind, numbers).flatMap((house) => HOUSES[house]), maskOf(d)))],
    [/^Cross out every other (\d.*) in (the .+ box|row \d|column \d)\.$/, (digits, name) => isAnswer(elsewhere(HOUSES[houseNamed(name)], maskOf(digits)))],
    [/^Cross out every other note in these (\w+) cells\.$/, (count) => yellow.length === numberOf(count) && isAnswer(notesIn(yellow, ~unionOf(stage.key.map((note) => bit(note.digit)))))],
    [/^Cross out every green (\d)\.$/, () => isAnswer(stage.other)],
    [/^This cell is (\d)\.$/, (d) => solution[yellow[0]] === Number(d)],
    [/^(Cross out its other two notes|The \d goes here, and that crosses out the other two notes)\.$/, () => isAnswer(notesIn(yellow, ~bit(stage.key[0].digit))) && result.eliminations.length === 2],
    [/^At least one of the (?:green (\d)s is right|three cells is (\d)), so a cell that sees (?:both|all three) can't be (\d)\.$/, (one, other, d) => {
      const cells = other ? [...yellow, ...green] : green;
      return (one ?? other) === d && cells.length === (other ? 3 : 2) && cells.some((cell) => solution[cell] === Number(d))
        && isAnswer(notesIn(CELLS.filter((cell) => cells.every((cause) => sees(cell, cause))), bit(Number(d))));
    }],
    [/^One of the colors is right, so a cell that sees both can't be (\d)\.$/, (d) =>
      [stage.key, stage.other].filter((color) => color.every(isRight)).length === 1
      && isAnswer(notesIn(CELLS.filter((cell) => [yellow, green].every((color) => !color.includes(cell) && color.some((other) => sees(cell, other)))), bit(Number(d))))],
    [/^Green can't be right, and that crosses out every green (\d)\.$/, () => !stage.other.some(isRight) && isAnswer(stage.other)],
    [/^(Both|All \w+) (row|column)s get their (\d) from these (?:row|column)s, so no other cell in them can be \3\.$/, (_, cover, d) =>
      houses.every((house) => housesOf(cover).includes(house) && yellow.some((cell) => HOUSES[house].includes(cell) && solution[cell] === Number(d)))
      && isAnswer(elsewhere(houses.flatMap((house) => HOUSES[house]), bit(Number(d))))],
    [/^(.+) has its (\d) in one of these cells, so no other cell there can be \2\.$/, (name, d) =>
      yellow.some((cell) => solution[cell] === Number(d)) && isAnswer(elsewhere(HOUSES[houseNamed(name)], bit(Number(d))))],
    [/^(The \d.*) are taken, so no other cell in (.+) can have them\.$/, (digits, name) =>
      isSame(yellow.map((cell) => solution[cell]), digitsIn(maskOf(digits))) && isAnswer(elsewhere(HOUSES[houseNamed(name)], maskOf(digits)))],
    [/^(The \d.*) fill these cells, so there is no room in them for anything else\.$/, (digits) =>
      isSame(yellow.map((cell) => solution[cell]), digitsIn(maskOf(digits))) && isAnswer(notesIn(yellow, ~maskOf(digits)))],
    [/^The puzzle has only one solution, so (?:the fourth corner|neither green cell) can('t)? be (.+)\.$/, (not, digits) =>
      Boolean(not) === area.length > 0 && isAnswer(notesIn(area.length ? area : green, maskOf(digits))) && eliminations.length > 0],
  ];
  const fitting = RULES.filter(([pattern]) => pattern.test(sentence));
  return fitting.length === 1 && fitting[0][1](...fitting[0][0].exec(sentence)!.slice(1));
}

describe.each(LESSONS)("every sentence about %s", (lesson) => {
  it("is true", () => {
    const random = randomFrom(LESSONS.indexOf(lesson) + 1);
    const { led, practice } = POSITIONS[lesson];
    for (const position of [...led, ...practice]) {
      const values = parseGrid(position);
      for (const drawn of [values, redraw(values, random), redraw(values, random)]) {
        const board = Board.from(drawn);
        const [solution] = findSolutions(drawn, 1);
        const explanation = explain(FINDERS[lesson](board)!, board);
        for (const stage of [...explanation.stages, explanation.turn, explanation.result]) {
          for (const shown of stage.cases.length ? stage.cases : [undefined]) {
            const text = shown?.text ?? stage.text;
            expect(text).not.toBe("");
            for (const sentence of text.split(/(?<=[.?]) /)) {
              expect(sentence).toSatisfy(() => isTrue(sentence, { board, solution, explanation, stage, shown }), "which is true");
            }
          }
        }
      }
    }
  });
});
