import type { TwistMode } from "../../engine/modes/modes";
import { say } from "../../language";

/** What to know beyond the rule itself. */
export const MODE_ADVICE: Record<TwistMode, string> = {
  diagonal: say(
    "The middle cell is on both diagonals, so a digit there rules itself out in all four directions.",
    "Das mittlere Feld liegt auf beiden Diagonalen, also sperrt eine Ziffer dort alle vier Richtungen.",
  ),
  windows: say(
    "Each window covers a part of four boxes, so a digit in any of them helps to find its place in the window.",
    "Jedes Fenster deckt einen Teil von vier Blöcken ab, also hilft eine Ziffer in jedem davon, ihren Platz im Fenster zu finden.",
  ),
  jigsaw: say(
    "Rows and columns are as straight as ever. Follow the thick lines to see which nine cells belong together.",
    "Zeilen und Spalten sind so gerade wie immer. Die dicken Linien zeigen, welche neun Felder zusammengehören.",
  ),
  knight: say(
    "The move is the one from chess: two cells along and one to the side. Select a cell to see all of its moves shaded, together with its row, column and box.",
    "Der Zug ist der aus dem Schach: zwei Felder geradeaus und eines zur Seite. Wähle ein Feld aus, und alle seine Springerzüge werden schattiert, zusammen mit seiner Zeile, seiner Spalte und seinem Block.",
  ),
  even: say(
    "Other cells can be even too. Each row, column and box has only four even digits, though. Once four of its cells are shaded, the rest are odd.",
    "Auch andere Felder können gerade sein. Jede Zeile, jede Spalte und jeder Block hat aber nur vier gerade Ziffern. Sind vier Felder davon schattiert, ist der Rest ungerade.",
  ),
  thermo: say(
    "Digits can skip, as in 2, 5, 6. The longer a thermometer is, the less fits: with six cells, the bulb is at most 4 and the other end at least 6.",
    "Ziffern dürfen Lücken lassen, wie bei 2, 5, 6. Je länger ein Thermometer ist, desto weniger passt: Bei sechs Feldern ist die Kugel höchstens 4 und das andere Ende mindestens 6.",
  ),
  dots: say(
    "Not every such pair gets a dot, so neighbors without one can still be one apart. Beside a dot, the only partner for 1 is 2, and for 9 it is 8.",
    "Nicht jedes solche Paar bekommt einen Punkt, also können auch Nachbarn ohne Punkt um eins verschieden sein. An einem Punkt ist der einzige Partner der 1 die 2 und der der 9 die 8.",
  ),
  cages: say(
    "No digit repeats in a cage, even where it crosses into another box. Start with small cages: two cells that add up to 3 are 1 and 2.",
    "Keine Ziffer wiederholt sich in einem Käfig, auch nicht, wenn er in einen anderen Block reicht. Beginne mit kleinen Käfigen: Zwei Felder mit der Summe 3 sind 1 und 2.",
  ),
};
