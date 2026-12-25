import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { DIFFICULTIES } from "../src/engine/difficulty";
import type { Puzzle } from "../src/engine/generate";
import { CELLS, sizeOf } from "../src/engine/grid";
import { levelsOf, parseLevel } from "../src/engine/level";
import type { Level } from "../src/engine/level";
import { isSolved } from "../src/game/game";
import { makePuzzle } from "../src/game/makePuzzle";
import { DEFAULT_SETTINGS, elapsedAt } from "../src/game/session";
import { KEY, Store } from "../src/game/store";
import type { StoreOptions } from "../src/game/store";
import { samplePuzzle, SOLUTION } from "./helpers";

class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
}

/** Makes puzzles on command. `finish` completes the oldest request still open. */
class Workshop {
  made = 0;
  orders: { level: Level; resolve: (puzzle: Puzzle) => void; reject: (error: unknown) => void }[] = [];
  readonly makePuzzle: StoreOptions["makePuzzle"] = (level, signal) =>
    new Promise((resolve, reject) => {
      const order = { level, resolve, reject };
      this.orders.push(order);
      signal.addEventListener("abort", () => {
        this.orders = this.orders.filter((other) => other !== order);
        reject(signal.reason);
      });
    });
  async finish() {
    const { level, resolve } = this.orders.shift()!;
    resolve({ ...samplePuzzle, ...parseLevel(level), id: `${level}-${++this.made}` });
    await settle();
  }
  async fail() {
    this.orders.shift()!.reject(new Error("No luck"));
    await settle();
  }
  async finishAll() {
    while (this.orders.length) await this.finish();
  }
}
const settle = () => new Promise((resolve) => setTimeout(resolve));

const setUp = (saved?: unknown) => {
  const storage = new MemoryStorage();
  if (saved !== undefined) storage.setItem(KEY, typeof saved === "string" ? saved : JSON.stringify(saved));
  const workshop = new Workshop();
  const clock = { now: 1000 };
  const open = () => new Store({ storage, makePuzzle: workshop.makePuzzle, now: () => clock.now });
  return { storage, workshop, clock, open, store: open() };
};
const savedIn = (storage: MemoryStorage) => JSON.parse(storage.getItem(KEY)!);

function solve(store: Store) {
  for (const cell of CELLS) {
    const { session } = store.getState();
    if (isSolved(session!.game)) return;
    if (session!.game.values[cell]) continue;
    store.play({ type: "deselect" });
    store.play({ type: "tap", cell });
    store.play({ type: "press", digit: Number(SOLUTION[cell]) });
  }
}

const errors = vi.spyOn(console, "error");
beforeEach(() => void errors.mockReset());
afterEach(() => void vi.unstubAllGlobals());

describe("remembering", () => {
  test("a new visitor starts with nothing but the usual settings", () => {
    expect(setUp().store.getState()).toEqual({
      session: null, settings: DEFAULT_SETTINGS, mode: "classic", records: {}, making: null, result: null,
    });
  });

  test("the game, its history and the settings come back", () => {
    const { store, open, clock } = setUp();
    store.begin(samplePuzzle);
    store.changeSettings({ mistakes: "conflicts", showTimer: false });
    store.play({ type: "resume" });
    store.play({ type: "fill-notes" });
    store.play({ type: "tap", cell: 2 });
    clock.now = 5000;
    store.play({ type: "press", digit: 4 });
    store.play({ type: "set-color-mode", on: true });
    store.play({ type: "tap", cell: 3 });

    const { session, settings } = open().getState();
    expect(session!.game.colors[3]).not.toBe(0);
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, mistakes: "conflicts", showTimer: false });
    expect(session!.game).toEqual({ ...store.getState().session!.game, elapsed: 4000 });
    expect(session!.runningSince).toBeNull();
  });

  test("saving while the clock runs does not count the time twice", () => {
    const { store, open, clock } = setUp();
    store.begin(samplePuzzle);
    store.play({ type: "resume" });
    for (clock.now of [2000, 3000, 4000]) store.save();
    expect(elapsedAt(store.getState().session!, clock.now)).toBe(3000);
    store.play({ type: "pause" });
    store.save();
    expect(open().getState().session!.game.elapsed).toBe(3000);
  });

  test("a solved game is not offered again", () => {
    const { store, open } = setUp();
    store.begin(samplePuzzle);
    solve(store);
    expect(open().getState().session).toBeNull();
    expect(open().getState().records.easy?.solved).toBe(1);
  });

  test("a long game stays small", () => {
    const { store, storage } = setUp();
    store.begin(samplePuzzle);
    store.play({ type: "set-notes-mode", on: true });
    store.play({ type: "tap", cell: 2 });
    for (let i = 0; i < 600; i++) store.play({ type: "press", digit: [1, 2, 4][i % 3] });
    expect(store.getState().session!.game.undoable).toHaveLength(500);
    expect(storage.getItem(KEY)!.length).toBeLessThan(15_000);
  });
});

