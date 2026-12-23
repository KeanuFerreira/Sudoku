import { TECHNIQUES } from "../difficulty";
import type { Difficulty, Technique } from "../difficulty";
import type { Mode } from "./modes";

/** Solving methods that only make sense with a twist. They sit between the classic medium and hard ones. */
export const TWIST_TECHNIQUES = {
  "shared-view": { name: "Shared View", difficulty: "medium" },
  thermometer: { name: "Thermometer", difficulty: "medium" },
  dot: { name: "Dot", difficulty: "medium" },
  cage: { name: "Cage Sum", difficulty: "medium" },
} as const satisfies Record<string, { name: string; difficulty: Difficulty }>;

export type TwistTechnique = keyof typeof TWIST_TECHNIQUES;

export const techniqueInfo = (id: Technique | TwistTechnique): { name: string; difficulty: Difficulty } =>
  id in TWIST_TECHNIQUES ? TWIST_TECHNIQUES[id as TwistTechnique] : TECHNIQUES[id as Technique];

export const isTwistTechnique = (id: Technique | TwistTechnique): id is TwistTechnique => id in TWIST_TECHNIQUES;

/** Ends a nudge that depends on the twist, as in "Look at where 7 can go in row 4, and mind the diagonals." */
export const REMINDERS: Record<Mode, string> = {
  classic: "",
  diagonal: "mind the diagonals",
  windows: "mind the windows",
  jigsaw: "mind the shapes",
  knight: "mind the knight's move",
  even: "mind the shading",
  thermo: "mind the thermometers",
  dots: "mind the dots",
  cages: "mind the cages",
};
