import { describe, expect, it } from "vitest";
import { newGame } from "../src/game/game";
import { DEFAULT_SETTINGS, newSession, reduceSession } from "../src/game/session";
import type { Session, SessionAction } from "../src/game/session";
import { newsOf, statusOf as statusWith } from "../src/ui/play/status";
import { puzzleFrom, samplePuzzle, SOLUTION } from "./helpers";

const start = newSession(newGame(samplePuzzle));
const play = (...actions: SessionAction[]) => playFrom(start, ...actions);
const playFrom = (session: Session, ...actions: SessionAction[]) =>
  actions.reduce((now, action) => reduceSession(now, action, DEFAULT_SETTINGS, 0), session);

const statusOf = (session: Session) => statusWith(session, DEFAULT_SETTINGS);

const notes: SessionAction = { type: "set-notes-mode", on: true };
const pen: SessionAction = { type: "set-color-mode", on: true };
const tap = (cell: number): SessionAction => ({ type: "tap", cell });
const press = (digit: number): SessionAction => ({ type: "press", digit });

describe("newsOf", () => {
  const right: SessionAction = { type: "move", direction: "right" };

  it("tells which color a cell has just got, or that it has lost it", () => {
    const colored = play(pen, tap(2));
    expect(newsOf(colored)).toBe("Row 1, column 3: orange.");
    for (const action of [tap(2), { type: "undo" } as const, { type: "press-color", color: 1 } as const]) {
      const session = playFrom(play(tap(2), pen, { type: "press-color", color: 1 }), action);
      expect(newsOf(session)).toBe("Row 1, column 3: no color.");
    }
    expect(newsOf(playFrom(colored, right, { type: "press-color", color: 2, typed: true }))).toBe("Row 1, column 4: teal.");
    expect(newsOf(playFrom(colored, right, right, { type: "press-color", color: 1, typed: true }, { type: "erase" })))
      .toBe("Row 1, column 5: no color.");
  });

  it("counts the cells when there are several, and leaves out a printed one at the end of the selection", () => {
    const further: SessionAction = { ...right, extend: true };
    const teal = play(tap(2), further, further, pen, { type: "press-color", color: 2, typed: true });
    expect(newsOf(teal)).toBe("2 cells including row 1, column 3: teal.");
    const cleared = playFrom(teal, tap(3), { type: "press-color", color: 3 }, tap(3), { type: "clear-colors" });
    expect(newsOf(cleared)).toBe("2 cells including row 1, column 3: no color.");
    expect(newsOf(playFrom(cleared, { type: "undo" }))).toBe("2 cells including row 1, column 3: teal, pink.");
  });

  it("says nothing new when only the selection moves, and nothing about digits", () => {
    expect(newsOf(play(pen, tap(2), right))).toBe("Row 1, column 3: orange.");
    expect(newsOf(play(tap(2), press(4)))).toBeNull();
    expect(newsOf(start)).toBeNull();
  });
});

