import type { Technique } from "../difficulty";

/**
 * The advanced techniques in the order to learn them: by the level that needs them, and there by how much further each one
 * gets the player. The notes are counted on puzzles of the app. A test tells when they are no longer true.
 */
export const CHAPTERS = [
  {
    name: "For Expert games",
    note: "With the basics, the first four are enough for about 8 of 10.",
    lessons: ["x-wing", "skyscraper", "two-string-kite", "xy-wing", "xyz-wing", "unique-rectangle"],
  },
  {
    name: "For Master games",
    note: "With those above, the first one is enough for about 9 of 10.",
    lessons: ["xy-chain", "w-wing", "simple-coloring", "bug-plus-one"],
  },
  { name: "Rarely needed", note: null, lessons: ["swordfish", "naked-quad", "hidden-quad", "jellyfish"] },
] as const satisfies readonly { name: string; note: string | null; lessons: readonly Technique[] }[];

/** What to look for first in a game. Many players know these already, so nothing asks for them. */
const EASIER = ["pointing", "claiming", "naked-pair", "hidden-pair", "naked-triple", "hidden-triple"] as const satisfies readonly Technique[];

export type Lesson = (typeof CHAPTERS)[number]["lessons"][number] | (typeof EASIER)[number];
export const BASICS: readonly Lesson[] = EASIER;
export const ADVANCED: readonly Lesson[] = CHAPTERS.flatMap(({ lessons }) => lessons);
export const LESSONS: readonly Lesson[] = [...BASICS, ...ADVANCED];
export const isLesson = (technique: unknown): technique is Lesson => (LESSONS as readonly unknown[]).includes(technique);
