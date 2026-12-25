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

export const KEY = "sudoku-3";
/**
 * Where the app saved before it had colors, and before it had game modes. Only read, and only until the first save under
 * the new key: a tab that still runs an old version drops what it doesn't know, so it must never write over this version's
 * progress.
 */
const OLD_KEYS = ["sudoku-2", "sudoku"];

export interface StoreOptions {
  storage: Pick<Storage, "getItem" | "setItem"> | null;
  makePuzzle: (level: Level, signal: AbortSignal) => Promise<Puzzle>;
  now?: () => number;
}

/** The app's state and everything that changes it. Works with React's `useSyncExternalStore`. */
export class Store {
  private state: AppState;
  private stock: Saved["stock"];
  /** What the storage held when this page last read or wrote it. */
  private known: string | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly now: () => number;
  private making: AbortController | null = null;
  private isStocking = false;

  constructor(private readonly options: StoreOptions) {
    this.now = options.now ?? Date.now;
    const { game, stock, ...rest } = this.load();
    this.stock = stock;
    this.state = { session: game && newSession(game), ...rest, making: null, result: null };
  }

  readonly getState = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  // Playing

  readonly play = (action: SessionAction) => {
    this.refresh();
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
    this.refresh();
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
    this.refresh();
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
        const puzzle = await this.options.makePuzzle(next, new AbortController().signal);
        this.refresh();
        this.stock[next] ??= puzzle;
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
    this.refresh();
    this.set({ mode });
    this.save();
    void this.stockUp();
  };

  readonly changeSettings = (changes: Partial<Settings>) => {
    this.refresh();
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
    const text = JSON.stringify(saved);
    if (text === this.known) return;
    try {
      this.options.storage?.setItem(KEY, text);
      this.known = text;
    } catch {
      // Storage is full or blocked. The game goes on; it just won't be there next time.
    }
  };

  /**
   * Takes over what the app has saved from another tab. Runs before every change, so that an old tab never writes
   * over newer progress, and should also run whenever this page comes back into view.
   */
  readonly refresh = () => {
    const text = this.read();
    if (text === null || text === this.known) return;
    const { game, stock, ...rest } = this.load();
    this.stock = stock;
    const { session, result } = this.state;
    if (session && (game ? isSamePosition(game, session.game) : isSolved(session.game))) {
      this.set({ session: game ? this.catchUp(session, game) : session, ...rest });
    } else {
      this.set({ session: game && this.continueWith(game), result: game ? null : result, ...rest });
    }
  };

  /** The board is the same, but the other tab may have spent more time on it, asked for a tip or taken back a mistake. */
  private catchUp(session: Session, { elapsed, mistakes, tips }: Game): Session {
    const { game, runningSince } = session;
    const now = this.now();
    const mine = elapsedAt(session, now);
    if (elapsed <= mine && mistakes <= game.mistakes && tips <= game.tips) return session;
    return {
      ...session,
      game: {
        ...game,
        elapsed: Math.max(elapsed, mine), mistakes: Math.max(mistakes, game.mistakes), tips: Math.max(tips, game.tips),
      },
      runningSince: runningSince === null ? null : now,
    };
  }

  /** Goes on with a game from another tab, in the same way as the one on screen. */
  private continueWith(game: Game): Session {
    const { session } = this.state;
    const next = newSession(session?.game.puzzle.id === game.puzzle.id ? { ...game, puzzle: session.game.puzzle } : game);
    if (!session) return next;
    const { notesMode, colorMode, color, runningSince } = session;
    return { ...next, notesMode, colorMode, color, runningSince: runningSince && this.now() };
  }

  private read() {
    try {
      const { storage } = this.options;
      for (const key of [KEY, ...OLD_KEYS]) {
        const text = storage?.getItem(key) ?? null;
        if (text !== null) return text;
      }
      return null;
    } catch {
      return null;
    }
  }

  /** Other pages on the same address share the storage, so what is in there can be anything. */
  private load() {
    this.known = this.read();
    const saved = parse(this.known);
    const game = fromSaved(saved.game);
    return {
      game: game && !isSolved(game) ? game : null,
      settings: readSettings(saved.settings),
      mode: isMode(saved.mode) ? saved.mode : "classic",
      records: readLevels(saved.records, readTally),
      stock: readLevels(saved.stock, (puzzle) => (isPuzzle(puzzle) ? puzzle : null)),
    };
  }
}

function parse(text: string | null): Partial<Record<keyof Saved, unknown>> {
  try {
    const saved: unknown = JSON.parse(text ?? "null");
    return isRecord(saved) && saved.version === 1 ? saved : {};
  } catch {
    return {};
  }
}

const isSamePosition = (a: Game, b: Game) =>
  a.puzzle.id === b.puzzle.id && String(a.values) === String(b.values) && String(a.notes) === String(b.notes) &&
  String(a.colors) === String(b.colors);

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
  const { mistakes, cleanNotes, highlightPeers, showTimer, offerFinish } = isRecord(saved) ? saved : {};
  const isOn = (value: unknown, usual: boolean) => (typeof value === "boolean" ? value : usual);
  return {
    mistakes: mistakes === "instant" || mistakes === "conflicts" || mistakes === "never" ? mistakes : DEFAULT_SETTINGS.mistakes,
    cleanNotes: isOn(cleanNotes, DEFAULT_SETTINGS.cleanNotes),
    highlightPeers: isOn(highlightPeers, DEFAULT_SETTINGS.highlightPeers),
    showTimer: isOn(showTimer, DEFAULT_SETTINGS.showTimer),
    offerFinish: isOn(offerFinish, DEFAULT_SETTINGS.offerFinish),
  };
}
