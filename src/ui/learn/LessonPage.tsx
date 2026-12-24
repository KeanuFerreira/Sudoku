import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { TECHNIQUES } from "../../engine/difficulty";
import { DIGITS } from "../../engine/grid";
import type { Digit } from "../../engine/grid";
import type { Case } from "../../engine/learn/explain/stage";
import { isSolved } from "../../game/game";
import { hasMix, nextCourse, progressIn } from "../../game/learning";
import type { Course, LearningState } from "../../game/learning";
import { inputOf, isDone, isLastStage, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { Chevron } from "../guide/GuideBar";
import { usePress } from "../play/usePress";
import { cameFromGame, hrefFor, navigate } from "../router";
import { useApp } from "../store";
import "./learn.css";
import { learning, useLearning } from "./learning";
import { LessonBoard } from "./LessonBoard";
import { pictureOf } from "./picture";
import { ProgressBoxes } from "./ProgressBoxes";
import { useLessonKeys } from "./useLessonKeys";
import { describePicture, hintOf, progressText, sayingOf } from "./words";

/** One technique, or a mix of those that are learned: first a walkthrough, then one position after the other. */
export function LessonPage({ course }: { course: Course }) {
  const state = useLearning();
  useLayoutEffect(() => {
    if (course === "mix" && !hasMix(learning.getState())) navigate({ page: "learn" }, { replace: true });
    else learning.open(course);
  }, [course]);
  return state.study && state.course === course ? <LessonScreen study={state.study} state={state} course={course} /> : null;
}

interface LessonProps {
  study: Study;
  state: LearningState;
  course: Course;
}

function LessonScreen({ study, state, course }: LessonProps) {
  const { verdict, exercise: { technique } } = study;
  const { found } = progressIn(state, technique);
  const { mark, text, reply } = sayingOf(study);
  const picture = useMemo(() => pictureOf(study), [study]);
  const hint = isDone(study) ? progressText(study, state) : hintOf(study, state);
  const cases = isDone(study) || study.counter ? [] : stageOf(study)?.cases ?? [];
  const words = useRef<HTMLDivElement>(null);
  // Large text can take more room than there is. What is new comes into view then.
  useLayoutEffect(() => void (words.current!.scrollTop = reply ? words.current!.scrollHeight : 0), [text, reply?.text]);
  return (
    <main className="lesson">
      <div className="lesson-frame">
        <div className="lesson-layout">
          <LessonHeader study={study} found={found} course={course} />
          <LessonBoard study={study} picture={picture} />
          <div className="lesson-panel">
            <div ref={words} className="lesson-words">
              {/* The keys make the same words count as new for another cell. Otherwise a second wrong tap would be silent. */}
              <div aria-live="polite">
                <p key={verdict?.kind === "wrong" ? verdict.note.cell : "text"}>{mark && <><mark>{mark}</mark>{" "}</>}{text}</p>
                {reply && (
                  <p key={verdict?.kind === "not-it" ? verdict.objection.cells.join() : "reply"} className="lesson-reply">
                    {reply.mark && <><mark>{reply.mark}</mark>{" "}</>}{reply.text}
                  </p>
                )}
                {hint && <p className="lesson-hint">{hint}</p>}
              </div>
              <p className="visually-hidden" aria-live="polite">
                {describePicture(study, picture).map(([name, places]) => <span key={name}>{name}: {places}. </span>)}
              </p>
            </div>
            {cases.length > 0 && <Cases cases={cases} index={study.case} />}
            {inputOf(study) === "digits" && <Keys study={study} />}
            <Actions study={study} state={state} course={course} />
          </div>
        </div>
      </div>
    </main>
  );
}

function LessonHeader({ study, found, course }: { study: Study; found: number; course: Course }) {
  const { mode, stage, isNamed, exercise: { technique, explanation: { stages } } } = study;
  const hasGame = useApp(({ session }) => session !== null && !isSolved(session.game));
  const heading = useRef<HTMLHeadingElement>(null);
  // Coming from another lesson, the link that had the focus is gone.
  useEffect(() => heading.current!.focus({ preventScroll: true }), []);
  return (
    <header className="lesson-header">
      <a className="lesson-back" href={hrefFor({ page: "learn" })} aria-label="All lessons"><Chevron direction="left" /></a>
      <div className="lesson-heading">
        <h1 ref={heading} tabIndex={-1}>{isNamed ? TECHNIQUES[technique].name : "Mixed practice"}</h1>
        {mode === "led" && !isDone(study)
          ? <span className="lesson-place">{stage} of {stages.length + 1}</span>
          : (course !== "mix" || isDone(study)) && <ProgressBoxes found={found} />}
      </div>
      {hasGame && cameFromGame() && <a className="lesson-to-game" href={hrefFor({ page: "play" })} aria-label="Back to your game">Game</a>}
    </header>
  );
}

const flipTo = (index: number) => learning.act({ type: "choose-case", index });

/** Switches between the cases on the board. Pressing the same one again flips to the next, so that a thumb can stay in place. */
function Cases({ cases, index }: { cases: readonly Case[]; index: number }) {
  const next = (index + 1) % cases.length;
  if (cases.length > 3) {
    return (
      <button type="button" className="lesson-cases is-many" onClick={() => flipTo(next)}>
        Another way <span>{index + 1} of {cases.length}</span>
      </button>
    );
  }
  return (
    <div className="lesson-cases" role="group" aria-label="Cases">
      {cases.map(({ name }, i) => (
        <button key={name} type="button" aria-pressed={i === index} onClick={() => flipTo(i === index ? next : i)}>{name}</button>
      ))}
    </div>
  );
}

/** Like the keys of a game, with how many of each digit are left. Those with many are the place to start looking. */
const Keys = ({ study: { held, exercise: { board } } }: { study: Study }) => (
  <div className="lesson-keys" role="group" aria-label="Digits">
    {DIGITS.map((digit) => (
      <DigitKey key={digit} digit={digit} left={9 - board.values.filter((value) => value === digit).length} isHeld={held === digit} />
    ))}
  </div>
);

function DigitKey({ digit, left, isHeld }: { digit: Digit; left: number; isHeld: boolean }) {
  const { isDown, handlers } = usePress(() => learning.act({ type: "press", digit }));
  return (
    <button
      type="button" className={`lesson-key${isDown ? " is-down" : ""}`} disabled={!left}
      aria-label={`${digit}, ${left ? `${left} left` : "done"}`} aria-pressed={isHeld} {...handlers}
    >
      <span className="lesson-key-digit">{digit}</span>
      <span className="lesson-key-label">{left || "done"}</span>
    </button>
  );
}

interface Action {
  label: string;
  isMain?: boolean;
  isOff?: boolean;
  run: () => void;
}

/** What the player can do next, at most two things. */
function actionsFor({ study, state, course }: LessonProps): Action[] {
  const { mode, stage, isNamed, counter, verdict } = study;
  const act = (label: string, type: "next" | "back" | "ask-why" | "resume" | "show" | "review", rest: Partial<Action> = {}): Action =>
    ({ label, run: () => learning.act({ type }), ...rest });
  if (counter) return [act("Back to it", "resume", { isMain: true })];

  const another: Action = { label: mode === "led" ? "Practice" : "Next one", isMain: true, run: () => learning.openNext() };
  if (isDone(study)) {
    const next = state.isNews ? nextCourse(state) : null;
    if (!next || next === course) return [act("See why", "review"), another];
    return [
      { ...another, label: "One more", isMain: false },
      { label: next === "mix" ? "Mixed practice" : `Next: ${TECHNIQUES[next].name}`, isMain: true, run: () => navigate({ page: "lesson", course: next }) },
    ];
  }
  const isLast = isLastStage(study);
  const back = state.canSkip
    ? { label: progressIn(state, study.exercise.technique).seen ? "I know this rule" : "I know this one", run: learning.skip }
    : act("Back", "back", { isOff: stage === 1 });
  if (mode === "review") return [back, isLast ? { ...another, label: "Next one" } : act("Next", "next", { isMain: true })];
  if (inputOf(study) === "search") return [back, act("Show me", "next")];
  if (mode === "led") return [back, isLast ? act("Show me", "show") : act("Next", "next", { isMain: true })];
  const tip = isLast ? act("Show me", "show") : act("Tip", "next");
  const canAsk = verdict?.kind === "wrong" && isNamed && inputOf(study) === "digits";
  return canAsk ? [tip, act("See why", "ask-why")] : [tip];
}

/** How long the buttons rest after a press, an answer or a new page. Otherwise a double tap would also press what comes in its place. */
const REST = 400;
let restsUntil = 0;

function Actions(props: LessonProps) {
  const isOpen = inputOf(props.study) !== null;
  const last = useRef<HTMLButtonElement>(null);
  const actions = actionsFor(props).map((action) => ({
    ...action,
    run: () => {
      if (Date.now() < restsUntil) return;
      restsUntil = Date.now() + REST;
      action.run();
    },
  }));
  useLessonKeys(actions.find(({ isMain }) => isMain)?.run);
  useLayoutEffect(() => void (restsUntil = Date.now() + REST), [isOpen]);
  // What goes away or can't be used any more takes the keyboard focus with it, so this looks at it before that happens.
  const focused = document.activeElement;
  useLayoutEffect(() => {
    const isLost = focused && (!focused.isConnected || focused.matches(":disabled, .lesson-board:not(.is-open) *"));
    if (isLost) last.current!.focus({ preventScroll: true });
  });
  return (
    <div className="lesson-actions">
      {actions.map(({ label, isMain, isOff, run }, i) => (
        // Counted from the end, the button that leads on stays the same one, and so keeps the focus.
        <button
          key={actions.length - i}
          ref={i === actions.length - 1 ? last : undefined}
          type="button"
          className={`lesson-button${isMain ? " is-main" : ""}`}
          disabled={isOff}
          onClick={run}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
