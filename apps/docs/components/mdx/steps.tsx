import type { ReactNode } from "react";

// Starlight <Steps> wraps a numbered list. This renders that list as a rail:
// a Geist Mono counter in a hairline circle per step, joined by a vertical
// rule. The styling is in app/global.css ([data-steps]); the markup stays a
// real <ol>, so numbering survives without CSS and for screen readers.
export function Steps({ children }: { children?: ReactNode }) {
  return <div data-steps>{children}</div>;
}
