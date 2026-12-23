import { memo } from "react";
import { CELLS, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import type { Clue } from "../../engine/modes/clues";
import { WINDOWS } from "../../engine/modes/layouts";
import type { Regions } from "../../engine/modes/layouts";
import type { Twist } from "../../engine/modes/rulesFor";
import { Cage } from "./Cage";
import "./Marks.css";

/** What a game mode prints on the board, between the cells and their digits. One unit is one cell. */
export const Marks = memo(function Marks({ twist: { mode = "classic", clues = [], regions } }: { twist: Twist }) {
  if (mode === "classic" || mode === "knight") return null;
  return (
    <svg className="marks" viewBox="0 0 9 9" aria-hidden="true">
      {mode === "diagonal" && <path className="mark-diagonal" d="M0 0L9 9M9 0L0 9" />}
      {mode === "windows" && WINDOWS.map(([first]) => (
        <rect key={first} className="mark-window" x={columnOf(first)} y={rowOf(first)} width={3} height={3} />
      ))}
      {mode === "jigsaw" && regions && <path className="mark-shape" d={edgesOf(regions)} />}
      {clues.map((clue) => <ClueMark key={clue.cells.join()} clue={clue} />)}
    </svg>
  );
});

/** Every side between two cells of different shapes. */
const edgesOf = (regions: Regions) =>
  CELLS.map((cell) => {
    const [x, y, shape] = [columnOf(cell), rowOf(cell), regions[cell]];
    return (x < 8 && regions[cell + 1] !== shape ? `M${x + 1} ${y}v1` : "") +
      (y < 8 && regions[cell + 9] !== shape ? `M${x} ${y + 1}h1` : "");
  }).join("");

const centerOf = (cell: Cell) => [columnOf(cell) + 0.5, rowOf(cell) + 0.5] as const;

function ClueMark({ clue }: { clue: Clue }) {
  const { cells } = clue;
  switch (clue.kind) {
    case "even":
      return cells.map((cell) => (
        <rect key={cell} x={columnOf(cell) + 0.08} y={rowOf(cell) + 0.08} width={0.84} height={0.84} rx={0.13} />
      ));
    case "thermo": {
      const [x, y] = centerOf(cells[0]);
      return (
        <>
          <circle cx={x} cy={y} r={0.37} />
          <polyline className="mark-tube" points={cells.map(centerOf).join(" ")} />
        </>
      );
    }
    case "dot": {
      const [[ax, ay], [bx, by]] = cells.map(centerOf);
      return <circle className="mark-dot" cx={(ax + bx) / 2} cy={(ay + by) / 2} r={0.08} />;
    }
    case "cage":
      return <Cage cells={cells} sum={clue.sum} />;
  }
}
