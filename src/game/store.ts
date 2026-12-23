import type { Puzzle } from "../engine/generate";
import { levelOf, LEVELS, levelsOf } from "../engine/level";
import type { Level } from "../engine/level";
import { isMode } from "../engine/modes/modes";
import type { Mode } from "../engine/modes/modes";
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
  level: Level;
  time: number;
  mistakes: number;
  tips: number;
  isBest: boolean;
}

export interface AppState {
  session: Session | null;
  settings: Settings;
  /** The mode chosen for new games. */
  mode: Mode;
  records: Partial<Record<Level, Tally>>;
  /** The level being made while the player waits. */
  making: Level | null;
  result: Result | null;
}

/** What survives closing the app. */
interface Saved {
  version: 1;
  game: SavedGame | null;
  settings: Settings;
  mode: Mode;
  records: AppState["records"];
  /** Puzzles made ahead of time so that new games start at once. */
  stock: Partial<Record<Level, Puzzle>>;
}

const KEY = "sudoku";

export interface StoreOptions {
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  makePuzzle: (level: Level, signal: AbortSignal) => Promise<Puzzle>;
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
      mode: isMode(saved.mode) ? saved.mode : "classic",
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
  readonly startGame = async (level: Level): Promise<boolean> => {
    this.cancelStart();
    const ready = this.stock[level];
    if (ready) {
      delete this.stock[level];
      this.begin(ready);
      void this.stockUp();
      return true;
    }
    const controller = new AbortController();
    this.making = controller;
    this.set({ making: level });
    try {
      const puzzle = await this.options.makePuzzle(level, controller.signal);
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

  /** Makes puzzles in the background until every difficulty of the chosen mode has one ready. */
  readonly stockUp = async () => {
    if (this.isStocking) return;
    this.isStocking = true;
    try {
      // Looks again after each puzzle, because by then a game may have used one or the mode may have changed.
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
    return levelsOf(this.state.mode).find((level) => !this.stock[level]);
  }

  readonly chooseMode = (mode: Mode) => {
    this.set({ mode });
    this.save();
    void this.stockUp();
  };

  readonly changeSettings = (changes: Partial<Settings>) => {
    this.set({ settings: { ...this.state.settings, ...changes } });
    this.save();
  };

  private recordResult(game: Game): Pick<AppState, "records" | "result"> {
    const level = levelOf(game.puzzle);
    const old = this.state.records[level] ?? { solved: 0, best: null };
    const isBest = game.tips === 0 && (old.best === null || game.elapsed < old.best);
    return {
      records: {
        ...this.state.records,
        [level]: { solved: old.solved + 1, best: isBest ? game.elapsed : old.best },
      },
      result: { level, time: game.elapsed, mistakes: game.mistakes, tips: game.tips, isBest },
    };
  }

  private set(changes: Partial<AppState>) {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }

  // Saving

  /** Runs after every move, and should also run when the app goes to the background to keep the time. */
  readonly save = () => {
    const { session, settings, mode, records } = this.state;
    const game =
      session && !isSolved(session.game) ? { ...toSaved(session.game), elapsed: elapsedAt(session, this.now()) } : null;
    const saved: Saved = { version: 1, game, settings, mode, records, stock: this.stock };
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

function readLevels<T>(saved: unknown, read: (value: unknown) => T | null): Partial<Record<Level, T>> {
  const levels: Partial<Record<Level, T>> = {};
  for (const level of LEVELS) {
    const value = isRecord(saved) ? read(saved[level]) : null;
    if (value) levels[level] = value;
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
