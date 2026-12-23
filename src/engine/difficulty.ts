export const DIFFICULTIES = ["easy", "medium", "hard", "expert", "master"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_INFO: Record<Difficulty, { name: string; summary: string }> = {
  easy: { name: "Easy", summary: "Find the only spot for a digit" },
  medium: { name: "Medium", summary: "Rule digits out cell by cell" },
  hard: { name: "Hard", summary: "Needs notes: pairs and triples" },
  expert: { name: "Expert", summary: "X-Wings, XY-Wings and other patterns" },
  master: { name: "Master", summary: "Coloring and chains" },
};

/**
 * The solving methods the app knows, easiest first. The solver always tries them in this order, so a
 * puzzle's difficulty is that of the hardest method it could not avoid.
 */
export const TECHNIQUES = {
  "full-house": { name: "Last Cell", difficulty: "easy" },
  "hidden-single": { name: "Hidden Single", difficulty: "easy" },
  "naked-single": { name: "Naked Single", difficulty: "medium" },
  pointing: { name: "Pointing Digits", difficulty: "medium" },
  claiming: { name: "Claiming Digits", difficulty: "medium" },
  "shared-view": { name: "Shared View", difficulty: "medium" },
  thermometer: { name: "Thermometer", difficulty: "medium" },
  dot: { name: "Dot", difficulty: "medium" },
  cage: { name: "Cage Sum", difficulty: "medium" },
  "naked-pair": { name: "Naked Pair", difficulty: "hard" },
  "hidden-pair": { name: "Hidden Pair", difficulty: "hard" },
  "naked-triple": { name: "Naked Triple", difficulty: "hard" },
  "hidden-triple": { name: "Hidden Triple", difficulty: "hard" },
  "naked-quad": { name: "Naked Quad", difficulty: "hard" },
  "hidden-quad": { name: "Hidden Quad", difficulty: "hard" },
  "x-wing": { name: "X-Wing", difficulty: "expert" },
  skyscraper: { name: "Skyscraper", difficulty: "expert" },
  "two-string-kite": { name: "Two-String Kite", difficulty: "expert" },
  "xy-wing": { name: "XY-Wing", difficulty: "expert" },
  "unique-rectangle": { name: "Unique Rectangle", difficulty: "expert" },
  "xyz-wing": { name: "XYZ-Wing", difficulty: "expert" },
  swordfish: { name: "Swordfish", difficulty: "expert" },
  "w-wing": { name: "W-Wing", difficulty: "master" },
  "simple-coloring": { name: "Simple Coloring", difficulty: "master" },
  "bug-plus-one": { name: "BUG+1", difficulty: "master" },
  jellyfish: { name: "Jellyfish", difficulty: "master" },
  "xy-chain": { name: "XY-Chain", difficulty: "master" },
} as const satisfies Record<string, { name: string; difficulty: Difficulty }>;

export type Technique = keyof typeof TECHNIQUES;
export const TECHNIQUE_IDS = Object.keys(TECHNIQUES) as Technique[];
/** These need the extra rule of a game mode. */
export const TWIST_TECHNIQUES: readonly Technique[] = ["shared-view", "thermometer", "dot", "cage"];
export const CLASSIC_TECHNIQUES = TECHNIQUE_IDS.filter((id) => !TWIST_TECHNIQUES.includes(id));
export const isHarder = (a: Difficulty, b: Difficulty) => DIFFICULTIES.indexOf(a) > DIFFICULTIES.indexOf(b);
