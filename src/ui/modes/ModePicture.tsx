import type { ReactNode } from "react";
import type { Mode } from "../../engine/modes/modes";
import "./ModePicture.css";

/** A small square picture of what a game mode adds to a board. It is as wide as the element around it. */
export function ModePicture({ mode }: { mode: Mode }) {
  return PICTURES[mode];
}

interface CutProps {
  /** How many cells fit in the picture. One unit is one cell. */
  size: number;
  /** Where the picture begins. A half shows half a row at the top and at the bottom. */
  top?: number;
  /** Row by row, with a space for an empty cell. */
  digits?: string[];
  /** Moves the digits down and to the right, to make room for a sum. */
  shift?: number;
  /** Printed in gray, under the lines. */
  shading?: ReactNode;
  children?: ReactNode;
}

/** A piece cut out of a printed board. A piece of nine cells is the whole board, with only the lines between boxes. */
function Cut({ size, top = 0, digits = [], shift = 0, shading, children }: CutProps) {
  const step = size === 9 ? 3 : 1;
  const lines = [];
  for (let at = step; at < size; at += step) lines.push(`M${at} ${top}v${size}`);
  for (let at = Math.floor(top) + step; at < top + size; at += step) lines.push(`M0 ${at}h${size}`);
  return (
    <svg className="mode-picture" viewBox={`0 ${top} ${size} ${size}`} aria-hidden="true">
      <g className="picture-shading">{shading}</g>
      <path className={size === 9 ? "picture-boxes" : "picture-cells"} d={lines.join("")} />
      {digits.flatMap((row, y) => [...row].map((digit, x) => digit !== " " && (
        <text key={`${x}${y}`} x={x + 0.5 + shift} y={y + 0.75 + shift}>{digit}</text>
      )))}
      {children}
    </svg>
  );
}

const PICTURES: Record<Mode, ReactNode> = {
  classic: <Cut size={3} digits={["53", "6", " 98"]} />,
  diagonal: <Cut size={9} shading={<path className="picture-diagonal" d="M0 0L9 9M9 0L0 9" />} />,
  windows: <Cut size={9} shading={<path d="M1 1h3v3h-3zM5 1h3v3h-3zM1 5h3v3h-3zM5 5h3v3h-3z" />} />,
  // A usual box that gave one cell away and got another.
  jigsaw: (
    <Cut size={5} top={-0.5} shading={<path d="M1 1h1v-1h1v1h1v1h-1v1h1v1h-3z" />}>
      <path className="picture-shape" d="M0 1h2v-1h1v1h2M1 -1v6M0 4h5M4 -1v3h-1v1h1v2" />
    </Cut>
  ),
  // The strong line puts the two digits in different boxes, so that only the move forbids the second one.
  knight: (
    <Cut size={3} top={-0.5} digits={["", "5"]}>
      <path className="picture-shape" d="M0 1h3" />
      <path className="picture-move" d="M0.95 1.5h1.55v-0.64" />
      <text className="is-wrong" x={2.5} y={0.75}>5</text>
      <path className="picture-strike" d="M2.1 0.5h0.8" />
    </Cut>
  ),
  // A white cell may hold an even digit too.
  even: (
    <Cut
      size={2}
      digits={["47", "28"]}
      shading={[0, 1].map((at) => <rect key={at} x={at + 0.08} y={at + 0.08} width={0.84} height={0.84} rx={0.13} />)}
    />
  ),
  thermo: (
    <Cut
      size={3}
      digits={[" 69", "4", "1"]}
      shading={<><path className="picture-tube" d="M0.5 2.5v-1l1 -1h1" /><circle cx={0.5} cy={2.5} r={0.47} /></>}
    />
  ),
  dots: (
    <Cut size={2} digits={["45", "96"]}>
      <circle className="picture-dot" cx={1} cy={0.5} r={0.12} />
      <circle className="picture-dot" cx={1.5} cy={1} r={0.12} />
    </Cut>
  ),
  cages: (
    <Cut size={2} digits={["12", "3"]} shift={0.06}>
      <path className="picture-cage" d="M0.533 0.083H1.917V0.917H0.917V1.917H0.083V0.533" />
      <text className="picture-sum" x={0.22} y={0.41}>6</text>
    </Cut>
  ),
};
