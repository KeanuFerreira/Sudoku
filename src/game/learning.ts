import { ADVANCED, BASICS, isLesson, LESSONS } from "../engine/learn/chapters";
import type { Lesson } from "../engine/learn/chapters";
import { exerciseFor, isLedAt } from "../engine/learn/exercise";
import { randomFrom } from "../engine/learn/redraw";
import { isRecord } from "./game";
import { isDone, isOver, isOwnFind, newStudy, reduceStudy } from "./study";
import type { Study, StudyAction } from "./study";

/** How far the player is with a technique. */
export interface Progress {
  /** How many exercises are done, those that lead through a rule of the technique included. */
  seen: number;
  /** How many of them the player has solved alone, up to the goal. */
  found: number;
}
/** So many finds without help make a technique learned. */
export const GOAL = 3;

/** One technique, or a mix of all that are learned. */
export type Course = Lesson | "mix";

/** What the player has learned. This is what gets saved. */
export interface Learned {
  readonly progress: Readonly<Partial<Record<Lesson, Progress>>>;
  /** The technique of the last lesson, to go on with. */
  readonly last: Lesson | null;
}

export interface LearningState extends Learned {
  /** The exercise on screen, and the course it belongs to. */
  study: Study | null;
  course: Course | null;
  /** Whether the exercise on screen was the last one it took to learn its technique. */
  isNews: boolean;
}

const NEW: Progress = { seen: 0, found: 0 };
export const progressIn = ({ progress }: Learned, technique: Lesson) => progress[technique] ?? NEW;
export const isLearned = (learned: Learned, technique: Lesson) => progressIn(learned, technique).found >= GOAL;

/** The last technique until it is learned, then the next one that isn't. The basics are only next for a player who is at them. */
export function nextLesson(learned: Learned): Lesson | null {
  const { last } = learned;
  const order = last && BASICS.includes(last) ? LESSONS : ADVANCED;
  const start = last ? order.indexOf(last) : 0;
  return [...order.slice(start), ...order.slice(0, start)].find((lesson) => !isLearned(learned, lesson)) ?? null;
}

/** BUG+1 stays out of the mix. Its boards always have an XY-Chain too, which the player may not know yet. */
const mixIn = (learned: Learned) => LESSONS.filter((lesson) => isLearned(learned, lesson) && lesson !== "bug-plus-one");
/** A mix only asks something as long as there is more than one thing it could be. */
export const hasMix = (learned: Learned) => mixIn(learned).length > 1;
export const isInMix = (learned: Learned, technique: Lesson) => hasMix(learned) && mixIn(learned).includes(technique);

export const LEARNING_KEY = "sudoku-learn";

/** What the player has learned, and the exercise on screen. Saved apart from the game. Works with `useSyncExternalStore`. */
export class Learning {
  private state: LearningState;
  /** What the storage held when this page last read or wrote it. */
  private known: string | null = null;
  /** The position on screen. */
  private position: { technique: Lesson; index: number } | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> | null) {
    this.state = { ...this.load(), study: null, course: null, isNews: false };
  }

  readonly getState = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Starts a course, or goes on with the exercise that is still open there. */
  readonly open = (course: Course) => {
    const { study } = this.state;
    if (course !== this.state.course || !study || isOver(study)) this.openNext(course);
  };

  /** The next exercise of a course. */
  readonly openNext = (course = this.state.course) => {
    if (!course) return;
    this.refresh();
    const technique = course === "mix" ? this.pick() : course;
    if (!technique) return;
    const { seen } = progressIn(this.state, technique);
    // A mix explains nothing, and only the boards for practice have just one thing to find.
    const index = seen + Number(course === "mix" && isLedAt(technique, seen));
    this.position = { technique, index };
    const exercise = exerciseFor(technique, index);
    const mode = isLedAt(technique, index) ? "led" : "alone";
    this.set({ course, study: newStudy(exercise, { mode, isNamed: course !== "mix" }), isNews: false });
  };

  readonly act = (action: StudyAction) => {
    const { study } = this.state;
    if (!study) return;
    const next = reduceStudy(study, action);
    if (next === study) return;
    this.set({ study: next });
    if (isDone(next) && !isDone(study)) this.record(next);
  };

  /** One of the learned techniques, in no order that the player could see through, but the same one after a reload. */
  private pick() {
    const learned = mixIn(this.state);
    const done = learned.reduce((sum, technique) => sum + progressIn(this.state, technique).seen, 0);
    return learned[Math.floor(randomFrom(done)() * learned.length)];
  }

  private record(study: Study) {
    this.refresh();
    const { technique, index } = this.position!;
    const { seen, found } = progressIn(this.state, technique);
    // Another tab may be further on.
    const next: Progress = { seen: Math.max(seen, index + 1), found: Math.min(GOAL, found + Number(isOwnFind(study))) };
    this.set({
      progress: { ...this.state.progress, [technique]: next },
      last: this.state.course === "mix" ? this.state.last : technique,
      isNews: next.found === GOAL && found < GOAL,
    });
    this.save();
  }

  private set(changes: Partial<LearningState>) {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }

  // Saving

  private save() {
    const { progress, last } = this.state;
    const text = JSON.stringify({ version: 1, progress, last });
    try {
      this.storage?.setItem(LEARNING_KEY, text);
      this.known = text;
    } catch {
      // Storage is full or blocked. Learning goes on; it just won't be remembered.
    }
  }

  /** Takes over what another tab has saved. */
  readonly refresh = () => {
    const text = this.read();
    if (text !== null && text !== this.known) this.set(this.load());
  };

  private read() {
    try {
      return this.storage?.getItem(LEARNING_KEY) ?? null;
    } catch {
      return null;
    }
  }

  /** Other pages on the same address share the storage, so what is in there can be anything. */
  private load(): Learned {
    this.known = this.read();
    const { progress: saved, last } = parse(this.known);
    const progress: Partial<Record<Lesson, Progress>> = {};
    for (const lesson of LESSONS) {
      const { seen, found } = recordOr(recordOr(saved)[lesson]);
      if (isWhole(seen) && isWhole(found)) progress[lesson] = { seen, found: Math.min(GOAL, found) };
    }
    return { progress, last: isLesson(last) ? last : null };
  }
}

const isWhole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

const recordOr = (value: unknown): Record<string, unknown> => (isRecord(value) ? value : {});

function parse(text: string | null): Record<string, unknown> {
  try {
    const saved = recordOr(JSON.parse(text ?? "null"));
    return saved.version === 1 ? saved : {};
  } catch {
    return {};
  }
}
