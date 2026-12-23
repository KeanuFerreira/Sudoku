import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";

const LONG_PRESS = 400;

/** Screen readers and keyboards click without touching first. This tells their clicks from the one after a touch. */
export function useLoneClick() {
  const lastTouch = useRef(-Infinity);
  return {
    noteTouch: (event: PointerEvent) => void (lastTouch.current = event.timeStamp),
    isLoneClick: (event: MouseEvent) => event.timeStamp - lastTouch.current > 500,
  };
}

/** A key that can be tapped or held. Sliding off it cancels both. */
export function usePress(onPress: (isLong: boolean) => void) {
  const [isDown, setIsDown] = useState(false);
  const timer = useRef<number>(undefined);
  const { noteTouch, isLoneClick } = useLoneClick();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const letGo = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setIsDown(false);
  };
  return {
    isDown,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return;
        letGo();
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsDown(true);
        timer.current = window.setTimeout(() => {
          letGo();
          onPress(true);
        }, LONG_PRESS);
      },
      onPointerMove: (event: PointerEvent) => {
        if (timer.current !== undefined && !isInside(event)) letGo();
      },
      onPointerUp: (event: PointerEvent) => {
        noteTouch(event);
        if (timer.current === undefined) return;
        letGo();
        onPress(false);
      },
      onPointerCancel: letGo,
      onClick: (event: MouseEvent) => {
        if (isLoneClick(event)) onPress(false);
      },
      onContextMenu: (event: MouseEvent) => event.preventDefault(),
    },
  };
}

function isInside({ currentTarget, clientX, clientY }: PointerEvent) {
  const { left, right, top, bottom } = currentTarget.getBoundingClientRect();
  return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
}
