import type { Technique } from "../../engine/difficulty";

export function TechniquePage({ technique }: { technique: Technique }) {
  return <main>{technique}</main>;
}