describe("two tabs", () => {
  const digits = (store: Store) => store.getState().session?.game.values.filter(Boolean).length;
  const write = (store: Store, cell: number) => {
    store.play({ type: "deselect" });
    store.play({ type: "tap", cell });
    store.play({ type: "press", digit: Number(SOLUTION[cell]) });
  };

  test("an old tab does not write over what a newer one has done", () => {
    const { store: old, open } = setUp();
    old.begin(samplePuzzle);
    const newer = open();
    write(newer, 2);
    write(newer, 3);
    newer.changeSettings({ showTimer: false });
    old.play({ type: "pause" });
    old.save();
    expect(digits(open())).toBe(32);
    expect(digits(old)).toBe(32);
    expect(old.getState().settings.showTimer).toBe(false);
  });

  test("a game solved in one is over in the other, and its record stays", () => {
    const { store: old, open } = setUp();
    old.begin(samplePuzzle);
    const newer = open();
    solve(newer);
    newer.save();
    old.refresh();
    old.save();
    expect(old.getState()).toMatchObject({ session: null, records: { easy: { solved: 1 } } });
    expect(newer.getState().result).not.toBeNull();
    // The one that shows the result keeps showing it.
    old.changeSettings({ showTimer: false });
    newer.refresh();
    expect(newer.getState()).toMatchObject({ result: { level: "easy" }, settings: { showTimer: false } });
    expect(newer.getState().session).not.toBeNull();
  });

  test("news that is not about the position leaves the selection and the clock alone", () => {
    const { store, open } = setUp();
    store.begin(samplePuzzle);
    const other = open();
    store.play({ type: "resume" });
    store.play({ type: "tap", cell: 2 });
    const { session } = store.getState();
    other.changeSettings({ highlightPeers: false });
    store.refresh();
    expect(store.getState().session).toBe(session);
    write(other, 3);
    store.refresh();
    expect(store.getState().session).toMatchObject({ runningSince: 1000, game: { puzzle: session!.game.puzzle } });
    expect(digits(store)).toBe(31);
  });

  test("time, tips and mistakes from another tab count, also when the board looks the same", () => {
    const { store: old, open, clock } = setUp();
    old.begin(samplePuzzle);
    old.play({ type: "resume" });
    clock.now += 60_000;
    old.play({ type: "pause" });
    const other = open();
    other.play({ type: "resume" });
    for (const type of ["ask-tip", "dismiss-tip"] as const) other.play({ type });
    other.play({ type: "tap", cell: 2 });
    other.play({ type: "press", digit: 1 });
    other.play({ type: "undo" });
    clock.now += 600_000;
    other.play({ type: "pause" });

    old.play({ type: "resume" });
    clock.now += 1000;
    old.play({ type: "pause" });
    expect(open().getState().session!.game).toMatchObject({ elapsed: 661_000, tips: 1, mistakes: 1 });
    solve(old);
    expect(old.getState().result).toMatchObject({ time: 661_000, tips: 1, mistakes: 1, isBest: false });
  });

  test("a new game started in an old tab is the one that counts", async () => {
    const { store: old, open, workshop } = setUp();
    old.begin(samplePuzzle);
    write(open(), 2);
    const started = old.startGame("hard");
    await workshop.finish();
    expect(await started).toBe(true);
    expect(open().getState().session!.game.puzzle.id).toBe("hard-1");
  });

  test("colors go along, and so does the pen", () => {
    const { store, open } = setUp();
    store.begin(samplePuzzle);
    const other = open();
    store.play({ type: "set-color-mode", on: true });
    store.play({ type: "press-color", color: 2 });
    other.play({ type: "set-color-mode", on: true });
    other.play({ type: "tap", cell: 2 });
    store.refresh();
    expect(store.getState().session).toMatchObject({ colorMode: true, color: 2 });
    expect(store.getState().session!.game.colors).toEqual(other.getState().session!.game.colors);
  });

  // Written out, because this is where players still have their progress.
  test.each(["sudoku-2", "sudoku"])("one that still saves under %s is read, but can't write over the new version's progress", (oldKey) => {
    const { storage, open } = setUp();
    const before = JSON.stringify({ version: 1, game: null, settings: { showTimer: false }, records: { easy: { solved: 3, best: 90_000 } }, stock: {} });
    storage.setItem(oldKey, before);
    const store = open();
    expect(store.getState()).toMatchObject({ mode: "classic", settings: { showTimer: false }, records: { easy: { solved: 3 } } });
    store.begin({ ...samplePuzzle, id: "new" });
    expect(storage.getItem(oldKey)).toBe(before);

    // The old tab goes on, and knows nothing of all this.
    storage.setItem(oldKey, JSON.stringify({ version: 1, game: null, settings: {}, records: {}, stock: {} }));
    for (const tab of [store, open()]) {
      tab.refresh();
      expect(tab.getState()).toMatchObject({ settings: { showTimer: false }, records: { easy: { solved: 3 } } });
      expect(tab.getState().session!.game.puzzle.id).toBe("new");
    }
  });

  test("of the old versions, the later one counts", () => {
    const { storage, open } = setUp();
    storage.setItem("sudoku-2", JSON.stringify({ version: 1, records: { easy: { solved: 9, best: null } } }));
    storage.setItem("sudoku", JSON.stringify({ version: 1, records: { easy: { solved: 8, best: null } } }));
    expect(open().getState().records.easy!.solved).toBe(9);
  });
});

