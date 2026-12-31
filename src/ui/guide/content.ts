import type { Technique } from "../../engine/difficulty";
import { GERMAN_TEXTS } from "./content.de";
import { say } from "../../language";

export interface TechniqueText {
  /** One line for the list. */
  summary: string;
  /** Why it works. */
  idea: string;
  /** When it doesn't. */
  limit?: string;
  /** Where to look for it. */
  spot: string;
  /** What the colors in the example stand for, when it is more than just "the pattern". */
  yellow?: string;
  green?: string;
}

const ENGLISH_TEXTS: Record<Technique, TechniqueText> = {
  "full-house": {
    summary: "One empty cell left in a row, column or box",
    idea: "Every row, column and box holds the digits 1 to 9 once each. When eight of the nine are in place, the last cell can only take the digit that is missing.",
    spot: "Look for rows, columns and boxes that are nearly full, then count from 1 to 9 until you miss a digit. Each digit you place can leave another row, column or box with a single gap, so look again straight away.",
  },
  "hidden-single": {
    summary: "A digit with only one place left to go",
    idea: "Every row, column and box needs each digit somewhere. When copies of a digit rule out every empty cell but one, it has to go in that one. It is called hidden because the cell may still look open to other digits.",
    spot: "Pick a digit and a box that doesn't have it yet. Each copy of that digit elsewhere rules out its whole row and column, so run those lines through the box in your mind. If one empty cell is left over, you have found it. The same works for rows and columns.",
  },
  "naked-single": {
    summary: "A cell with only one digit that fits",
    idea: "A cell can't repeat a digit from its row, column or box. When those three together already use eight different digits, only the ninth can go in the cell. Here you ask what fits in one cell, instead of where one digit can go.",
    spot: "Look where a busy row, column and box cross. Go through 1 to 9 and cross off every digit already in one of the three. With complete notes it is simply a cell with one note.",
  },
  pointing: {
    summary: "A digit lines up in a box and clears the rest of the line",
    idea: "A box needs every digit somewhere. When all the places left for a digit in a box are in the same row or column, the digit ends up on that line whichever cell it takes. So it can't be anywhere else on the line.",
    spot: "Look for a digit with only two or three places left in a box, and see if they line up. Then follow the line out of the box: the digit can go from the notes of every other cell on it.",
  },
  claiming: {
    summary: "A line keeps a digit inside one box and clears the rest of the box",
    idea: "This is Pointing Digits the other way around. When all the places left for a digit in a row or column are inside one box, the line claims the digit for those cells. So it can't be anywhere else in the box.",
    spot: "Look for a digit with only two or three places left in a row or column, and see if they fall in the same box. If they do, the digit can go from the notes in the other cells of that box.",
  },
  "shared-view": {
    summary: "A cell that sees every place left for a digit",
    idea: "In a row, column or box, a digit has only a few places left, and one of them has to be right. A cell that sees all of those places can't have the digit, whichever it turns out to be. In classic sudoku that is what Pointing and Claiming Digits do. A game mode can let cells see each other in more ways, and then it works in more places.",
    spot: "Find a digit with only two or three places left in a row, column or box. Then look for a cell that sees all of them, perhaps one along a row and the other by a knight's move, a diagonal, a window or a cage. The digit can go from the notes of that cell.",
  },
  thermometer: {
    summary: "Digits that leave no room for the rest of a thermometer",
    idea: "Digits rise from the bulb to the other end. So a cell has to be higher than the lowest digit that fits before it, and lower than the highest digit that fits after it. Every other note in it can go.",
    spot: "Start with the long ones: in a thermometer with six cells, the bulb is at most 4 and the other end at least 6. Each digit you place and each note you remove can move the limits for the whole thermometer, so follow it in both directions again.",
  },
  dot: {
    summary: "A digit with no partner across a dot",
    idea: "The digits beside a dot are one apart. So a digit only fits if the cell across the dot could be one higher or one lower. If it can't be either, the digit can go from the notes.",
    spot: "Look for a dot with few notes on one side, then go through the notes on the other side one by one. Two neighbors without a dot tell you nothing: not every pair that is one apart gets a dot.",
  },
  cage: {
    summary: "Digits that can't be part of a cage's sum",
    idea: "The digits in a cage add up to its number, and none repeats. Go through the ways to reach that number with the notes that are left. A digit that is in none of them can go.",
    spot: "Start with small cages and with very low or very high numbers, because few digits fit. Two cells that add up to 3 are 1 and 2, two that add up to 17 are 8 and 9, and three that add up to 6 are 1, 2 and 3.",
  },
  "naked-pair": {
    summary: "Two cells that share the same two notes",
    idea: "Two cells in the same row, column or box have the same two notes and nothing else, say 2 and 7. One of them is the 2 and the other is the 7. You don't know which is which yet, but both digits are taken, so no other cell there can have them.",
    spot: "Look for cells with exactly two notes, then for a twin in the same row, column or box. Remove both digits from the other cells there.",
  },
  "hidden-pair": {
    summary: "Two digits that only fit in the same two cells",
    idea: "In a row, column or box, two digits can only go in the same two cells. Those digits need both cells, which leaves no room for anything else. So every other note in the two cells can go.",
    spot: "Follow digits, not cells. In one row, column or box, find a digit with only two places left, then check whether another digit has the same two places. It is called hidden because the extra notes in the two cells cover it up.",
  },
  "naked-triple": {
    summary: "Three cells that share three digits between them",
    idea: "Three cells in the same row, column or box have only three different digits between them. Each cell must take one of the three, so together they use up all three. No other cell there can have them.",
    spot: "Look for cells with two or three notes that draw on the same three digits. A cell doesn't need all three: 1 2, 2 3 and 1 3 make a triple too.",
  },
  "hidden-triple": {
    summary: "Three digits that only fit in the same three cells",
    idea: "In a row, column or box, three digits can only go in the same three cells. Those digits will fill all three, so every other note in the three cells can go.",
    spot: "In a row, column or box with many empty cells, find the digits with two or three places left. If three of these digits stay within the same three cells, you have it. A digit doesn't need to fit in all three.",
  },
  "naked-quad": {
    summary: "Four cells that share four digits between them",
    idea: "A Naked Triple, one size up. Four cells in the same row, column or box have only four different digits between them, so they will use up all four. No other cell there can have them.",
    spot: "Look in rows, columns and boxes with many empty cells. Start from the cells with the fewest notes and see if four of them stay within four digits. A cell with only two or three of the digits still counts.",
  },
  "hidden-quad": {
    summary: "Four digits that only fit in the same four cells",
    idea: "A Hidden Triple, one size up. In a row, column or box, four digits can only go in the same four cells. Those digits need all four, so every other note in the four cells can go.",
    spot: "This one is rare and well covered, so save it for when little else works. In a nearly empty row, column or box, find the digits with four places or fewer, and check whether four of them stay within the same four cells.",
  },
  "x-wing": {
    summary: "A digit held in the corners of a rectangle",
    idea: "Follow one digit. In two rows it has only two places left, and they are in the same two columns, so the four places form a rectangle. The digit must take two opposite corners, and the lines between them make the X. Either way both columns get the digit from these rows, so it can't be anywhere else in the two columns.",
    spot: "Take one digit at a time and find the rows where it has exactly two places. If two of those rows line up, look up and down the two columns for notes to remove. It works the same with rows and columns swapped.",
  },
  skyscraper: {
    summary: "Two towers on one base, where one of the tops must be right",
    idea: "Follow one digit with only two places left in each of two columns. One place from each column is in the same row: the base. The digit fits in that row only once, so at least one column must have it at its other end: the roof. A cell that sees both roof cells (shares a row, column or box with each) can't have it.",
    spot: "Take one digit and find two columns where it has exactly two places. Two of the ends line up in a row and the other two don't, like towers of different heights. Try it with rows and columns swapped too.",
    yellow: "The base",
    green: "The roof",
  },
  "two-string-kite": {
    summary: "A row and a column tied together in a box",
    idea: "Follow one digit with only two places left in a row and only two in a column. These are the two strings of the kite, and they are tied together: one end of each is in the same box. The digit fits in that box only once, so at least one of the loose ends must have it. The cell that sees both loose ends (shares a line with each) can't have the digit.",
    spot: "Take one digit and find a row and a column with exactly two places each. One end of each should be in the same box, but in different cells. Then check the cell where the lines from the two loose ends cross. In some game modes, more cells can see both.",
    yellow: "The tied ends",
    green: "The loose ends",
  },
  "xy-wing": {
    summary: "Three cells with two notes each that force a digit",
    idea: "The middle cell, or pivot, has two notes, say 1 and 2. It shares a row, column or box with two other cells, the wings: one has 1 and 3, the other 2 and 3. If the pivot is 1 the first wing is 3, and if it is 2 the second wing is 3. Either way a cell that sees both wings (shares a row, column or box with each) can't be 3.",
    spot: "Look at cells with exactly two notes. Take one as the pivot and search its row, column and box for two wings: each has one digit of the pivot, and both have the same third digit.",
    yellow: "The pivot",
    green: "The wings",
  },
  "unique-rectangle": {
    summary: "Four corners that would allow two solutions",
    idea: "A good puzzle has only one solution. Picture four cells in two rows, two columns and two boxes that could all end up with the same two digits, say 4 and 9. Swapping the 4s and 9s would then give a second solution. That can't happen, so at least one of the four cells must hold another digit.",
    limit: "Only use it in classic sudoku. In the other game modes, the extra rule can forbid the swap, so there may be no second solution.",
    spot: "Look for a rectangle in exactly two boxes whose corners share the same two notes. When three corners have nothing else, both digits can go from the fourth. When two corners have extra notes, one of the extras must be right, and that can rule out other notes.",
    yellow: "The matching notes",
    green: "One of these is right",
  },
  "xyz-wing": {
    summary: "An XY-Wing whose middle cell has a third note",
    idea: "The pivot has three notes, say 1, 2 and 3. One wing has 1 and 3, the other 2 and 3. If the pivot is 1 or 2, one of the wings must be 3, and otherwise the pivot is 3 itself. So one of the three cells is always 3, and a cell that sees all three (shares a row, column or box with each) can't be.",
    spot: "Look for a cell with three notes. In classic sudoku, one wing is in its box and the other is outside the box, in its row or column. The notes to remove are in the box, on the line that leads to the outside wing. In the other game modes, look at every cell that sees the pivot and both wings.",
    yellow: "The pivot",
    green: "The wings",
  },
  swordfish: {
    summary: "An X-Wing with three rows and three columns",
    idea: "An X-Wing, one size up. Follow one digit that, in three rows, only has places in the same three columns. Each of the three rows needs the digit in a different column, so together they fill all three. It can't be anywhere else in those columns.",
    spot: "Take one digit and find the rows where it has two or three places. See if three of those rows stay within three columns. A row doesn't need a place in all three, and it works with rows and columns swapped.",
  },
  "w-wing": {
    summary: "Two matching pairs, joined by a link",
    idea: "Two cells have the same two notes, say 1 and 2, but don't see each other: they share no row, column or box. Elsewhere a row, column or box has only two places left for the 1, and each of those places sees one of the two cells. One of the places is the 1, so the cell it sees must be the 2. That means at least one of the two cells is 2, and a cell that sees both can't be.",
    spot: "Find two cells with the same two notes that are far apart. Then look for a row, column or box with only two places for one of the digits, one in sight of each cell. Think of a W: the two cells are the outer tips, and the link joins them in the middle.",
    yellow: "The link",
    green: "The two cells",
  },
  "simple-coloring": {
    summary: "Two colors for one digit, and only one color is right",
    idea: "Follow one digit. When a row, column or box has only two places for it, one of them is right and the other is wrong, so give them two different colors. Go on from place to place in the same way. In the end one whole color is right and the other is wrong, even though you don't know which.",
    spot: "Pick a digit with many pairs of places, turn on Colors and color along them. If two places of the same color share a row, column or box, that color is wrong and all of it can go. If another cell shares a row, column or box with both colors, it can't have the digit, because one of the two is right.",
    yellow: "One color",
    green: "The other color",
  },
  "bug-plus-one": {
    summary: "One cell saves the puzzle from having two solutions",
    idea: "BUG is short for bivalue universal grave: every empty cell has exactly two notes, and every digit has exactly two places wherever it is missing. A board like that never has just one solution. So when a single cell has a third note, that note is what keeps the puzzle sound, and it must be the answer.",
    limit: "Only use it in classic sudoku. In the other game modes, the extra rule can leave a board like that with a single solution.",
    spot: "Look out for it near the end, when every empty cell has two notes except one with three. In that cell, find the digit that shows up three times in its row, column or box. That digit goes in the cell.",
    yellow: "The digit that shows up three times",
  },
  jellyfish: {
    summary: "A Swordfish with four rows and four columns",
    idea: "A Swordfish, one size up. Follow one digit that, in four rows, only has places in the same four columns. Each of the four rows needs the digit in a different column, so together they fill all four. It can't be anywhere else in those columns.",
    spot: "It is rare, so try it when smaller patterns run out. Take one digit, find the rows where it has two to four places, and see if four of them stay within four columns. It works with rows and columns swapped.",
  },
  "xy-chain": {
    summary: "A chain of cells with two notes each that pass a digit along",
    idea: "Every cell in the chain has two notes, sees the next cell and shares a digit with it. Say the chain starts and ends with a 5. If the first cell isn't 5, it takes its other digit, which pushes the next cell to its other digit, and so on until the last cell becomes 5. So one of the two ends is 5, and a cell that sees both (shares a row, column or box with each) can't be.",
    spot: "Look only at cells with two notes. Start from one of them and ask: if it isn't this digit, what follows? Keep stepping to a cell in sight until the same digit comes out at the far end. An XY-Wing is a chain like this with just three cells.",
    yellow: "The chain",
    green: "Its two ends",
  },
};

export const TECHNIQUE_TEXTS = say(ENGLISH_TEXTS, GERMAN_TEXTS);
