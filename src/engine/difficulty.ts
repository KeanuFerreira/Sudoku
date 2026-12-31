import { say } from "../language";

export const DIFFICULTIES = ["easy", "medium", "hard", "expert", "master"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_INFO: Record<Difficulty, { name: string; summary: string }> = {
  easy: { name: say("Easy", "Leicht"), summary: say("Find the only spot for a digit", "Finde den einzigen Platz für eine Ziffer") },
  medium: { name: say("Medium", "Mittel"), summary: say("Rule digits out cell by cell", "Schließe Ziffern Feld für Feld aus") },
  hard: { name: say("Hard", "Schwer"), summary: say("Needs notes: pairs and triples", "Braucht Notizen: Paare und Dreier") },
  expert: { name: say("Expert", "Experte"), summary: say("X-Wings, XY-Wings and other patterns", "X-Wings, XY-Wings und andere Muster") },
  master: { name: say("Master", "Meister"), summary: say("Coloring and chains", "Färben und Ketten") },
};

/**
 * The solving methods the app knows, easiest first. The solver always tries them in this order, so a
 * puzzle's difficulty is that of the hardest method it could not avoid.
 */
export const TECHNIQUES = {
  "full-house": { name: say("Last Cell", "Letztes Feld"), difficulty: "easy" },
  "hidden-single": { name: say("Hidden Single", "Versteckter Einer"), difficulty: "easy" },
  "naked-single": { name: say("Naked Single", "Nackter Einer"), difficulty: "medium" },
  pointing: { name: say("Pointing Digits", "Zeigende Ziffern"), difficulty: "medium" },
  claiming: { name: say("Claiming Digits", "Beanspruchte Ziffern"), difficulty: "medium" },
  "shared-view": { name: say("Shared View", "Gemeinsame Sicht"), difficulty: "medium" },
  thermometer: { name: "Thermometer", difficulty: "medium" },
  dot: { name: say("Dot", "Punkt"), difficulty: "medium" },
  cage: { name: say("Cage Sum", "Käfigsumme"), difficulty: "medium" },
  "naked-pair": { name: say("Naked Pair", "Nacktes Paar"), difficulty: "hard" },
  "hidden-pair": { name: say("Hidden Pair", "Verstecktes Paar"), difficulty: "hard" },
  "naked-triple": { name: say("Naked Triple", "Nackter Dreier"), difficulty: "hard" },
  "hidden-triple": { name: say("Hidden Triple", "Versteckter Dreier"), difficulty: "hard" },
  "naked-quad": { name: say("Naked Quad", "Nackter Vierer"), difficulty: "hard" },
  "hidden-quad": { name: say("Hidden Quad", "Versteckter Vierer"), difficulty: "hard" },
  "x-wing": { name: "X-Wing", difficulty: "expert" },
  skyscraper: { name: say("Skyscraper", "Wolkenkratzer"), difficulty: "expert" },
  "two-string-kite": { name: say("Two-String Kite", "Zwei-Schnur-Drachen"), difficulty: "expert" },
  "xy-wing": { name: "XY-Wing", difficulty: "expert" },
  "unique-rectangle": { name: say("Unique Rectangle", "Eindeutiges Rechteck"), difficulty: "expert" },
  "xyz-wing": { name: "XYZ-Wing", difficulty: "expert" },
  swordfish: { name: say("Swordfish", "Schwertfisch"), difficulty: "expert" },
  "w-wing": { name: "W-Wing", difficulty: "master" },
  "simple-coloring": { name: say("Simple Coloring", "Einfaches Färben"), difficulty: "master" },
  "bug-plus-one": { name: "BUG+1", difficulty: "master" },
  jellyfish: { name: say("Jellyfish", "Qualle"), difficulty: "master" },
  "xy-chain": { name: say("XY-Chain", "XY-Kette"), difficulty: "master" },
} as const satisfies Record<string, { name: string; difficulty: Difficulty }>;

export type Technique = keyof typeof TECHNIQUES;
export const TECHNIQUE_IDS = Object.keys(TECHNIQUES) as Technique[];
/** These need the extra rule of a game mode. */
export const TWIST_TECHNIQUES: readonly Technique[] = ["shared-view", "thermometer", "dot", "cage"];
export const CLASSIC_TECHNIQUES = TECHNIQUE_IDS.filter((id) => !TWIST_TECHNIQUES.includes(id));
export const isHarder = (a: Difficulty, b: Difficulty) => DIFFICULTIES.indexOf(a) > DIFFICULTIES.indexOf(b);