describe("storage that cannot be trusted", () => {
  test.each<[string, unknown]>([
    ["not JSON", "<html>"],
    ["nothing", "null"],
    ["a number", "7"],
    ["a list", []],
    ["another version", { version: 2, game: {} }],
    ["only a version", { version: 1 }],
    ["a game without values", { version: 1, game: { puzzle: samplePuzzle } }],
    ["fields of the wrong type", { version: 1, game: "x", settings: 3, records: [], stock: "none" }],
    ["fields that are null", { version: 1, game: null, settings: null, records: null, stock: null }],
    ["wrong values inside", {
      version: 1, game: [], settings: { mistakes: "loud", cleanNotes: "yes" },
      records: { easy: { solved: "many" }, hard: 3 }, stock: { easy: { id: "x" }, medium: 4 },
    }],
  ])("%s: the app starts afresh and works", async (_, saved) => {
    const { store, workshop, open } = setUp(saved);
    expect(store.getState()).toEqual({ session: null, settings: DEFAULT_SETTINGS, mode: "classic", records: {}, making: null, result: null });
    const started = store.startGame("easy");
    await workshop.finish();
    expect(await started).toBe(true);
    solve(store);
    expect(open().getState().records.easy?.solved).toBe(1);
  });

  test("a damaged game does not take the records and settings with it", () => {
    const records = { hard: { solved: 3, best: 60_000 } };
    const settings = { ...DEFAULT_SETTINGS, highlightPeers: false };
    const { store } = setUp({ version: 1, game: { puzzle: samplePuzzle, values: [] }, settings, records, stock: {} });
    expect(store.getState()).toMatchObject({ session: null, records, settings });
  });

  test("settings that did not exist yet get their usual value", () => {
    const { store } = setUp({ version: 1, settings: { mistakes: "never" } });
    expect(store.getState().settings).toEqual({ ...DEFAULT_SETTINGS, mistakes: "never" });
  });

  test.each<[string, StoreOptions["storage"]]>([
    ["missing", null],
    ["full", { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } }],
    ["blocked", { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("SecurityError"); } }],
  ])("the game goes on when storage is %s", (_, storage) => {
    const store = new Store({ storage, makePuzzle: new Workshop().makePuzzle });
    store.begin(samplePuzzle);
    solve(store);
    expect(store.getState().result).not.toBeNull();
  });
});

