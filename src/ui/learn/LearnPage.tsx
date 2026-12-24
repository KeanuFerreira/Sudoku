import { useEffect } from "react";
import { TECHNIQUES } from "../../engine/difficulty";
import { ADVANCED, BASICS, CHAPTERS } from "../../engine/learn/chapters";
import type { Lesson } from "../../engine/learn/chapters";
import { GOAL, hasMix, isLearned, isReady, nextCourse, nextLesson, progressIn } from "../../game/learning";
import type { LearningState } from "../../game/learning";
import { TECHNIQUE_TEXTS } from "../guide/content";
import { Chevron, GuideBar } from "../guide/GuideBar";
import "../guide/guide.css";
import { hrefFor, previousRoute } from "../router";
import "./learn.css";
import { useLearning } from "./learning";
import { ProgressBoxes } from "./ProgressBoxes";

export function LearnPage() {
  const state = useLearning();
  const next = nextLesson(state);
  const isMixFirst = nextCourse(state) === "mix";
  useEffect(returnToLastLesson, []);
  const mix = hasMix(state) && (
    <a className="learn-card" href={hrefFor({ page: "lesson", course: "mix" })}>
      <span>
        <strong>Mixed practice</strong>
        <span>Each board hides one of the techniques you have learned. Nothing tells you which.</span>
      </span>
      <span className={`learn-start${isMixFirst ? "" : " is-quiet"}`}>Start</span>
    </a>
  );
  return (
    <main className="guide">
      <GuideBar backTo="home" />
      <h1 className="guide-title">Learn</h1>
      <p className="learn-intro">
        {ADVANCED.every((lesson) => isLearned(state, lesson))
          ? "You have learned every advanced technique. Mixed practice keeps them fresh."
          : "See how a technique works, then find it yourself."}
      </p>
      <div className="learn-now">
        {isMixFirst && mix}
        {next && <NextLesson lesson={next} state={state} isMain={!isMixFirst} />}
        {!isMixFirst && mix}
      </div>
      <div className="learn-chapters">
        {CHAPTERS.map(({ name, note, lessons }) => (
          <section key={name} className="learn-chapter">
            <h2>{name}</h2>
            {note && <p>{note}</p>}
            <Lessons lessons={lessons} state={state} />
          </section>
        ))}
      </div>
      <details className="learn-basics" open={isBackFromBasics()}>
        <summary>
          <h2>The basics</h2>
          <span>Pointing and claiming digits, pairs and triples. In a game, look for these first.</span>
          <Chevron direction="right" />
        </summary>
        <Lessons lessons={BASICS} state={state} />
      </details>
      {!hasMix(state) && (
        <p className="learn-later">
          After two lessons{isReady(state, "bug-plus-one") && " besides BUG+1"}, you can practice them mixed, without being told which
          one it is.
        </p>
      )}
    </main>
  );
}

const Lessons = ({ lessons, state }: { lessons: readonly Lesson[]; state: LearningState }) => (
  <ul className="guide-list">
    {lessons.map((lesson) => (
      <li key={lesson}>
        <a className="learn-row" href={hrefFor({ page: "lesson", course: lesson })}>
          {TECHNIQUES[lesson].name}
          <ProgressBoxes found={progressIn(state, lesson).found} />
        </a>
      </li>
    ))}
  </ul>
);

function NextLesson({ lesson, state, isMain }: { lesson: Lesson; state: LearningState; isMain: boolean }) {
  const { seen, found } = progressIn(state, lesson);
  return (
    <a className="learn-card" href={hrefFor({ page: "lesson", course: lesson })}>
      <span>
        <strong>{TECHNIQUES[lesson].name}</strong>
        <span>{seen ? `${found} of ${GOAL} found without help` : TECHNIQUE_TEXTS[lesson].summary}</span>
      </span>
      <span className={`learn-start${isMain ? "" : " is-quiet"}`}>{seen ? "Go on" : "Start"}</span>
    </a>
  );
}

function isBackFromBasics() {
  const last = previousRoute();
  return last?.page === "lesson" && last.course !== "mix" && BASICS.includes(last.course);
}

/** Keeps the player's place in the list after a lesson. */
function returnToLastLesson() {
  const last = previousRoute();
  if (last?.page !== "lesson") return;
  // The app scrolls each new page to the top in an effect that runs after this one.
  queueMicrotask(() => {
    const link = document.querySelector<HTMLElement>(`.guide li a[href="${hrefFor(last)}"], .learn-card[href="${hrefFor(last)}"]`);
    link?.scrollIntoView({ block: "center" });
    link?.focus({ preventScroll: true });
  });
}
