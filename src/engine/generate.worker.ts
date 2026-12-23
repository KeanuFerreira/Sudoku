import type { Difficulty } from "./difficulty";
import { generatePuzzle } from "./generate";

// Runs in its own thread so that making a hard puzzle never freezes the screen.
self.onmessage = ({ data }: MessageEvent<Difficulty>) => self.postMessage(generatePuzzle(data));
