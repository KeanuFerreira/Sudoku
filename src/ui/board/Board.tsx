import { memo } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { cellAt, cellName, digitsIn, DIGITS, has } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import type { Twist } from "../../engine/modes/rulesFor";
import { listDigits } from "../../engine/techniques/words";
import type { CellLook } from "../../game/session";
import { describeMark, holdsSum } from "../modes/describeMark";
import { Marks } from "../modes/Marks";
import "./Board.css";
import { BoxLines } from "./BoxLines";
import "./colors.css";
import { COLOR_NAMES, COLOR_WORDS } from "./colors";
import { say } from "../../language";

interface BoardProps extends ComponentProps<"div"> {
  looks: readonly CellLook[];
  /** The puzzle, for what its game mode prints on the board. The same object every time, as cells compare it by identity. */
  twist?: Twist;
  selection?: readonly Cell[];
  /** The cell that takes keyboard focus. Leave out for a board that is only a picture. */
  focusCell?: Cell;
  /** Drawings that lie on the board, under or over the ink. */
  children?: ReactNode;
}

const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** Draws a board. Knows nothing about playing: the parent decides the looks and handles input. */
export function Board({ looks, twist, selection = [], focusCell, className = "", children, ...rest }: BoardProps) {
  return (
    <div className={`board ${className}`} data-mode={twist?.mode} {...rest}>
      {twist && <Marks twist={twist} />}
      <BoxLines regions={twist?.regions} />
      <div className="board-cells" role="grid" aria-label={say("Sudoku board", "Sudoku-Brett")} aria-multiselectable={focusCell !== undefined}>
        {nine.map((row) => (
          <div key={row} className="board-row" role="row">
            {nine.map((column) => {
              const cell = cellAt(row, column);
              return (
                <CellSquare
                  key={cell}
                  cell={cell}
                  row={row}
                  column={column}
                  look={looks[cell]}
                  twist={twist}
                  isSelected={selection.includes(cell)}
                  tabIndex={focusCell === undefined ? undefined : focusCell === cell ? 0 : -1}
                />
              );
            })}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

interface CellSquareProps {
  cell: Cell;
  row: number;
  column: number;
  look: CellLook;
  twist?: Twist;
  isSelected: boolean;
  tabIndex?: number;
}

const CellSquare = memo(
  function CellSquare({ cell, row, column, look, twist, isSelected, tabIndex }: CellSquareProps) {
    const digit = look.digit || look.tipDigit;
    return (
      <div
        role="gridcell"
        className={`cell${look.isGiven ? " is-given" : ""}${look.isWrong ? " is-wrong" : ""}${twist && holdsSum(cell, twist) ? " has-sum" : ""}`}
        data-cell={cell}
        data-row={row}
        data-column={column}
        data-background={look.background}
        data-color={COLOR_NAMES[look.color] || undefined}
        aria-label={[describeCell(cell, look), COLOR_WORDS[look.color], twist && describeMark(cell, twist)].filter(Boolean).join(", ")}
        aria-selected={isSelected}
        tabIndex={tabIndex}
        style={{ "--wave": row + column } as CSSProperties}
      >
        {digit ? (
          <span className="cell-digit" aria-hidden="true">{digit}</span>
        ) : look.notes ? (
          <span className="notes" aria-hidden="true">
            {/* The space keeps 2 and 7 from being taken for 27 by software that reads the text. */}
            {DIGITS.map((d) => (
              <span key={d} className={noteClass(look, d)}>{has(look.notes, d) ? `${d} ` : ""}</span>
            ))}
          </span>
        ) : null}
      </div>
    );
  },
  (a, b) => a.isSelected === b.isSelected && a.tabIndex === b.tabIndex && a.twist === b.twist && sameLook(a.look, b.look),
);

const sameLook = (a: CellLook, b: CellLook) =>
  (Object.keys(a) as (keyof CellLook)[]).every((key) => a[key] === b[key]);

function noteClass(look: CellLook, digit: number) {
  if (!has(look.notes, digit)) return "note";
  let name = "note";
  if (has(look.focusNotes, digit)) name += " is-focus";
  if (has(look.tipKey, digit)) name += " is-key";
  if (has(look.tipOther, digit)) name += " is-other";
  if (has(look.tipRemoved, digit)) name += " is-removed";
  return name;
}

function describeCell(cell: Cell, look: CellLook) {
  const place = cellName(cell);
  if (look.digit) return `${place}: ${look.digit}${look.isGiven ? say(", given", ", vorgegeben") : ""}${look.isWrong ? say(", wrong", ", falsch") : ""}`;
  if (look.tipDigit) return say(
    `${place}: tip, ${look.tipDigit} goes here`,
    `${place}: Tipp, ${look.tipDigit} gehört hierher`,
  );
  if (look.notes) {
    const removed = listDigits(look.tipRemoved & look.notes);
    return `${place}: ${say("notes", "Notizen")} ${digitsIn(look.notes).join(" ")}${removed && `, ${removed} ${say("crossed out", "gestrichen")}`}`;
  }
  return `${place}: ${say("empty", "leer")}`;
}
