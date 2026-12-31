import type { Puzzle } from "../../engine/generate";
import { newGame } from "../../game/game";
import { DEFAULT_SETTINGS, lookOf, newSession, reduceSession } from "../../game/session";
import type { Session, SessionAction } from "../../game/session";
import { Board } from "../board/Board";
import { Chevron } from "./GuideBar";
import { say } from "../../language";

const PUZZLE: Puzzle = {
  id: "guide",
  givens: "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79",
  solution: "534678912672195348198342567859761423426853791713924856961537284287419635345286179",
  difficulty: "easy",
};

/** Plays the moves for real, so the pictures always show what the app does. */
const sessionAfter = (moves: SessionAction[]) =>
  moves.reduce((session, move) => reduceSession(session, move, DEFAULT_SETTINGS, 0), newSession(newGame(PUZZLE)));

const drag = (...cells: number[]): SessionAction[] => [
  { type: "touch-start", cell: cells[0] },
  ...cells.slice(1).map((cell): SessionAction => ({ type: "touch-move", cell })),
  { type: "touch-end" },
];
const press = (digit: number): SessionAction => ({ type: "press", digit });

const noted = sessionAfter([...drag(15, 16, 17), press(4), press(8)]);
const painted = sessionAfter([{ type: "set-notes-mode", on: true }, press(4), ...drag(6, 15, 16)]);
const beforePlacing = sessionAfter([{ type: "fill-notes" }, press(2)]);
const afterPlacing = sessionAfter([{ type: "fill-notes" }, press(2), { type: "tap", cell: 8 }]);
/** This box has only two places for a 9. */
const colored = sessionAfter([
  { type: "fill-notes" }, press(9),
  { type: "set-color-mode", on: true }, { type: "tap", cell: 6 }, { type: "press-color", color: 2 }, { type: "tap", cell: 7 },
]);

export const DragPicture = () => (
  <BoxPicture session={noted} label={say(
      "Three selected cells in a row, with the same digits noted in them",
      "Drei ausgewählte Felder nebeneinander, in denen dieselben Ziffern notiert sind",
    )} />
);
export const PaintPicture = () => (
  <BoxPicture session={painted} label={say(
      "Three cells with a note for the digit in hand, along the path of a finger",
      "Drei Felder mit einer Notiz für die gewählte Ziffer, entlang der Spur eines Fingers",
    )} />
);
export const PlacingPicture = () => (
  <div className="guide-before-after">
    <BoxPicture session={beforePlacing} label={say(
      "Before: a box where five cells have a note for 2",
      "Vorher: ein Block, in dem fünf Felder die Notiz 2 haben",
    )} />
    <Chevron direction="right" />
    <BoxPicture session={afterPlacing} label={say(
      "After: one cell holds the 2, and the other notes for 2 are gone",
      "Nachher: In einem Feld steht die 2, und die anderen Notizen für 2 sind weg",
    )} />
  </div>
);

export const ColorsPicture = () => (
  <BoxPicture session={colored} label={say(
      "The only two cells of a box with a note for 9, one orange and one teal",
      "Die einzigen zwei Felder eines Blocks mit der Notiz 9, eines orange und eines türkis",
    )} />
);

/** The top-right box of a board, where all the moves above happen. */
const BoxPicture = ({ session, label }: { session: Session; label: string }) => (
  <div className="guide-picture" role="img" aria-label={label}>
    <Board looks={lookOf(session, DEFAULT_SETTINGS)} selection={session.selection} aria-hidden="true" />
  </div>
);