describe("starting a game", () => {
  test("says which difficulty is being made, then plays it", async () => {
    const { store, workshop } = setUp();
    const started = store.startGame("hard");
    expect(store.getState().making).toBe("hard");
    await workshop.finish();
    expect(await started).toBe(true);
    expect(store.getState()).toMatchObject({ making: null, session: { game: { puzzle: { id: "hard-1" } } } });
  });

  test("a second choice replaces the first", async () => {
    const { store, workshop } = setUp();
    const first = store.startGame("master");
    const second = store.startGame("easy");
    expect(store.getState().making).toBe("easy");
    expect(await first).toBe(false);
    expect(store.getState().making).toBe("easy");
    expect(workshop.orders.map((order) => order.level)).toEqual(["easy"]);
    await workshop.finish();
    expect(await second).toBe(true);
    expect(store.getState().session!.game.puzzle.difficulty).toBe("easy");
    expect(errors).not.toHaveBeenCalled();
  });

  test("cancelling keeps the current game and is not an error", async () => {
    const { store, workshop } = setUp();
    store.begin(samplePuzzle);
    const { session } = store.getState();
    const started = store.startGame("master");
    store.cancelStart();
    expect(store.getState().making).toBeNull();
    expect(await started).toBe(false);
    expect(store.getState().session).toBe(session);
    expect(workshop.orders).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
    store.cancelStart();
  });

  test("a puzzle that arrives after cancelling is not played", async () => {
    let deliver = (_: Puzzle) => {};
    const store = new Store({ storage: null, makePuzzle: () => new Promise((resolve) => (deliver = resolve)) });
    const started = store.startGame("master");
    store.cancelStart();
    deliver(samplePuzzle);
    expect(await started).toBe(false);
    expect(store.getState().session).toBeNull();
  });

  test("a failure is reported and leaves the current game alone", async () => {
    const { store, workshop } = setUp();
    store.begin(samplePuzzle);
    const { session } = store.getState();
    const started = store.startGame("expert");
    await workshop.fail();
    expect(await started).toBe(false);
    expect(store.getState()).toMatchObject({ making: null, session });
    expect(errors).toHaveBeenCalledOnce();
  });

  test("a puzzle in stock starts at once, even while another one is being made", async () => {
    const { store, workshop } = setUp({ version: 1, stock: { easy: samplePuzzle } });
    const slow = store.startGame("master");
    const quick = store.startGame("easy");
    expect(store.getState()).toMatchObject({ making: null, session: { game: { puzzle: samplePuzzle } } });
    expect(await quick).toBe(true);
    expect(await slow).toBe(false);
    await workshop.finishAll();
    expect(store.getState().session!.game.puzzle).toEqual(samplePuzzle);
  });
});

