import type { Technique } from "./difficulty";
import { ALL_DIGITS, bit, CELLS, has } from "./grid";
import type { Cell, Digit, House, Mask, Values } from "./grid";
import { ruledOutByClue } from "./modes/clues";
import type { TwistTechnique } from "./modes/twists";
import { CLASSIC, digitsSeenBy } from "./rules";
import type { Rules } from "./rules";

/** A digit in a particular cell: a placement, a note or a candidate. */
export interface CellDigit {
  cell: Cell;
  digit: Digit;
}

/** One logical move, with everything needed to show and explain it. */
export interface Step {
  technique: Technique | TwistTechnique;
  /** Digits this step proves. Empty for steps that only rule candidates out. */
  placements: CellDigit[];
  /** Candidates this step rules out. Lists only candidates that are actually on the board. */
  eliminations: CellDigit[];
  /** Candidates that make up the pattern, shown in the main tip color. */
  key: CellDigit[];
  /** A second group to tell apart from the first: the other color, the wings, the links. */
  other: CellDigit[];
  /** Rows, columns and boxes to shade. */
  houses: House[];
  /** Other cells to shade, such as a thermometer or the digit that rules a cell out. */
  area?: readonly Cell[];
  /** Points at the area without giving the move away. */
  nudge: string;
  /** Why the step works, in plain words. */
  explanation: string;
}

/** Digits on the board plus the digits still possible in each empty cell. Techniques read this and return a `Step`. */
export class Board {
  private constructor(
    readonly values: number[],
    /** 81 digit sets; 0 for cells that hold a digit. */
    readonly candidates: Mask[],
    readonly rules: Rules,
  ) {}

  /**
   * Starts with every digit the rules allow in each empty cell.
   * `limits` can narrow the cells further; digits the rules forbid are dropped either way.
   */
  static from(values: Values, limits?: readonly Mask[], rules: Rules = CLASSIC): Board {
    return new Board(
      [...values],
      CELLS.map((cell) =>
        values[cell] ? 0 : ALL_DIGITS & ~digitsSeenBy(cell, values, rules) & (limits ? limits[cell] : ALL_DIGITS),
      ),
      rules,
    );
  }

  get houses() {
    return this.rules.houses;
  }
  get peers() {
    return this.rules.peers;
  }
  sees(a: Cell, b: Cell) {
    return this.rules.sees(a, b);
  }
  houseName(house: House) {
    return this.rules.houseName(house);
  }

  clone(): Board {
    return new Board([...this.values], [...this.candidates], this.rules);
  }

  get isFull() {
    return !this.values.includes(0);
  }

  allows(cell: Cell, digit: Digit) {
    return has(this.candidates[cell], digit);
  }

  /** Empty cells of a house that could hold the digit, in house order. */
  cellsFor(digit: Digit, house: House): Cell[] {
    const mask = bit(digit);
    return this.houses[house].filter((cell) => this.candidates[cell] & mask);
  }

  place(cell: Cell, digit: Digit) {
    this.values[cell] = digit;
    this.candidates[cell] = 0;
    const keep = ~bit(digit);
    for (const peer of this.peers[cell]) this.candidates[peer] &= keep;
    for (const clue of this.rules.cluesAt[cell]) {
      for (const other of clue.cells) this.candidates[other] &= ~ruledOutByClue(clue, other, this.values);
    }
  }

  eliminate(cell: Cell, digit: Digit) {
    this.candidates[cell] &= ~bit(digit);
  }

  apply(step: Step) {
    for (const { cell, digit } of step.eliminations) this.eliminate(cell, digit);
    for (const { cell, digit } of step.placements) this.place(cell, digit);
  }
}

/** Finds the first place a technique applies and achieves something. */
export type Finder = (board: Board) => Step | null;

/** Fills in the parts of a step that a finder has no use for. */
export const makeStep = (step: Pick<Step, "technique" | "nudge" | "explanation"> & Partial<Step>): Step => ({
  placements: [],
  eliminations: [],
  key: [],
  other: [],
  houses: [],
  ...step,
});
