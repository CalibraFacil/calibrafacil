import type { CSSProperties } from "react";

export type CssVarStyle = CSSProperties & Record<`--${string}`, string>;

export const LABEL_CLASS = "text-label text-muted-foreground";

export const SECTION_TITLE_CLASS = "font-medium text-foreground text-sm";

export const MONO_CLASS = "font-mono text-[0.8125rem] tabular-nums";

export const ICON_TILE_CLASS =
  "grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground [&_svg]:size-4.5";

export const SELECTED_ROW_CLASS =
  "bg-select-bg shadow-[inset_2px_0_0_var(--select)]";

export const FOCUS_RING_CLASS =
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

export const SOFT_BLOCK_CLASS = "rounded-lg bg-muted px-3 py-2";
