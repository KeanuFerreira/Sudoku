import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { TECHNIQUES } from "../../engine/difficulty";
import { DIGITS } from "../../engine/grid";
import type { Case } from "../../engine/learn/explain/stage";
import { isSolved } from "../../game/game";
import { hasMix, isInMix, nextLesson, progressIn } from "../../game/learning";
import type { Course, LearningState } from "../../game/learning";
import { inputOf, isDone, isLastStage, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { Chevron } from "../guide/GuideBar";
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
  const state = useLearning((state) => state);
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
  const { technique } = study.exercise;
  const { found } = progressIn(state, technique);
  const { mark, text, reply } = sayingOf(study);
  const picture = useMemo(() => pictureOf(study), [study]);
  const hint = isDone(study) ? (course === "mix" ? null : progressText(study, found, state.isNews, isInMix(state, technique))) : hintOf(study);
  const cases = isDone(study) || study.counter ? [] : stageOf(study)?.cases ?? [];
  return (
    <main className="lesson">
      <div className="lesson-frame">
        <div className="lesson-layout">
          <LessonHeader study={study} found={found} course={course} />
          <LessonBoard study={study} picture={picture} />
          <div className="lesson-panel">
            <div className="lesson-words">
              <div aria-live="polite">
                <p>{mark && <><mark>{mark}</mark>{" "}</>}{text}</p>
                {reply && <p className="lesson-reply">{reply.mark && <><mark>{reply.mark}</mark>{" "}</>}{reply.text}</p>}
              </div>
              <p className="visually-hidden">{describePicture(picture)}</p>
              {hint && <p className="lesson-hint">{hint}</p>}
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
          : course !== "mix" && <ProgressBoxes found={found} />}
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
function Keys({ study: { held, exercise: { board } } }: { study: Study }) {
  return (
    <div className="lesson-keys" role="group" aria-label="Digits">
      {DIGITS.map((digit) => {
        const left = 9 - board.values.filter((value) => value === digit).length;
        return (
          <button
            key={digit}
            type="button"
            className="lesson-key"
            aria-label={`${digit}, ${left ? `${left} left` : "done"}`}
            aria-pressed={held === digit}
            disabled={!left}
            onClick={() => learning.act({ type: "press", digit })}
          >
            <span className="lesson-key-digit">{digit}</span>
            <span className="lesson-key-label">{left || "done"}</span>
          </button>
        );
      })}
    </div>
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
    const next = state.isNews && course !== "mix" ? nextLesson(state) : null;
    if (!next) return [act("See why", "review"), another];
    return [
      { ...another, label: "One more", isMain: false },
      { label: `Next: ${TECHNIQUES[next].name}`, isMain: true, run: () => navigate({ page: "lesson", course: next }) },
    ];
  }
  const isLast = isLastStage(study);
  const back = act("Back", "back", { isOff: stage === 1 });
  if (mode === "review") return [back, isLast ? { ...another, label: "Next one" } : act("Next", "next", { isMain: true })];
  if (inputOf(study) === "search") return [back, act("Show me", "next")];
  if (mode === "led") return [back, isLast ? act("Show me", "show") : act("Next", "next", { isMain: true })];
  const tip = isLast ? act("Show me", "show") : act("Tip", "next");
  const canAsk = verdict?.kind === "wrong" && isNamed && inputOf(study) === "digits";
  return canAsk ? [tip, act("See why", "ask-why", { isMain: true })] : [tip];
}

/** How long the buttons rest after an answer. Otherwise a second tap on "Show me" would skip what it shows. */
const REST = 500;

function Actions(props: LessonProps) {
  const isOpen = inputOf(props.study) !== null;
  const wasOpen = useRef(isOpen);
  const restsUntil = useRef(0);
  const last = useRef<HTMLButtonElement>(null);
  const actions = actionsFor(props).map((action) => ({ ...action, run: () => Date.now() > restsUntil.current && action.run() }));
  // Asked before the board closes, as a cell that can't be tapped any more loses the keyboard focus at once.
  const isFocusAbove = !!document.activeElement?.closest(".lesson-board, .lesson-keys, .lesson-cases");
  useLessonKeys(actions.find(({ isMain }) => isMain)?.run);
  useLayoutEffect(() => {
    const isAnswered = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!isAnswered) return;
    restsUntil.current = Date.now() + REST;
    if (isFocusAbove) last.current!.focus({ preventScroll: true });
  }, [isOpen]);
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
