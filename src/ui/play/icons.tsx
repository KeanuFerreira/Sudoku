import type { ReactNode } from "react";

const icon = (shape: ReactNode) =>
  function Icon() {
    return (
      <svg
        className="play-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      >
        {shape}
      </svg>
    );
  };

export const BackIcon = icon(<path d="M15 5l-7 7 7 7" />);
export const MoreIcon = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />);
export const InfoIcon = icon(<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.75h.01" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />);
export const UndoIcon = icon(<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3" />);
export const RedoIcon = icon(<path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3" />);
export const FillNotesIcon = icon(
  <>
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
    <path d="M8.5 8.5h.01M12 8.5h.01M15.5 8.5h.01M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01" strokeWidth="2" />
  </>,
);
export const FinishIcon = icon(<path d="M3.5 12.5l4.5 4.5L17.5 7.5M12.5 17l8-8" />);
export const TipIcon = icon(
  <path d="M9.5 20.5h5M9 17.5h6M9 17.5c0-2.2-3-3.6-3-7.5a6 6 0 0 1 12 0c0 3.9-3 5.3-3 7.5" />,
);
export const EraseIcon = icon(<path d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7zM11.5 9.5l5 5M16.5 9.5l-5 5" />);
