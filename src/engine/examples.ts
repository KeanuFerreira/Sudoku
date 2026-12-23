import { Board } from "./board";
import type { Step } from "./board";
import type { Technique } from "./difficulty";
import { parseGrid } from "./grid";
import type { Mask } from "./grid";
import { FINDERS } from "./logic";
import { explainTwist } from "./modes/explain";
import { rulesFor } from "./modes/rulesFor";
import type { Twist } from "./modes/rulesFor";

/** A real position where a technique applies, for the guide. */
export interface Example {
  /** 81 digits, 0 for empty. */
  values: number[];
  candidates: Mask[];
  step: Step;
  /** The game mode it needs, if any. */
  twist?: Twist;
}

/**
 * Picked from many generated positions for being easy to read. In each of them the technique works on the plain
 * notes, those the digits on the board allow, so the digits are all there is to store, next to any twist below.
 */
const POSITIONS: Record<Technique, string> = {
  "full-house": "....1.2...5.9328.6.3...85.....5496..6...81..5...27638..1862...3...19.42.423......",
  "hidden-single": "46.2....3.....64188.51.476..5.....8.1.4....766.7..2...3..5.98.77.982.......76.941",
  "naked-single": "25.9.4.369.6..5....416.2..5.....35....57.9.414.925...8.62.9...3..4..8.57..3....1.",
  pointing: "3......6.5....7.429..1.6.3.647523.1.8..47925625968147318.7...957.5918.2449..65781",
  claiming: "..9....361.6.2...4.549.61..487259613513768.4.692.1...5.416...28.68.4.3..7.589.461",
  "shared-view": "3.914.8.21.79283.4428.631.9.938.64.5.743..9868164...37932.8..4164.23.79878..94.23",
  thermometer: ".913..458536481927.7....13616..32..492...4.13.4.1..6.2752816349619243875.8.795261",
  dot: "4.83.17.93.297..817918....667318..5418.5.7.6352..3..78847293615236415897915..8..2",
  cage: "34.259.7.65.387.9.9..416.3.2.9......16.92.3.5435168927823645719716892453594...862",
  "naked-pair": "137658942294...856568249.3.98237..65.13.....8.568..3..37598261464....28.82....5.3",
  "hidden-pair": "481..7..6273..61.8965..1...1967.23.5842315.6.537..9...629154...718..35243542786..",
  "naked-triple": "15749.82.83...149.49....7.1.19647....6593814..841526.9978264.1.5413.926.623.159.4",
  "hidden-triple": "...319542914265.3.523847961.3.651.94.4.7........4..6..8..534129392176485451928376",
  "naked-quad": "...7..95298.3.5761....9.4831234678957698532148..912376..65.914841....539598134627",
  "hidden-quad": "542163879839..41657..58924362...1.34.......21.....25869.3..541825431869718.94.352",
  "x-wing": ".874..1.3..58317.63.127.5.85.8.9.634976384251..3...9878.2.4.369739628415..49.3872",
  skyscraper: "128..35646345218799758643..7592.614.3461.72.5281.456.7.176.94...934.27.6462..895.",
  "two-string-kite": ".783124.6.264.71...149.6.2789...351.163.9.7..45.8.19632357.9..168..3.27.74...8..5",
  "xy-wing": ".38.79...724..19.8.9.8..3..289..3..6463725819.7.968243956...48.842.9..35317584692",
  "unique-rectangle": ".8734.512.5.1..37.1.3...96.4369518277156284932987346515..2.3.898.941..3537.....46",
  "xyz-wing": "7.56.8..26.92.578.8127.4...563472...281953..7974186523396521.7.4283679..157849236",
  swordfish: "..29148754..8631929815726438..439....49158...513627984..4.9...8..8.4526.7...8.4..",
  "w-wing": ".634.92.145.261..92197.3....851.2.9.39.8.51.2142396785.3.9145279245376185716289..",
  "simple-coloring": "..67.9.1.172843.5...81.67.3489317265..368..9.6..49....8..231....61574.8...49685.1",
  "bug-plus-one": "576941.3.934582167281763459.5..9..41198624375.4.1.598.86325971472541..93419...52.",
  jellyfish: "1649325872.....1968591763..346.1.8.991.863.5.5.8.496134.1.9.2.5695.21.387.....9.1",
  "xy-chain": "2..746583...2154975473986217.48.123.6..93..45.3.4...1....6741584..189372178523964",
};

/** With only as many clues as each position needs to have one solution, so that the board stays easy to read. */
const TWISTS: Partial<Record<Technique, Twist>> = {
  "shared-view": { mode: "knight" },
  thermometer: {
    mode: "thermo",
    clues: [
      { kind: "thermo", cells: [27, 37, 47, 39, 30] },
      { kind: "thermo", cells: [2, 10, 20, 28] },
      { kind: "thermo", cells: [24, 32, 41, 49, 57, 65] },
      { kind: "thermo", cells: [60, 61, 71, 79] },
      { kind: "thermo", cells: [66, 67, 59, 69] },
    ],
  },
  dot: {
    mode: "dots",
    clues: [[23, 24], [11, 20], [13, 14], [18, 27], [34, 35], [35, 44], [39, 40], [69, 70]]
      .map((cells) => ({ kind: "dot", cells })),
  },
  cage: {
    mode: "cages",
    clues: [
      { kind: "cage", cells: [24, 33, 34], sum: 15 },
      { kind: "cage", cells: [3, 4, 5], sum: 16 },
      { kind: "cage", cells: [13, 14, 23], sum: 21 },
      { kind: "cage", cells: [27, 36, 45], sum: 7 },
      { kind: "cage", cells: [63, 64], sum: 8 },
      { kind: "cage", cells: [72, 73], sum: 14 },
    ],
  },
};

export function exampleFor(technique: Technique): Example {
  const twist = TWISTS[technique];
  const board = Board.from(parseGrid(POSITIONS[technique]), undefined, twist && rulesFor(twist));
  const step = explainTwist(FINDERS[technique](board)!, board);
  return { values: board.values, candidates: board.candidates, step, twist };
}
