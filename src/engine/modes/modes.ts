import { say } from "../../language";

/** Classic sudoku first, then the same game with one rule added or bent. */
export const MODES = ["classic", "diagonal", "windows", "jigsaw", "knight", "even", "thermo", "dots", "cages"] as const;
export type Mode = (typeof MODES)[number];
/** The modes that change the rules. */
export type TwistMode = Exclude<Mode, "classic">;
export const TWIST_MODES = MODES.filter((mode) => mode !== "classic");

/** The rule has to fit on one line of a phone. The guide says more. */
export const MODE_INFO: Record<Mode, { name: string; rule: string }> = {
  classic: { name: say("Classic", "Klassisch"), rule: say("Every row, column and box holds 1 to 9.", "Zeilen, Spalten und Blöcke haben 1 bis 9.") },
  diagonal: { name: "Diagonal", rule: say("Both long diagonals hold 1 to 9 too.", "Auch beide Diagonalen haben 1 bis 9.") },
  windows: { name: say("Windows", "Fenster"), rule: say("The four shaded windows hold 1 to 9 too.", "Auch die vier Fenster haben 1 bis 9.") },
  jigsaw: { name: say("Jigsaw", "Puzzle"), rule: say("Boxes have odd shapes, each with 1 to 9.", "Blöcke sind verformt, jeder hat 1 bis 9.") },
  knight: { name: say("Knight", "Springer"), rule: say("Equal digits are never a knight's move apart.", "Kein Springerzug zwischen gleichen Ziffern.") },
  even: { name: say("Even", "Gerade"), rule: say("Shaded cells hold even digits only.", "In schattierten Feldern steht nur Gerades.") },
  thermo: { name: "Thermo", rule: say("Digits rise from the bulb of a thermometer.", "Ziffern steigen ab der Thermometerkugel.") },
  dots: { name: say("Dots", "Punkte"), rule: say("Digits joined by a dot are one apart.", "Ein Punkt heißt: um eins verschieden.") },
  cages: { name: say("Cages", "Käfige"), rule: say("A cage adds up to its number, no repeats.", "Käfige ergeben ihre Zahl, nichts doppelt.") },
};

export const isMode = (value: unknown): value is Mode => (MODES as readonly unknown[]).includes(value);
