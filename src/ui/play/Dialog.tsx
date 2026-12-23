import { useEffect, useRef } from "react";
import type { ComponentProps, MouseEvent } from "react";

interface DialogProps extends Omit<ComponentProps<"dialog">, "ref" | "onClose"> {
  /** Runs after Escape or any other way of closing. Remove the dialog here. */
  onClose: () => void;
}

/** A modal dialog that is open for as long as it is rendered. */
export function Dialog({ className = "", ...rest }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current!.open) return;
    dialog.current!.showModal();
    // Otherwise the first button gets the focus, and Safari then rings it as if it had been chosen.
    dialog.current!.focus();
  }, []);
  return <dialog ref={dialog} tabIndex={-1} className={`play-dialog ${className}`} {...rest} />;
}

/** Closes the dialog around the clicked element, which also hands focus back. */
export const closeDialog = (event: { currentTarget: Element }) => event.currentTarget.closest("dialog")!.close();

/** Closes a dialog when the page around it is clicked. Such a click counts as one on the dialog, just like one between its texts. */
export function closeFromOutside(event: MouseEvent<HTMLDialogElement>) {
  const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
  const isInside = event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
  if (event.target === event.currentTarget && !isInside) closeDialog(event);
}
