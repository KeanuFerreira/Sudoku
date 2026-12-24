import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CellDigit } from "../src/engine/board";
import { columnOf, digitsIn, has, rowOf } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { exerciseFor } from "../src/engine/learn/exercise";
import { newStudy, reduceStudy } from "../src/game/study";
import { Drawing } from "../src/ui/learn/Drawing";
import { pictureOf } from "../src/ui/learn/picture";
import type { Picture } from "../src/ui/learn/picture";

type Point = readonly [x: number, y: number];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Points all along a line, its curves included. */
function pointsOn(path: string) {
  const points: Point[] = [];
  let last: Point = [0, 0];
  for (const [, command, numbers] of path.matchAll(/([MLQ])([^MLQ]+)/g)) {
    const to = [...numbers.matchAll(/(\S+) (\S+)/g)].map(([, x, y]): Point => [Number(x), Number(y)]);
    const end = to.at(-1)!;
    // A straight line is a curve whose handle is halfway.
    const handle: Point = command === "Q" ? to[0] : [(last[0] + end[0]) / 2, (last[1] + end[1]) / 2];
    const at = (t: number, i: 0 | 1) => (1 - t) ** 2 * last[i] + 2 * (1 - t) * t * handle[i] + t ** 2 * end[i];
    if (command !== "M") for (let step = 0; step <= 40; step++) points.push([at(step / 40, 0), at(step / 40, 1)]);
    last = end;
  }
  return points;
}

const roomToEdge = (line: readonly Point[]) => Math.min(...line.flatMap(([x, y]) => [x, y, 9 - x, 9 - y]));

/** How far two lines run along each other. */
function sharedBy(line: readonly Point[], other: readonly Point[]) {
  const shared = line.filter((point) => other.some((another) => distance(point, another) < 0.06));
  return shared.length ? distance(shared[0], shared.at(-1)!) : 0;
}

const pathsOn = (picture: Picture) =>
  [...renderToStaticMarkup(createElement(Drawing, { picture })).matchAll(/<path[^>]* d="([^"]+)"/g)].map(([, d]) => d);

/** Each picture that the tips of a lesson show, and the one with the answer. */
function* picturesOf(lesson: Lesson, count: number) {
  for (let index = 0; index < count; index++) {
    let study = newStudy(exerciseFor(lesson, index));
    for (const { cases } of study.exercise.explanation.stages) {
      study = reduceStudy(study, { type: "next" });
      for (const i of cases.length ? cases.keys() : [0]) {
        yield { place: `board ${index}, case ${i}`, picture: pictureOf({ ...study, case: i }) };
      }
    }
    yield { place: `answer ${index}`, picture: pictureOf(reduceStudy(study, { type: "show" })) };
  }
}

/** The middle of a note, in cells. */
function middleOf({ cell, digit }: CellDigit): Point {
  const within = (place: number) => 0.03 + ((place + 0.5) * 0.94) / 3;
  return [columnOf(cell) + within((digit - 1) % 3), rowOf(cell) + within(Math.floor((digit - 1) / 3))];
}

describe.each(LESSONS)("what is drawn for %s", (lesson) => {
  const pictures = [...picturesOf(lesson, 60)];

  it("stays on the board", () => {
    for (const { place, picture } of pictures) for (const path of pathsOn(picture)) {
      expect(roomToEdge(pointsOn(path)), place).toBeGreaterThan(0.03);
    }
  });

  it("joins the notes that belong together, and keeps clear of other ones with a color and of other lines", () => {
    for (const { place, picture } of pictures) {
      const { looks, lines } = picture;
      const colored = looks.flatMap(({ tipKey, tipOther }, cell) => digitsIn(tipKey | tipOther).map((digit) => ({ cell, digit })));
      const paths = pathsOn(picture);
      const drawn: Point[][] = [];
      for (const [i, { from, to }] of lines.entries()) {
        const [start, end] = [middleOf(from), middleOf(to)];
        const points = pointsOn(paths[i]);
        expect(Math.max(distance(points[0], start), distance(points.at(-1)!, end)), place).toBeLessThan(0.25);
        // What a crossed out note sees can lie in one line, one behind the other.
        const isSight = has(looks[from.cell].tipRemoved, from.digit);
        const others = colored.filter(({ cell, digit }) =>
          !(isSight && digit === from.digit) && ![from, to].some((own) => own.cell === cell && own.digit === digit)).map(middleOf);
        const roomOf = (line: Point[]) => Math.min(...line.flatMap((point) => others.map((other) => distance(point, other))));
        expect(roomOf(points), place).toBeGreaterThan(0.13);
        if (!isSight) for (const other of drawn) expect(sharedBy(points, other), place).toBeLessThan(0.35);
        // It only bends where something is in the way.
        const straight = pointsOn(`M${start.join(" ")}L${end.join(" ")}`);
        const isFree = roomOf(straight) > 0.17 && (isSight || drawn.every((other) => sharedBy(straight, other) < 0.1));
        if (isFree) expect(paths[i], place).not.toContain("Q");
        if (!isSight) drawn.push(points);
      }
    }
  });
});

describe("an arrow of a chain", () => {
  const through = (...cells: Cell[]): Picture => {
    const supposed = cells.map((cell) => ({ cell, digit: 1, isGreen: false }));
    return { looks: [], hasLens: true, isLit: false, supposed, isChain: true, lines: [], passing: [] };
  };
  /** They come first, then the strokes through notes. Each head is a path of its own. */
  const arrowsOn = (picture: Picture) =>
    pathsOn(picture).slice(0, picture.supposed.length - 1).map((path) => pointsOn(path.split(/(?<=.)M/)[0]));

  /** It leaves out the cells in between, and doesn't run where another one does. */
  function check(picture: Picture, place: string) {
    const centers = picture.supposed.map(({ cell }): Point => [columnOf(cell) + 0.5, rowOf(cell) + 0.5]);
    const arrows = arrowsOn(picture);
    expect(arrows, place).toHaveLength(centers.length - 1);
    for (const [i, arrow] of arrows.entries()) {
      expect(Math.max(distance(arrow[0], centers[i]), distance(arrow.at(-1)!, centers[i + 1])), place).toBeLessThan(0.5);
      for (const center of centers) expect(Math.min(...arrow.map((point) => distance(point, center))), place).toBeGreaterThan(0.4);
      for (const other of arrows.slice(0, i)) expect(sharedBy(arrow, other), place).toBeLessThan(0.35);
    }
  }

  it("can be told from every other one", () => {
    const chains = [...picturesOf("xy-chain", 100)].filter(({ picture }) => picture.isChain);
    expect(chains.length).toBeGreaterThanOrEqual(100);
    for (const { picture, place } of chains) check(picture, place);
  });

  // Two run along this row or column in opposite directions, and both have to pass another cell.
  it.each([["row", [41, 5, 0, 36, 44, 38]], ["column", [49, 45, 0, 4, 76, 22]]])("can also be told in the middle %s", (_, cells) => {
    check(through(...cells), "");
  });

  it("passes a cell at the edge of the board on the inside", () => {
    for (const [one, between, other] of [[0, 27, 54], [8, 35, 62], [0, 3, 6], [72, 75, 78]]) {
      for (const [from, to] of [[one, other], [other, one]]) {
        const picture = through(from, to, between);
        check(picture, `${from} to ${to}`);
        expect(roomToEdge(arrowsOn(picture)[0]), `${from} to ${to}`).toBeGreaterThan(0.4);
      }
    }
  });
});
