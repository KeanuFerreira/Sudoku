import { generatePuzzle } from "./generate";
import { parseLevel } from "./level";
import type { Level } from "./level";
import { generateTwist } from "./modes/generate";

// Runs in its own thread so that making a hard puzzle never freezes the screen.
self.onmessage = ({ data }: MessageEvent<Level>) => {
  const { mode, difficulty } = parseLevel(data);
  self.postMessage(mode === "classic" ? generatePuzzle(difficulty) : generateTwist(mode, difficulty));
};
