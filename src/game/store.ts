import { DIFFICULTIES } from "../engine/difficulty";
import type { Difficulty } from "../engine/difficulty";
import type { Puzzle } from "../engine/generate";
import { isSolved, newGame } from "./game";
import type { Game } from "./game";
import { DEFAULT_SETTINGS, elapsedAt, newSession, reduceSession } from "./session";
import type { Session, SessionAction, Settings } from "./session";

export interface Tally {
  solved: number;
  /** Best time without tips, in milliseconds. */
  best: number | null;
}

/** The outcome of the game just finished. */
export interface Result {
  difficulty: Difficulty;
  time: number;
  mistakes: number;
  tips: number;
  isBest: boolean;
}

export interface AppState {
  session: Session | null;
  settings: Settings;
  records: Partial<Record<Difficulty, Tally>>;
  /** The difficulty being made while the player waits. */
  making: Difficulty | null;
  result: Result | null;
}

/** What survives closing the app. */
interface Saved {
  version: 1;
  game: Game | null;
  settings: Settings;
  records: AppState["records"];
  /** Puzzles made ahead of time so that new games start at once. */
  stock: Partial<Record<Difficulty, Puzzle>>;
}

const KEY = "sudoku";

export interface StoreOptions {
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  makePuzzle: (difficulty: Difficulty, signal: AbortSignal) => Promise<Puzzle>;
  now?: () => number;
}

/** The app's state and everything that changes it. Works with React's `useSyncExternalStore`. */
export class Store {
  private state: AppState;
  private stock: Saved["stock"];
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;
  private making: AbortController | null = null;
  private isStocking = false;

  constructor(private readonly options: StoreOptions) {
    this.now = options.now ?? Date.now;
    const saved = this.load();
    this.stock = saved?.stock ?? {};
    this.state = {
      session: saved?.game && !isSolved(saved.game) ? newSession(saved.game) : null,
      settings: { ...DEFAULT_SETTINGS, ...saved?.settings },
      records: saved?.records ?? {},
      making: null,
      result: null,
    };
  }

  readonly getState = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  // Playing

  readonly play = (action: SessionAction) => {
    const { session, settings } = this.state;
    if (!session) return;
    const next = reduceSession(session, action, settings, this.now());
    if (next === session) return;
    const justSolved = isSolved(next.game) && !isSolved(session.game);
    this.set({ session: next, ...(justSolved ? this.recordResult(next.game) : {}) });
    if (next.game !== session.game) this.save();
  };

  /** Starts a new game, replacing the current one. Resolves to false when cancelled or when making a puzzle failed. */
  readonly startGame = async (difficulty: Difficulty): Promise<boolean> => {
    this.making?.abort();
    const ready = this.stock[difficulty];
    if (ready) {
      delete this.stock[difficulty];
      this.begin(ready);
      return true;
    }
    const controller = new AbortController();
    this.making = controller;
    this.set({ making: difficulty });
    try {
      const puzzle = await this.options.makePuzzle(difficulty, controller.signal);
      if (controller.signal.aborted) return false;
      this.begin(puzzle);
      return true;
    } catch (error) {
      if (!controller.signal.aborted) console.error("Could not make a puzzle", error);
      return false;
    } finally {
      if (this.making === controller) {
        this.making = null;
        this.set({ making: null });
      }
    }
  };

  readonly cancelStart = () => this.making?.abort();

  readonly begin = (puzzle: Puzzle) => {
    this.set({ session: newSession(newGame(puzzle)), result: null });
    this.save();
  };

  /** Makes puzzles in the background until every difficulty has one ready. */
  readonly stockUp = async () => {
    if (this.isStocking) return;
    this.isStocking = true;
    try {
      for (const difficulty of DIFFICULTIES) {
        if (this.stock[difficulty]) continue;
        this.stock[difficulty] = await this.options.makePuzzle(difficulty, new AbortController().signal);
        this.save();
      }
    } catch (error) {
      console.error("Could not stock up on puzzles", error);
    } finally {
      this.isStocking = false;
    }
  };

  readonly changeSettings = (changes: Partial<Settings>) => {
    this.set({ settings: { ...this.state.settings, ...changes } });
    this.save();
  };

  private recordResult(game: Game): Pick<AppState, "records" | "result"> {
    const { difficulty } = game.puzzle;
    const old = this.state.records[difficulty] ?? { solved: 0, best: null };
    const isBest = game.tips === 0 && (old.best === null || game.elapsed < old.best);
    return {
      records: {
        ...this.state.records,
        [difficulty]: { solved: old.solved + 1, best: isBest ? game.elapsed : old.best },
      },
      result: { difficulty, time: game.elapsed, mistakes: game.mistakes, tips: game.tips, isBest },
    };
  }

  private set(changes: Partial<AppState>) {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }

  // Saving

  /** Runs after every move, and should also run when the app goes to the background to keep the time. */
  readonly save = () => {
    const { session, settings, records } = this.state;
    const game = session && !isSolved(session.game) ? { ...session.game, elapsed: elapsedAt(session, this.now()) } : null;
    const saved: Saved = { version: 1, game, settings, records, stock: this.stock };
    try {
      this.options.storage?.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Storage is full or blocked. The game goes on; it just won't be there next time.
    }
  };

  private load(): Saved | null {
    try {
      const saved = JSON.parse(this.options.storage?.getItem(KEY) ?? "null") as Saved | null;
      return saved?.version === 1 ? saved : null;
    } catch {
      return null;
    }
  }
}
