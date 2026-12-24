import type { Technique } from "../difficulty";

/** The advanced techniques, grouped by the idea they share, in the order to learn them. Those that rarely come up are last. */
export const CHAPTERS = [
  { name: "Follow one digit", lessons: ["x-wing", "skyscraper", "two-string-kite", "simple-coloring"] },
  { name: "Cells with two notes", lessons: ["xy-wing", "xyz-wing", "w-wing", "xy-chain"] },
  { name: "Only one solution", lessons: ["unique-rectangle", "bug-plus-one"] },
  { name: "Rarely needed", lessons: ["swordfish", "jellyfish", "naked-quad", "hidden-quad"] },
] as const satisfies readonly { name: string; lessons: readonly Technique[] }[];

/** What to look for first in a game. Many players know these already, so nothing asks for them. */
const EASIER = ["pointing", "claiming", "naked-pair", "hidden-pair", "naked-triple", "hidden-triple"] as const satisfies readonly Technique[];

export type Lesson = (typeof CHAPTERS)[number]["lessons"][number] | (typeof EASIER)[number];
export const BASICS: readonly Lesson[] = EASIER;
export const ADVANCED: readonly Lesson[] = CHAPTERS.flatMap(({ lessons }) => lessons);
export const LESSONS: readonly Lesson[] = [...BASICS, ...ADVANCED];
export const isLesson = (technique: unknown): technique is Lesson => (LESSONS as readonly unknown[]).includes(technique);
