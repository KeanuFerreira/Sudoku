import { ADVANCED, BASICS, isLesson, LESSONS } from "../engine/learn/chapters";
import type { Lesson } from "../engine/learn/chapters";
import { exerciseFor, isLedAt, rulesOf } from "../engine/learn/exercise";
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
/** So many finds without help make a technique learned. The last one counts only in the mix, where nothing gives the name away. */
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
  /** Whether the exercise on screen was the last one that its lesson, or the mix, had to ask for the technique. */
  isNews: boolean;
  /** Whether a walkthrough has just begun, so that a player who knows the technique may leave it out. */
  canSkip: boolean;
}

const NEW: Progress = { seen: 0, found: 0 };
export const progressIn = ({ progress }: Learned, technique: Lesson) => progress[technique] ?? NEW;
export const isLearned = (learned: Learned, technique: Lesson) => progressIn(learned, technique).found >= GOAL;

/** BUG+1 stays out of the mix. Its boards always have an XY-Chain too, which the player may not know yet. */
const canBeMixed = (technique: Lesson) => technique !== "bug-plus-one";
/** How many finds count in the lesson itself. */
export const goalIn = (technique: Lesson) => (canBeMixed(technique) ? GOAL - 1 : GOAL);
/** Whether the lesson has done its part: each rule is explained and practiced, and the player has found the technique alone. */
export function isReady(learned: Learned, technique: Lesson) {
  const { seen, found } = progressIn(learned, technique);
  return found >= goalIn(technique) && seen >= 2 * rulesOf(technique);
}

export const mixIn = (learned: Learned) => LESSONS.filter((lesson) => isReady(learned, lesson) && canBeMixed(lesson));
/** A mix only asks something as long as there is more than one thing it could be. */
export const hasMix = (learned: Learned) => mixIn(learned).length > 1;

/** The last lesson until it is ready, then the first one that isn't. The basics are only next for a player who is at them. */
export function nextLesson(learned: Learned): Lesson | null {
  const { last } = learned;
  if (last && !isReady(learned, last)) return last;
  return (last && BASICS.includes(last) ? LESSONS : ADVANCED).find((lesson) => !isReady(learned, lesson)) ?? null;
}

/** Where to go on. A lesson that has begun comes first, then the mix as long as a technique waits there, then a new lesson. */
export function nextCourse(learned: Learned): Course | null {
  const { last } = learned;
  if (last && !isReady(learned, last)) return last;
  const mix = hasMix(learned) ? "mix" as const : null;
  const isWaiting = mixIn(learned).some((technique) => !isLearned(learned, technique));
  return (isWaiting ? mix : null) ?? nextLesson(learned) ?? mix;
}

export const LEARNING_KEY = "sudoku-learn";

/** What the player has learned, and the exercise on screen. Saved apart from the game. Works with `useSyncExternalStore`. */
export class Learning {
  private state: LearningState;
  /** What the storage held when this page last read or wrote it. */
  private known: string | null = null;
  /** The position on screen. */
  private position: { technique: Lesson; index: number } | null = null;
  /** The latest position of each technique that the player has seen together with its name. */
  private readonly named = new Map<Lesson, number>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> | null) {
    this.state = { ...this.load(), study: null, course: null, isNews: false, canSkip: false };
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
    if (this.state.study?.isNamed) this.named.set(this.position!.technique, this.position!.index);
    const { seen } = progressIn(this.state, technique);
    // A mix gives no names away, so it passes over a board that has just been on screen with its name.
    const index = course === "mix" ? Math.max(seen, (this.named.get(technique) ?? -1) + 1) : seen;
    this.position = { technique, index };
    const exercise = exerciseFor(technique, index);
    const canSkip = isLedAt(technique, index);
    this.set({ course, study: newStudy(exercise, { mode: canSkip ? "led" : "alone", isNamed: course !== "mix" }), isNews: false, canSkip });
  };

  /** Leaves a walkthrough out. */
  readonly skip = () => {
    const { study, canSkip } = this.state;
    if (!study || !canSkip) return;
    this.record(study);
    this.openNext();
  };

  readonly act = (action: StudyAction) => {
    const { study } = this.state;
    if (!study) return;
    const next = reduceStudy(study, action);
    if (next === study) return;
    this.set({ study: next, canSkip: false });
    if (isDone(next) && !isDone(study)) this.record(next);
  };

  /**
   * One of the techniques in the mix, in no order that the player could see through, but the same one after a reload.
   * A third of the boards go to those that still wait for their last find, so that none waits for long.
   */
  private pick() {
    const all = mixIn(this.state);
    const waiting = all.filter((technique) => !isLearned(this.state, technique));
    const random = randomFrom(all.reduce((sum, technique) => sum + progressIn(this.state, technique).seen, 0));
    const some = waiting.length && random() < 1 / 3 ? waiting : all;
    return some[Math.floor(random() * some.length)];
  }

  private record(study: Study) {
    this.refresh();
    const { technique, index } = this.position!;
    const before = this.state;
    const isMix = before.course === "mix";
    const { seen, found } = progressIn(before, technique);
    const most = Math.max(found, isMix ? GOAL : goalIn(technique));
    // Another tab may be further on.
    const next: Progress = { seen: Math.max(seen, index + 1), found: Math.min(most, found + Number(isOwnFind(study))) };
    const progress = { ...before.progress, [technique]: next };
    const last = isMix ? before.last : technique;
    const hasMadeIt = isMix ? isLearned : isReady;
    this.set({ progress, last, isNews: !hasMadeIt(before, technique) && hasMadeIt({ progress, last }, technique) });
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
