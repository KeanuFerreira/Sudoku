import type { CellDigit } from "../../board";
import { ALL_DIGITS, bit, digitsIn, sizeOf } from "../../grid";
import type { Cell } from "../../grid";
import { twoSpots } from "../../techniques/patterns";
import { candidatesIn } from "../../techniques/subsets";
import { aDigit, capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import { cellsIn, cellsWithNotes, digitsOf, line, oneGreenIsRight, searchCells, sightLines, stage, TWO_WAYS, why, word } from "./stage";
import type { Case, Explainer, Objection } from "./stage";
import { say } from "../../../language";

/** XY-Wing and XYZ-Wing. */
export const wing: Explainer = (step, board) => {
  const { key, other } = step;
  const { digit } = other[0];
  const isThree = key.length === 3;
  const ways = waysOf(step, board);
  const pushed = ways.filter((way) => way.length === 2);
  const [x, y] = pushed.map(([from]) => from.digit);
  // Each digit of the yellow cell that would push a wing to the shared digit, and the note it takes there.
  const lines = pushed.map(([from, to]) => line("not-both", from, { cell: to.cell, digit: from.digit }));
  const cases = ways.map((right, i): Case => {
    const [{ digit: first }] = right;
    const start = say(
      i ? `Say it is ${first}.` : `Say the yellow cell is ${first}.`,
      i ? `Angenommen, es ist ${first}.` : `Angenommen, das gelbe Feld ist ${first}.`,
    );
    const isItself = right.length === 1;
    return {
      name: say(`It is ${first}`, `Es ist ${first}`),
      text: `${start} ${say(
        isItself ? `Then the ${first} is in the yellow cell itself.` : `Then the green cell with the ${first} has to be ${digit}.`,
        isItself ? `Dann steht die ${first} im gelben Feld selbst.` : `Dann muss das grüne Feld mit der ${first} ${digit} sein.`,
      )}`,
      right,
      isChain: true,
    };
  });
  const digits = digitsOf([...key, ...other]);
  const clue = say(
    isThree
    ? `One cell has ${listDigits(digits)}. It sees two cells with two of these each, but not the same two.`
    : `The colored cells have only ${listDigits(digits)}. Three of them are all different, and one sees both others.`,
    isThree
    ? `Ein Feld hat ${listDigits(digits)}. Es sieht zwei Felder mit je zwei davon, aber nicht denselben.`
    : `Die gefärbten Felder haben nur ${listDigits(digits)}. Drei davon sind alle verschieden, und eines sieht die beiden anderen.`,
  );
  const objection = (cell: Cell) => {
    const notes = board.candidates[cell];
    const [stranger] = digitsIn(notes & ~digits);
    if (stranger) return say(
      `This cell has ${aDigit(stranger)}, which isn't one of the three digits.`,
      `Dieses Feld hat eine ${stranger}, und die gehört nicht zu den drei Ziffern.`,
    );
    if (!isThree && sizeOf(notes) === 3) return say("This cell has three notes.", "Dieses Feld hat drei Notizen.");
    return say("No two others go together with this cell.", "Zu diesem Feld passen keine zwei anderen.");
  };
  const shown = { key, other };
  const result = oneGreenIsRight(step, shown);
  return {
    stages: [
      isThree
        ? stage("look", say(
          "Look for a cell with three notes that sees cells with two of them.",
          "Suche ein Feld mit drei Notizen, das Felder mit zwei davon sieht.",
        ), { area: cellsWithNotes(board, 2, 3) })
        : stage("look", say(
          "Look only at the cells with two notes. Start with one that sees many of the others.",
          "Achte nur auf Felder mit zwei Notizen. Beginne mit einem, das viele der anderen sieht.",
        ), { area: cellsWithNotes(board, 2) }),
      stage("look", clue, {
        area: cellsWithNotes(board, 2, isThree ? 3 : 2).filter((cell) => !(board.candidates[cell] & ~digits)),
        search: searchCells(`${clue} ${say("Which three? Tap them.", "Welche drei? Tippe sie an.")}`, cellsIn([...key, ...other]), objection),
      }),
      stage(
        "pattern",
        say(
          `The yellow cell is ${listDigits(digitsOf(key), "or")}. It sees both green cells: one is ${x} or ${digit}, the other is ${y} or ${digit}.`,
          `Das gelbe Feld ist ${listDigits(digitsOf(key), "or")}. Es sieht beide grünen Felder: Eines ist ${x} oder ${digit}, das andere ${y} oder ${digit}.`,
        ),
        { ...shown, lines },
      ),
      why(cases, shown),
    ],
    result: isThree
      ? {
        ...result,
        text: say(
          `At least one of the three cells is ${digit}, so a cell that sees all three can't be ${digit}.`,
          `Mindestens eines der drei Felder ist ${digit}, also kann ein Feld, das alle drei sieht, nicht ${digit} sein.`,
        ),
        lines: sightLines(step, [{ cell: key[0].cell, digit }, ...other]),
      }
      : result,
  };
};

export const wWing: Explainer = (step, board) => {
  const { key, other, houses } = step;
  const { digit } = other[0];
  const linked = key[0].digit;
  const ways = waysOf(step, board);
  const lines = [
    line("one", key[0], key[1]),
    ...ways.map(([link, end]) => line("not-both", link, { cell: end.cell, digit: linked })),
  ];
  const pair = bit(linked) | bit(digit);
  const twins = cellsIn(other);
  const shown = { key, other };
  const start = say(
    `Look for two cells with only ${listDigits(pair)} that don't see each other.`,
    `Suche zwei Felder mit nur ${listDigits(pair)}, die sich nicht sehen.`,
  );
  const between = say(
    `Look for a row, column or box where the ${linked} has only two places, one in sight of each green cell.`,
    `Suche eine Zeile, eine Spalte oder einen Block, wo die ${linked} nur zwei Plätze hat, einen in Sicht jedes grünen Felds.`,
  );
  const objection = (cell: Cell) => {
    if (twins.includes(cell)) return say("This is one of the green cells.", "Das ist eines der grünen Felder.");
    if (!board.allows(cell, linked)) return say(
      `There is no ${linked} in this cell.`,
      `In diesem Feld gibt es keine ${linked}.`,
    );
    const seen = twins.filter((twin) => board.sees(cell, twin)).length;
    if (!seen) return say(
      `This ${linked} sees neither of the green cells.`,
      `Diese ${linked} sieht keines der grünen Felder.`,
    );
    const home = [...board.houses.keys()].find((house) => twoSpots(board, linked, house)?.includes(cell));
    return home === undefined
      ? say(
        `Its row, column and box all have more than two places for the ${linked}.`,
        `Zeile, Spalte und Block haben hier alle mehr als zwei Plätze für die ${linked}.`,
      )
      : say(
        `The other ${linked} in ${board.houseName(home)} ${seen === 2 ? "sees neither green cell" : "doesn't see the other green cell"}.`,
        `Die andere ${linked} ${board.inHouse(home)} sieht ${seen === 2 ? "keines der grünen Felder" : "das andere grüne Feld nicht"}.`,
      );
  };
  return {
    stages: [
      stage("look", say(
        "Look for two cells with the same two notes that don't see each other.",
        "Suche zwei Felder mit denselben zwei Notizen, die sich nicht sehen.",
      ), { area: cellsWithNotes(board, 2) }),
      stage("look", start, {
        search: searchCells(`${start} ${say("Tap them.", "Tippe sie an.")}`, twins, () => say(
          "This cell has other notes.",
          "Dieses Feld hat andere Notizen.",
        )),
      }),
      stage("look", between, {
        focus: linked,
        other: candidatesIn(board, twins, pair),
        search: searchCells(`${between} ${say("Tap the two.", "Tippe die zwei an.")}`, cellsIn(key), objection),
      }),
      stage(
        "pattern",
        say(
          `${capitalize(board.inHouse(houses[0]))}, the ${linked} has only two places, the yellow ones. Each of them sees one of the green cells.`,
          `${capitalize(board.inHouse(houses[0]))} hat die ${linked} nur zwei Plätze, die gelben. Jeder davon sieht eines der grünen Felder.`,
        ),
        { focus: linked, houses, ...shown, lines },
      ),
      why(ways.map((right, i) => ({
        name: TWO_WAYS[i],
        text: say(
          `Say this yellow ${linked} is right. Then the green cell that it sees can't be ${linked}, so it is ${digit}.`,
          `Angenommen, diese gelbe ${linked} stimmt. Dann kann das grüne Feld, das sie sieht, nicht ${linked} sein, also ist es ${digit}.`,
        ),
        right,
        isChain: true,
      })), { houses, ...shown }),
    ],
    result: oneGreenIsRight(step, shown),
  };
};

export const xyChain: Explainer = (step, board) => {
  const { key, other } = step;
  const [start, end] = other;
  const { digit } = start;
  const chain = [...key.map(({ cell }) => cell), end.cell];
  // Each forced digit pushes the same digit out of the next cell.
  const lines = key.map((note, i) => line("not-both", note, { cell: chain[i + 1], digit: note.digit }));
  const isEnd = (note: CellDigit) => other.some(({ cell }) => cell === note.cell) && note.digit === digit;
  const inner = candidatesIn(board, chain, ALL_DIGITS).filter((note) => !isEnd(note));
  const [stays, moves] = waysOf(step, board);
  const [{ digit: first }] = key;
  const beginning = say(
    `The chain starts in the framed cell. Say it isn't ${digit}. Then it is ${first}.`,
    `Die Kette beginnt im umrandeten Feld. Angenommen, es ist nicht ${digit}. Dann ist es ${first}.`,
  );
  /** The row, column or box in which each cell sees the next. Without its name, a question could have two answers. */
  const homes = key.map(({ cell }, i) => board.houses.findIndex((cells) => cells.includes(cell) && cells.includes(chain[i + 1])));
  const question = (found: number) =>
    say(
      `Which cell with two notes ${board.inHouse(homes[found])} can't be ${key[found].digit} then? Tap it.`,
      `Welches Feld mit zwei Notizen ${board.inHouse(homes[found])} kann dann nicht ${key[found].digit} sein? Tippe es an.`,
    );
  const objection = (cell: Cell, found: number): Objection | null => {
    if (chain.slice(1, found + 2).includes(cell)) return null;
    const count = sizeOf(board.candidates[cell]);
    const text = cell === chain[0]
      ? say("This is where the chain starts.", "Hier beginnt die Kette.")
      : !board.houses[homes[found]].includes(cell)
        ? say(`This cell isn't ${board.inHouse(homes[found])}.`, `Dieses Feld liegt nicht ${board.inHouse(homes[found])}.`)
        : count !== 2
          ? say(
            `This cell has ${word(count)} notes. The chain only uses cells with two.`,
            `Dieses Feld hat ${word(count)} Notizen. Die Kette nutzt nur Felder mit zwei.`,
          )
          : say(`There is no ${key[found].digit} in this cell.`, `In diesem Feld gibt es keine ${key[found].digit}.`);
    return { text, cells: [cell] };
  };
  return {
    stages: [
      stage(
        "look",
        say(
          "Look only at the cells with two notes. Walk from one to the next in sight by a digit they share, then go on by its other digit.",
          "Achte nur auf Felder mit zwei Notizen. Geh über eine gemeinsame Ziffer zum nächsten in Sicht, dann über dessen andere Ziffer weiter.",
        ),
        { area: cellsWithNotes(board, 2) },
      ),
      stage("look", beginning, {
        area: cellsWithNotes(board, 2),
        key: [key[0]],
        other: [start],
        search: {
          ask: (found) => `${found ? say(`So this one is ${key[found].digit}.`, `Also ist dieses ${key[found].digit}.`) : beginning} ${question(found)}`,
          targets: chain.slice(1).map((cell) => [cell]),
          objection: (cell, found) => objection(cell, found.length),
        },
      }),
      stage(
        "pattern",
        say(
          `A chain of ${word(chain.length)} cells: each shares one digit with the cell before and the other with the next. Both ends have ${aDigit(digit)} left.`,
          `Eine Kette aus ${word(chain.length)} Feldern: Jedes teilt eine Ziffer mit dem davor und die andere mit dem danach. An beiden Enden bleibt eine ${digit} übrig.`,
        ),
        { key: inner, other, lines },
      ),
      why([
        {
          name: say(`It is ${digit}`, `Es ist ${digit}`),
          text: say(`Take the cell at one end. Say it is ${digit}.`, `Nimm das Feld an einem Ende. Angenommen, es ist ${digit}.`),
          right: stays,
          isChain: false,
        },
        {
          name: say(`It is ${first}`, `Es ist ${first}`),
          text: say(
            `Say it is ${first}. Then the next cell can't be, and so on down the chain: ${moves.map((note) => note.digit).join(", ")}.`,
            `Angenommen, es ist ${first}. Dann kann es das nächste nicht sein, und so weiter die Kette entlang: ${moves.map((note) => note.digit).join(", ")}.`,
          ),
          right: moves,
          isChain: true,
        },
      ], { key: inner, other }),
    ],
    result: oneGreenIsRight(step, { area: chain }),
  };
};
