import { memo, useSyncExternalStore } from "react";
import { boxOf, CELLS, columnOf, rowOf } from "../../engine/grid";
import type { Regions } from "../../engine/modes/layouts";

/** The usual boxes, written down like the shapes of a jigsaw. */
const BOXES: Regions = CELLS.map(boxOf).join("");

/** Zooming the page also resizes it. */
const onZoom = (listener: () => void) => {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
};

/**
 * The thick lines between boxes of any shape. They lie over the cells: as borders of cells, they would have a notch
 * wherever a thin line meets them.
 */
export const BoxLines = memo(function BoxLines({ regions = BOXES }: { regions?: Regions }) {
  const dots = useSyncExternalStore(onZoom, () => window.devicePixelRatio, () => 1);
  // Two pixels, rounded down to whole dots of the screen like the frame of the board. At 125%, one line would
  // otherwise come out thicker than the next.
  const width = Math.max(1, Math.floor(2 * dots)) / dots;
  return (
    <svg className="box-lines" viewBox="0 0 9 9" strokeWidth={width} aria-hidden="true">
      <path d={edgesOf(regions)} />
    </svg>
  );
});

/** Every side between two cells of different boxes. */
const edgesOf = (regions: Regions) =>
  CELLS.map((cell) => {
    const [x, y, box] = [columnOf(cell), rowOf(cell), regions[cell]];
    return (x < 8 && regions[cell + 1] !== box ? `M${x + 1} ${y}v1` : "") +
      (y < 8 && regions[cell + 9] !== box ? `M${x} ${y + 1}h1` : "");
  }).join("");
