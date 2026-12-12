/**
 * Class fragments shared by the record and queue primitives (DataPlate,
 * Readout, RevisionStamp, StageTracker, Timeline, Peek, SplitView,
 * ActionPanel, FocusShell). Internal: not a package subpath (the `./*` export
 * maps `.tsx` files only).
 *
 * The look is stock coss/ui: sentence-case sans labels, white cards with
 * alpha hairlines and the coss shadow, rounded-lg controls inside rounded-2xl
 * cards. Geist Mono is for codes, serials, IDs and numeric readings only.
 * Every colour is a theme variable from `tokens.css`. Light imports only:
 * `data-plate` and `readout` are loaded by the portal's initial graph.
 */

import type { CSSProperties } from "react";

/** Inline style that also sets CSS custom properties (`--plate-cols`, ...). */
export type CssVarStyle = CSSProperties & Record<`--${string}`, string>;

/** A field label: 12 px medium sans, muted, sentence case (`text-label`). */
export const LABEL_CLASS = "text-label text-muted-foreground";

/** A small section title inside a card, drawer or rail ("Últimos eventos"). */
export const SECTION_TITLE_CLASS = "font-medium text-foreground text-sm";

/** Codes, serials, IDs and numeric readings: Geist Mono, tabular figures. */
export const MONO_CLASS = "font-mono text-[0.8125rem] tabular-nums";

/** The soft rounded tile that holds a record's type icon. */
export const ICON_TILE_CLASS =
  "grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground [&_svg]:size-4.5";

/**
 * Selected row: a soft selection fill plus a 2 px brand-blue bar at the
 * start. `--select` is the brand blue with the ink primary (decision D1) and
 * ink with the brand primary (`data-primary="brand"`).
 */
export const SELECTED_ROW_CLASS =
  "bg-select-bg shadow-[inset_2px_0_0_var(--select)]";

/** Keyboard focus ring: the brand blue, 2 px, inset so it never clips. */
export const FOCUS_RING_CLASS =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** A soft muted block inside a feed or a card (a diff, a note). */
export const SOFT_BLOCK_CLASS = "rounded-lg bg-muted px-3 py-2";
