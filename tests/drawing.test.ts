import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { columnOf, rowOf } from "../src/engine/grid";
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

const pathsOn = (picture: Picture) =>
  [...renderToStaticMarkup(createElement(Drawing, { picture })).matchAll(/<path[^>]* d="([^"]+)"/g)].map(([, d]) => d);

/** Each picture that the tips of a lesson show. */
function* picturesOf(lesson: Lesson, count: number) {
  for (let index = 0; index < count; index++) {
    let study = newStudy(exerciseFor(lesson, index));
    for (const { cases } of study.exercise.explanation.stages) {
      study = reduceStudy(study, { type: "next" });
      for (const i of cases.length ? cases.keys() : [0]) {
        yield { place: `board ${index}, case ${i}`, picture: pictureOf({ ...study, case: i }) };
      }
    }
  }
}

it.each(LESSONS)("all that is drawn for %s stays on the board", (lesson) => {
  for (const { place, picture } of picturesOf(lesson, 60)) for (const path of pathsOn(picture)) {
    const room = Math.min(...pointsOn(path).flatMap(([x, y]) => [x, y, 9 - x, 9 - y]));
    expect(room, place).toBeGreaterThan(0.03);
  }
});

describe("an arrow of a chain", () => {
  /** It leaves out the cells in between, and doesn't run where another one does. */
  function check(picture: Picture, place: string) {
    const centers = picture.supposed.map(({ cell }): Point => [columnOf(cell) + 0.5, rowOf(cell) + 0.5]);
    // The arrows come first, then the strokes through notes. Each head is a path of its own.
    const arrows = pathsOn(picture).slice(0, centers.length - 1).map((path) => pointsOn(path.split(/(?<=.)M/)[0]));
    for (const [i, arrow] of arrows.entries()) {
      for (const center of centers) expect(Math.min(...arrow.map((point) => distance(point, center))), place).toBeGreaterThan(0.4);
      for (const other of arrows.slice(0, i)) {
        const shared = arrow.filter((point) => other.some((another) => distance(point, another) < 0.06));
        expect(shared.length ? distance(shared[0], shared.at(-1)!) : 0, place).toBeLessThan(0.35);
      }
    }
  }

  it("can be told from every other one", () => {
    const chains = [...picturesOf("xy-chain", 100)].filter(({ picture }) => picture.isChain);
    expect(chains.length).toBeGreaterThanOrEqual(100);
    for (const { picture, place } of chains) check(picture, place);
  });

  // Two run along this row or column in opposite directions, and both have to pass another cell.
  it.each([["row", [41, 5, 0, 36, 44, 38]], ["column", [49, 45, 0, 4, 76, 22]]])("can also be told in the middle %s", (_, cells) => {
    const supposed = cells.map((cell) => ({ cell, digit: 1, isGreen: false }));
    check({ looks: [], hasLens: true, isLit: false, supposed, isChain: true, lines: [], passing: [] }, "");
  });
});
