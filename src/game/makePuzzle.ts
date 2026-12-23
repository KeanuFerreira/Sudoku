import type { Difficulty } from "../engine/difficulty";
import type { Puzzle } from "../engine/generate";

/** Makes a puzzle in a background thread. Aborting stops the work at once. */
export function makePuzzle(difficulty: Difficulty, signal: AbortSignal): Promise<Puzzle> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const worker = new Worker(new URL("../engine/generate.worker.ts", import.meta.url), { type: "module" });
    const stop = (finish: () => void) => {
      worker.terminate();
      signal.removeEventListener("abort", onAbort);
      finish();
    };
    const onAbort = () => stop(() => reject(signal.reason));
    signal.addEventListener("abort", onAbort);
    worker.onmessage = ({ data }: MessageEvent<Puzzle>) => stop(() => resolve(data));
    worker.onerror = (event) => stop(() => reject(new Error(event.message || "The puzzle worker failed")));
    worker.postMessage(difficulty);
  });
}