describe("the stock", () => {
  test("is filled one difficulty at a time and saved as it goes", async () => {
    const { store, storage, workshop } = setUp();
    void store.stockUp();
    void store.stockUp();
    expect(workshop.orders).toHaveLength(1);
    await workshop.finish();
    expect(Object.keys(savedIn(storage).stock)).toEqual(["easy"]);
    await workshop.finishAll();
    expect(Object.keys(savedIn(storage).stock)).toEqual([...DIFFICULTIES]);
    expect(workshop.made).toBe(5);
  });

  test("is refilled after use, also when it is being filled at that moment", async () => {
    const { store, storage, workshop } = setUp();
    void store.stockUp();
    await workshop.finish();
    expect(workshop.orders[0].level).toBe("medium");
    await store.startGame("easy");
    expect(store.getState().session!.game.puzzle.id).toBe("easy-1");
    expect(savedIn(storage).stock).toEqual({});
    await workshop.finishAll();
    const { stock, game } = savedIn(storage);
    expect(Object.keys(stock).sort()).toEqual([...DIFFICULTIES].sort());
    const ids = [game.puzzle.id, ...Object.values<Puzzle>(stock).map(({ id }) => id)];
    expect(new Set(ids).size).toBe(6);
    expect(workshop.made).toBe(6);
  });

  test("never hands out the same puzzle twice, nor loses one", async () => {
    const { store, storage, workshop } = setUp();
    void store.stockUp();
    // The player wants the very difficulty that is being made for the stock.
    const started = store.startGame("easy");
    expect(workshop.orders.map((order) => order.level)).toEqual(["easy", "easy"]);
    await workshop.finishAll();
    await started;
    const played = store.getState().session!.game.puzzle.id;
    expect(savedIn(storage).stock.easy.id).not.toBe(played);
    expect(workshop.made).toBe(6);
    await store.startGame("easy");
    expect(store.getState().session!.game.puzzle.id).not.toBe(played);
  });

  test("gives up quietly when a puzzle cannot be made, and tries again next time", async () => {
    const { store, workshop } = setUp();
    void store.stockUp();
    await workshop.fail();
    expect(workshop.orders).toEqual([]);
    expect(errors).toHaveBeenCalledOnce();
    void store.stockUp();
    expect(workshop.orders).toHaveLength(1);
  });
});

describe("game modes", () => {
  test("the chosen one is remembered", () => {
    const { store, open } = setUp();
    expect(store.getState().mode).toBe("classic");
    store.chooseMode("knight");
    expect(store.getState().mode).toBe("knight");
    expect(open().getState().mode).toBe("knight");
    expect(setUp({ version: 1, mode: "bishop" }).store.getState().mode).toBe("classic");
  });

  test("choosing one starts to fill its stock", () => {
    const { store, workshop } = setUp();
    store.chooseMode("knight");
    expect(workshop.orders.map((order) => order.level)).toEqual(["knight-easy"]);
  });

  test("the stock is filled for the chosen one, and kept for the others", async () => {
    const { store, storage, workshop } = setUp();
    void store.stockUp();
    await workshop.finish();
    expect(workshop.orders.map((order) => order.level)).toEqual(["medium"]);
    // The puzzle being made goes into the stock. Then it is the new mode's turn.
    store.chooseMode("knight");
    expect(workshop.orders.map((order) => order.level)).toEqual(["medium"]);
    await workshop.finish();
    expect(workshop.orders.map((order) => order.level)).toEqual(["knight-easy"]);
    await workshop.finishAll();
    expect(Object.keys(savedIn(storage).stock).sort()).toEqual(["easy", "medium", ...levelsOf("knight")].sort());
  });

  test("have a stock and a record each", async () => {
    const { store, open, workshop } = setUp({
      version: 1, mode: "even", stock: { easy: samplePuzzle }, records: { easy: { solved: 4, best: 1000 } },
    });
    const started = store.startGame("even-easy");
    expect(store.getState().making).toBe("even-easy");
    await workshop.finishAll();
    expect(await started).toBe(true);
    expect(store.getState().session!.game.puzzle).toMatchObject({ mode: "even", difficulty: "easy" });
    solve(store);
    expect(store.getState().result!.level).toBe("even-easy");
    expect(open().getState().records).toEqual({ easy: { solved: 4, best: 1000 }, "even-easy": { solved: 1, best: 0 } });
  });
});