describe("statusOf", () => {
  it("gives a different hint after each move while nothing is going on", () => {
    const later = play(tap(2), press(4), { type: "deselect" });
    expect(statusOf(start)).toBe("Tap a cell, or pick a digit first.");
    expect(statusOf(later)).toBe("Drag across cells to note them together.");
  });

  it("says what the digit in hand will do", () => {
    expect(statusOf(play(press(5)))).toBe("5 in hand. Tap cells to place it.");
    expect(statusOf(play(notes, press(5)))).toBe("Tap or drag over cells to note 5.");
  });

  it("says when every copy of the digit in hand is placed", () => {
    const [row, rest] = [SOLUTION.slice(0, 9), SOLUTION.slice(9)];
    const almostSolved = newSession(newGame(puzzleFrom(row.replace("4", ".") + rest)));
    expect(statusOf(playFrom(almostSolved, press(5)))).toBe("Every 5 is on the board.");
    expect(statusOf(playFrom(almostSolved, press(4)))).toBe("4 in hand. Tap cells to place it.");
    expect(statusOf(playFrom(almostSolved, tap(2), press(4)))).toBe("Solved.");
  });

  it("does not count a digit that is marked wrong as placed", () => {
    const missingTwo = newSession(newGame(puzzleFrom(SOLUTION.replace("53467", "5.467").replace("672195", "672.95"))));
    const wrong = playFrom(missingTwo, tap(12), press(3), { type: "deselect" }, press(3));
    expect(statusOf(wrong)).toBe("3 in hand. Tap cells to place it.");
    expect(statusWith(wrong, { ...DEFAULT_SETTINGS, mistakes: "never" })).toBe("Every 3 is on the board.");
  });

  it("says how digits go into the selected cell", () => {
    expect(statusOf(play(tap(2)))).toBe("Press a digit to place it. Hold to see all.");
    expect(statusOf(play(notes, tap(2)))).toBe("Press digits to note them. Hold to see all.");
    expect(statusOf(play(tap(0)))).toBe("This 5 is printed, so it stays.");
  });

  it("says what holding a digit shows, or that there is none", () => {
    const show = (digit: number): SessionAction => ({ type: "show", digit });
    expect(statusOf(play(tap(2), show(5)))).toBe("Showing every 5 and every note of 5.");
    const noFives = newSession({ ...start.game, values: start.game.values.map((value) => (value === 5 ? 0 : value)) });
    expect(statusOf(playFrom(noFives, show(5)))).toBe("No 5 on the board or in the notes yet.");
    expect(statusOf(playFrom(noFives, { type: "fill-notes" }, show(5)))).toBe("Showing every 5 and every note of 5.");
    expect(statusOf(play(tap(2), show(5), tap(3)))).toBe("Press a digit to place it. Hold to see all.");
  });

  it("says how to change a digit the player wrote", () => {
    expect(statusOf(play(tap(2), press(4)))).toBe("Press 4 again to take it off.");
    expect(statusOf(play(tap(2), press(4), notes))).toBe("Erase this digit to write notes here.");
  });

  it("says when that digit is marked, for those who can't see the red", () => {
    const wrong = play(tap(2), press(8));
    expect(statusOf(wrong)).toBe("This 8 is wrong. Press it again to take it off.");
    expect(statusOf(playFrom(wrong, notes))).toBe("This 8 is wrong. Erase it to write notes here.");
    expect(statusWith(wrong, { ...DEFAULT_SETTINGS, mistakes: "conflicts" })).toBe("This 8 repeats. Press it again to take it off.");
    expect(statusWith(wrong, { ...DEFAULT_SETTINGS, mistakes: "never" })).toBe("Press 8 again to take it off.");
  });

  it("says that several cells take notes in either mode", () => {
    const drag: SessionAction[] = [{ type: "touch-start", cell: 2 }, { type: "touch-move", cell: 3 }, { type: "touch-end" }];
    expect(statusOf(play(...drag))).toBe("2 cells selected. Digits go in as notes.");
    expect(statusOf(play(notes, ...drag))).toBe("2 cells selected. Digits go in as notes.");
  });

  it("says what the color pen does, and how its color comes off", () => {
    expect(statusOf(play(pen))).toBe("Tap or drag over cells to color them.");
    expect(statusOf(play(press(5), pen))).toBe("Tap or drag over cells to color them.");
    expect(statusOf(play(pen, tap(2)))).toBe("Tap to color a cell, again to clear it.");
    expect(statusOf(play(tap(2), pen))).toBe("Pick a color for this cell, or tap others.");
    expect(statusOf(play(tap(0), pen))).toBe("Tap or drag over cells to color them.");
    const drag: SessionAction[] = [{ type: "touch-start", cell: 2 }, { type: "touch-move", cell: 3 }, { type: "touch-end" }];
    expect(statusOf(play(...drag, pen))).toBe("2 cells selected. Pick a color for them.");
    expect(statusOf(play(pen, { type: "show", digit: 5 }))).toBe("Showing every 5 and every note of 5.");
  });

  it("names the digit that is in the way of a note until the next move", () => {
    const blocked = play(notes, tap(2), press(5));
    expect(statusOf(blocked)).toBe("A 5 is already in its row, column or box.");
    expect(statusOf(playFrom(blocked, tap(3)))).toBe("Press digits to note them. Hold to see all.");
    expect(statusOf(playFrom(blocked, pen))).toBe("Pick a color for this cell, or tap others.");
    expect(statusOf(playFrom(blocked, { type: "set-notes-mode", on: false }))).toBe("Press a digit to place it. Hold to see all.");
    expect(statusOf(play(notes, press(5), tap(2)))).toBe("A 5 is already in its row, column or box.");
    expect(statusOf(play(notes, press(8), tap(2)))).toBe("An 8 is already in its row, column or box.");
  });

  it("speaks of several cells when the note fits none of them", () => {
    const blocked = play({ type: "touch-start", cell: 2 }, { type: "touch-move", cell: 3 }, { type: "touch-end" }, press(5));
    expect(statusOf(blocked)).toBe("A 5 is already in their row, column or box.");
  });
});
