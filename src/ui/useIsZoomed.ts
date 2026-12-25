import { useSyncExternalStore } from "react";

function subscribeToZoom(onChange: () => void) {
  visualViewport?.addEventListener("resize", onChange);
  return () => visualViewport?.removeEventListener("resize", onChange);
}

/** Whether the view is zoomed in with two fingers, not with the zoom of a browser's menu. */
export const useIsZoomed = () => useSyncExternalStore(subscribeToZoom, () => (visualViewport?.scale ?? 1) > 1.01);