describe("results", () => {
  const playFor = (time: number, { withTip = false } = {}) => {
    const game = setUp();
    const round = (duration: number, tip: boolean) => {
      game.store.begin(samplePuzzle);
      game.store.play({ type: "resume" });
      if (tip) for (const type of ["ask-tip", "advance-tip", "advance-tip"] as const) game.store.play({ type });
      game.clock.now += duration;
      solve(game.store);
    };
    round(time, withTip);
    return { ...game, round };
  };

  test("a time counts as best when the rest was finished for the player, also with several notes in a cell", () => {
    const { store } = setUp();
    store.begin(samplePuzzle);
    store.changeSettings({ offerFinish: true });
    const { game } = store.getState().session!;
    for (const cell of CELLS.filter((cell) => !game.values[cell]).slice(10)) {
      store.play({ type: "deselect" });
      store.play({ type: "tap", cell });
      store.play({ type: "press", digit: Number(SOLUTION[cell]) });
    }
    store.play({ type: "fill-notes" });
    expect(store.getState().session!.game.notes.slice(0, 27).some((notes) => sizeOf(notes) > 1)).toBe(true);
    store.play({ type: "finish" });
    expect(store.getState().result).toMatchObject({ tips: 0, isBest: true });
  });

  test("are recorded once", () => {
    const { store } = playFor(60_000);
    expect(store.getState().result).toEqual({ level: "easy", time: 60_000, mistakes: 0, tips: 0, isBest: true });
    store.play({ type: "undo" });
    store.play({ type: "tap", cell: 2 });
    store.play({ type: "pause" });
    expect(store.getState().records).toEqual({ easy: { solved: 1, best: 60_000 } });
  });

  test("only a faster time is a new best", () => {
    const { store, round } = playFor(60_000);
    round(70_000, false);
    expect(store.getState().result!.isBest).toBe(false);
    expect(store.getState().records.easy).toEqual({ solved: 2, best: 60_000 });
    round(50_000, false);
    expect(store.getState().result!.isBest).toBe(true);
    expect(store.getState().records.easy).toEqual({ solved: 3, best: 50_000 });
  });

  test("with tips count as solved but never as best", () => {
    const { store, round } = playFor(10_000, { withTip: true });
    expect(store.getState().result).toMatchObject({ tips: 1, isBest: false });
    expect(store.getState().records.easy).toEqual({ solved: 1, best: null });
    round(60_000, false);
    expect(store.getState().records.easy).toEqual({ solved: 2, best: 60_000 });
  });

  test("count a tip that was only glanced at, also after a restart of the app", () => {
    const game = setUp();
    game.store.begin(samplePuzzle);
    for (const type of ["ask-tip", "dismiss-tip"] as const) game.store.play({ type });
    const store = game.open();
    solve(store);
    expect(store.getState().result).toMatchObject({ tips: 1, isBest: false });
  });

  test("go away when the puzzle is played again", () => {
    const { store } = playFor(60_000);
    store.play({ type: "restart" });
    expect(store.getState().result).toBeNull();
    expect(store.getState().records.easy!.solved).toBe(1);
  });
});

test("listeners hear of every change until they leave", () => {
  const { store } = setUp();
  const listener = vi.fn();
  const leave = store.subscribe(listener);
  store.play({ type: "tap", cell: 2 });
  expect(listener).not.toHaveBeenCalled();
  store.begin(samplePuzzle);
  store.play({ type: "tap", cell: 2 });
  expect(listener).toHaveBeenCalledTimes(2);
  leave();
  store.play({ type: "tap", cell: 2 });
  expect(listener).toHaveBeenCalledTimes(2);
});

describe("the puzzle worker", () => {
  class FakeWorker {
    static last: FakeWorker;
    onmessage?: (event: { data: Puzzle }) => void;
    onerror?: (event: { message: string }) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      FakeWorker.last = this;
    }
  }
  beforeEach(() => void vi.stubGlobal("Worker", FakeWorker));

  test("delivers a puzzle and is then stopped", async () => {
    const promise = makePuzzle("hard", new AbortController().signal);
    expect(FakeWorker.last.postMessage).toHaveBeenCalledWith("hard");
    FakeWorker.last.onmessage!({ data: samplePuzzle });
    expect(await promise).toBe(samplePuzzle);
    expect(FakeWorker.last.terminate).toHaveBeenCalledOnce();
  });

  test("is stopped when the player cancels", async () => {
    const controller = new AbortController();
    const promise = makePuzzle("hard", controller.signal);
    controller.abort();
    await expect(promise).rejects.toBe(controller.signal.reason);
    expect(FakeWorker.last.terminate).toHaveBeenCalledOnce();
    await expect(makePuzzle("hard", controller.signal)).rejects.toBe(controller.signal.reason);
  });

  test("passes on a failure", async () => {
    const promise = makePuzzle("hard", new AbortController().signal);
    FakeWorker.last.onerror!({ message: "Out of memory" });
    await expect(promise).rejects.toThrow("Out of memory");
    expect(FakeWorker.last.terminate).toHaveBeenCalledOnce();
  });
});
