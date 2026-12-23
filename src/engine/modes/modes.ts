/** Classic sudoku first, then the same game with one rule added or bent. */
export const MODES = ["classic", "diagonal", "windows", "jigsaw", "knight", "even", "thermo", "dots", "cages"] as const;
export type Mode = (typeof MODES)[number];
/** The modes that change the rules. */
export type TwistMode = Exclude<Mode, "classic">;
export const TWIST_MODES = MODES.filter((mode) => mode !== "classic");

/** The rule has to fit on one line of a phone. The guide says more. */
export const MODE_INFO: Record<Mode, { name: string; rule: string }> = {
  classic: { name: "Classic", rule: "Every row, column and box holds 1 to 9." },
  diagonal: { name: "Diagonal", rule: "Both long diagonals hold 1 to 9 too." },
  windows: { name: "Windows", rule: "The four shaded windows hold 1 to 9 too." },
  jigsaw: { name: "Jigsaw", rule: "The boxes have odd shapes, each with 1 to 9." },
  knight: { name: "Knight", rule: "Equal digits are never a knight's move apart." },
  even: { name: "Even", rule: "Shaded cells hold even digits only." },
  thermo: { name: "Thermo", rule: "Digits rise from the bulb of a thermometer." },
  dots: { name: "Dots", rule: "Digits joined by a dot are one apart." },
  cages: { name: "Cages", rule: "A cage adds up to its number with no repeats." },
};

export const isMode = (value: unknown): value is Mode => (MODES as readonly unknown[]).includes(value);
