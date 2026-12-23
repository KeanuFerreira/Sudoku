import { DIFFICULTIES } from "../engine/difficulty";
import type { Difficulty } from "../engine/difficulty";
import type { Puzzle } from "../engine/generate";
import { fromSaved, isCount, isPuzzle, isRecord, isSolved, newGame, toSaved } from "./game";
import type { Game, SavedGame } from "./game";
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
  game: SavedGame | null;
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
  private readonly stock: Saved["stock"];
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;
  private making: AbortController | null = null;
  private isStocking = false;

  constructor(private readonly options: StoreOptions) {
    this.now = options.now ?? Date.now;
    const saved = this.load();
    const game = fromSaved(saved.game);
    this.stock = readLevels(saved.stock, (puzzle) => (isPuzzle(puzzle) ? puzzle : null));
    this.state = {
      session: game && !isSolved(game) ? newSession(game) : null,
      settings: readSettings(saved.settings),
      records: readLevels(saved.records, readTally),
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
    const outcome = justSolved ? this.recordResult(next.game) : action.type === "restart" ? { result: null } : {};
    this.set({ session: next, ...outcome });
    if (next.game !== session.game) this.save();
  };

  /** Starts a new game, replacing the current one. Resolves to false when cancelled or when making a puzzle failed. */
  readonly startGame = async (difficulty: Difficulty): Promise<boolean> => {
    this.cancelStart();
    const ready = this.stock[difficulty];
    if (ready) {
      delete this.stock[difficulty];
      this.begin(ready);
      void this.stockUp();
      return true;
    }
    const controller = new AbortController();
    this.making = controller;
    this.set({ making: difficulty });
    try {
      const puzzle = await this.options.makePuzzle(difficulty, controller.signal);
      if (controller.signal.aborted) return false;
      this.begin(puzzle);
      void this.stockUp();
      return true;
    } catch (error) {
      if (controller.signal.aborted) return false;
      console.error("Could not make a puzzle", error);
      this.cancelStart();
      return false;
    }
  };

  readonly cancelStart = () => {
    if (!this.making) return;
    this.making.abort();
    this.making = null;
    this.set({ making: null });
  };

  readonly begin = (puzzle: Puzzle) => {
    this.cancelStart();
    this.set({ session: newSession(newGame(puzzle)), result: null });
    this.save();
  };

  /** Makes puzzles in the background until every difficulty has one ready. */
  readonly stockUp = async () => {
    if (this.isStocking) return;
    this.isStocking = true;
    try {
      // Looks again after each puzzle, because a new game may have used one in the meantime.
      for (let next = this.missing(); next; next = this.missing()) {
        this.stock[next] = await this.options.makePuzzle(next, new AbortController().signal);
        this.save();
      }
    } catch (error) {
      console.error("Could not stock up on puzzles", error);
    } finally {
      this.isStocking = false;
    }
  };

  private missing() {
    return DIFFICULTIES.find((difficulty) => !this.stock[difficulty]);
  }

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
    const game =
      session && !isSolved(session.game) ? { ...toSaved(session.game), elapsed: elapsedAt(session, this.now()) } : null;
    const saved: Saved = { version: 1, game, settings, records, stock: this.stock };
    try {
      this.options.storage?.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Storage is full or blocked. The game goes on; it just won't be there next time.
    }
  };

  /** Other pages on the same address share the storage, so what is in there can be anything. */
  private load(): Partial<Record<keyof Saved, unknown>> {
    try {
      const saved: unknown = JSON.parse(this.options.storage?.getItem(KEY) ?? "null");
      return isRecord(saved) && saved.version === 1 ? saved : {};
    } catch {
      return {};
    }
  }
}

function readLevels<T>(saved: unknown, read: (value: unknown) => T | null): Partial<Record<Difficulty, T>> {
  const levels: Partial<Record<Difficulty, T>> = {};
  for (const difficulty of DIFFICULTIES) {
    const value = isRecord(saved) ? read(saved[difficulty]) : null;
    if (value) levels[difficulty] = value;
  }
  return levels;
}

const readTally = (saved: unknown): Tally | null =>
  isRecord(saved) && isCount(saved.solved) && (saved.best === null || isCount(saved.best))
    ? { solved: saved.solved, best: saved.best }
    : null;

function readSettings(saved: unknown): Settings {
  const { mistakes, cleanNotes, highlightPeers, showTimer } = isRecord(saved) ? saved : {};
  const isOn = (value: unknown, usual: boolean) => (typeof value === "boolean" ? value : usual);
  return {
    mistakes: mistakes === "instant" || mistakes === "conflicts" || mistakes === "never" ? mistakes : DEFAULT_SETTINGS.mistakes,
    cleanNotes: isOn(cleanNotes, DEFAULT_SETTINGS.cleanNotes),
    highlightPeers: isOn(highlightPeers, DEFAULT_SETTINGS.highlightPeers),
    showTimer: isOn(showTimer, DEFAULT_SETTINGS.showTimer),
  };
}
