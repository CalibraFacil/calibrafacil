import type {
  SignalTone,
  StatusGlyph as StatusGlyphKind,
} from "@calibra-facil/shared/status-vocabulary";
import type { ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";

const RING = (
  <circle
    cx="8"
    cy="8"
    r="6"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
  />
);

const DISC = <circle cx="8" cy="8" r="7" fill="currentColor" />;

const KNOCKOUT = "stroke-background";

const SHAPES: Record<StatusGlyphKind, ReactNode> = {
  planned: (
    <circle
      cx="8"
      cy="8"
      r="6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeDasharray="2.36 2.36"
    />
  ),
  open: RING,
  progress: (
    <>
      {RING}
      <path d="M8 8V4.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" />
    </>
  ),
  review: (
    <>
      {RING}
      <path d="M8 8V4.5a3.5 3.5 0 1 1-3.5 3.5Z" fill="currentColor" />
    </>
  ),
  waiting: (
    <>
      {RING}
      <path
        d="M8 5.25V8l1.75 1.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  steady: (
    <>
      {RING}
      <circle cx="8" cy="8" r="2.5" fill="currentColor" />
    </>
  ),
  paused: (
    <>
      {RING}
      <path
        d="M6.75 6v4M9.25 6v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </>
  ),
  done: (
    <>
      {DISC}
      <path
        d="m5.25 8.25 1.75 1.75 3.75-4"
        fill="none"
        className={KNOCKOUT}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  returned: (
    <>
      {RING}
      <path
        d="M6.75 5.5 5 7.25 6.75 9M5 7.25h3.5a2 2 0 0 1 0 4H7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  refused: (
    <>
      {DISC}
      <path
        d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5"
        fill="none"
        className={KNOCKOUT}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </>
  ),
  canceled: (
    <>
      {RING}
      <path
        d="m3.75 12.25 8.5-8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </>
  ),
  failed: (
    <>
      {DISC}
      <path
        d="M8 4.75v4"
        fill="none"
        className={KNOCKOUT}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="11" r="0.9" className="fill-background" />
    </>
  ),
};

export type StatusGlyphProps = {
  glyph: StatusGlyphKind;
  tone: SignalTone;
  label?: string;
  className?: string;
};

export function StatusGlyph({
  glyph,
  tone,
  label,
  className,
}: StatusGlyphProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      data-slot="status-glyph"
      data-glyph={glyph}
      data-tone={tone}
      className={cn("size-3.5 shrink-0", STATUS_TONE[tone].icon, className)}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
    >
      {SHAPES[glyph]}
    </svg>
  );
}
