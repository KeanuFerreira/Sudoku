import type { Step } from "./board";
import type { Technique } from "./difficulty";
import type { Mask } from "./grid";

/** A real position where a technique applies, for the guide. */
export interface Example {
  /** 81 digits, 0 for empty. */
  values: number[];
  candidates: Mask[];
  step: Step;
}

/** Null only while the examples have not been collected yet. */
export function exampleFor(technique: Technique): Example | null {
  void technique;
  return null;
}
