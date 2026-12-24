import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent, TouchEvent } from "react";

/** How long a finger must rest to hold something instead of tapping it, in milliseconds. */
export const LONG_PRESS = 400;
/** How far, in pixels, a finger may roll over the edge of a key and still press it. */
const SLIP = 12;

/** Presses the key that is still down, if any. */
let pressNow: (() => void) | null = null;
/** Fast thumbs overlap. Calling this before the next finger does something keeps their taps in order. */
export const settlePress = () => pressNow?.();
/** For something else than a key that waits for its finger to lift: the next finger settles it, too. */
export const awaitLift = (tap: () => void) => void (pressNow = tap);

/** Screen readers and keyboards click without touching first. This tells their clicks from the one after a touch. */
export function useLoneClick() {
  const lastTouch = useRef(-Infinity);
  const isLoneClick = (event: MouseEvent | TouchEvent) => event.timeStamp - lastTouch.current > 500;
  return {
    noteTouch: (event: PointerEvent) => void (lastTouch.current = event.timeStamp),
    /** For the end of a touch that has been dealt with: by the time of its click, something else may be under the finger. */
    stopClick: (event: TouchEvent) => {
      if (event.cancelable && !isLoneClick(event)) event.preventDefault();
    },
    isLoneClick,
  };
}

/** A key that can be tapped and, with `onHold`, held. Unlike clicks, this also works while another finger is down. */
export function usePress(onPress: () => void, onHold?: () => void) {
  const [isDown, setIsDown] = useState(false);
  const timer = useRef<number>(undefined);
  const press = useRef<(() => void) | null>(null);
  const { noteTouch, stopClick, isLoneClick } = useLoneClick();

  const letGo = () => {
    window.clearTimeout(timer.current);
    if (pressNow === press.current) pressNow = null;
    press.current = null;
    setIsDown(false);
  };
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      if (pressNow === press.current) pressNow = null;
    },
    [],
  );
  return {
    isDown,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return;
        settlePress();
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsDown(true);
        pressNow = press.current = () => {
          letGo();
          onPress();
        };
        if (!onHold) return;
        timer.current = window.setTimeout(() => {
          letGo();
          onHold();
        }, LONG_PRESS);
      },
      onPointerMove: (event: PointerEvent) => {
        if (press.current && !isOver(event)) letGo();
      },
      onPointerUp: (event: PointerEvent) => {
        noteTouch(event);
        press.current?.();
      },
      onPointerCancel: letGo,
      onTouchEnd: stopClick,
      onClick: (event: MouseEvent) => {
        if (isLoneClick(event)) onPress();
      },
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
    },
  };
}

function isOver({ currentTarget, clientX, clientY }: PointerEvent) {
  const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
  return clientX >= left - SLIP && clientX <= right + SLIP && clientY >= top - SLIP && clientY <= bottom + SLIP;
}
