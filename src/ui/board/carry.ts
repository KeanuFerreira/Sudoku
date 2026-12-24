import type { MouseEvent } from "react";

/** The board of the page before and its place there, while the player takes it along to the next page. */
let before: { board: HTMLElement; place: DOMRect } | null = null;

const findBoard = () => document.querySelector<HTMLElement>(".home-picture > .board, .play-board");

/**
 * For a click on a link between the home page and the game. The browser's own buttons and gestures leave the board alone,
 * because some browsers animate those themselves.
 */
export function pickUpBoard({ metaKey, ctrlKey, shiftKey, altKey }: MouseEvent) {
  // With one of these keys the link opens somewhere else, and this page stays.
  if (metaKey || ctrlKey || shiftKey || altKey) return;
  const board = findBoard()!;
  before = { board, place: board.getBoundingClientRect() };
}

/**
 * Lets the board grow out of its small picture on the home page, or shrink back into it, while the rest of the page fades
 * in. The new page can be used from the start, so nobody has to wait before they can play on.
 */
export function putDownBoard() {
  const old = before;
  const board = findBoard();
  before = null;
  if (!old || !board || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // The large board moves both ways. The lines of the small one would look clumsy at that size.
  const place = board.getBoundingClientRect();
  const isGrowing = place.width > old.place.width;
  const [large, small] = isGrowing ? [place, old.place] : [old.place, place];
  const inside = `translate(${small.left - large.left}px, ${small.top - large.top}px) scale(${small.width / large.width})`;
  const timing = { duration: 320, easing: "cubic-bezier(0.3, 0, 0.1, 1)" };
  const moving = isGrowing ? board : old.board;
  moving.style.transformOrigin = "0 0";
  if (isGrowing) {
    moving.animate([{ transform: inside }, { transform: "none" }], timing);
  } else {
    moving.inert = true;
    Object.assign(moving.style, { position: "fixed", zIndex: 1, left: `${large.left}px`, top: `${large.top}px`, width: `${large.width}px` });
    document.querySelector("main")!.append(moving);
    moving.animate(
      [{ transform: "none", opacity: 1 }, { opacity: 1, offset: 0.97 }, { transform: inside, opacity: 0 }],
      { ...timing, fill: "forwards" },
    ).onfinish = () => moving.remove();
  }
  for (const other of moving.parentElement!.children) {
    if (other !== moving) other.animate([{ opacity: 0 }, { opacity: 1 }], 200);
  }
}
