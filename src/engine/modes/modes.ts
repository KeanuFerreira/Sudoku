/** Classic sudoku first, then the same game with one rule added or bent. */
export const MODES = ["classic", "diagonal", "windows", "jigsaw", "knight", "even", "thermo", "dots", "cages"] as const;
export type Mode = (typeof MODES)[number];

export const MODE_INFO: Record<Mode, { name: string; rule: string }> = {
  classic: { name: "Classic", rule: "Every row, column and box holds 1 to 9." },
  diagonal: { name: "Diagonal", rule: "Both long diagonals hold 1 to 9 too." },
  windows: { name: "Windows", rule: "The four shaded windows hold 1 to 9 too." },
  jigsaw: { name: "Jigsaw", rule: "The boxes come in odd shapes. Each still holds 1 to 9." },
  knight: { name: "Knight", rule: "The same digit is never a knight's move away: two cells along, one to the side." },
  even: { name: "Even", rule: "Shaded cells hold even digits only." },
  thermo: { name: "Thermo", rule: "Digits rise along each thermometer, starting at the bulb." },
  dots: { name: "Dots", rule: "A dot joins digits that are one apart, like 4 and 5." },
  cages: { name: "Cages", rule: "The digits in a cage add up to its number, and none repeats." },
};

export const isMode = (value: unknown): value is Mode => (MODES as readonly unknown[]).includes(value);
