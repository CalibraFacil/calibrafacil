/**
 * The status vocabulary shared by the lab app and the client portal.
 *
 * Every status in the product is one of five tones. `STATUS_TONE` maps a tone
 * to the Tailwind utility classes that paint it, so a status never reaches for
 * a raw palette colour:
 *
 * | Tone       | Meaning                        | Colour                  |
 * | :--------- | :----------------------------- | :---------------------- |
 * | `ok`       | scheduled / healthy / released | `success` token         |
 * | `critical` | overdue / breached / rejected  | `destructive` token     |
 * | `warning`  | due soon / attention           | `warning` token         |
 * | `info`     | in progress / informational    | `info` token            |
 * | `neutral`  | unscheduled / inert            | `muted` token           |
 *
 * The tokens are the coss/ui status set: a solid colour (`--success`,
 * `--warning`, `--info`, `--destructive`) for dots, icons, borders and tints,
 * and a `-foreground` step for text on a tinted surface. Every class below
 * resolves to a CSS variable, never a fixed colour, so each app re-themes the
 * vocabulary by overriding variables (see `tokens.css`). The classes
 * are literal strings on purpose: Tailwind finds them by scanning this file
 * (`tokens.css` registers the package as a source).
 */

import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

export type StatusToneClasses = {
  /** Filled pill / chip: tinted background plus readable text. */
  surface: string;
  /** Text colour only. */
  text: string;
  /** Solid indicator dot. */
  dot: string;
  /** Tinted background for a metric tile (no text colour). */
  tile: string;
  /** Large numeric value inside a tile. */
  value: string;
  /** Icon glyph. */
  icon: string;
  /** Bordered, tinted callout (alert) with the leading icon coloured. */
  alert: string;
};

export const STATUS_TONE: Record<SignalTone, StatusToneClasses> = {
  ok: {
    surface: "bg-success/8 text-success-foreground dark:bg-success/16",
    text: "text-success-foreground",
    dot: "bg-success",
    tile: "bg-success/4",
    value: "text-success-foreground",
    icon: "text-success",
    alert:
      "border-success/32 bg-success/4 text-foreground [&>svg]:text-success",
  },
  critical: {
    surface:
      "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16",
    text: "text-destructive-foreground",
    dot: "bg-destructive",
    tile: "bg-destructive/4",
    value: "text-destructive-foreground",
    icon: "text-destructive",
    alert:
      "border-destructive/32 bg-destructive/4 text-foreground [&>svg]:text-destructive",
  },
  warning: {
    surface: "bg-warning/8 text-warning-foreground dark:bg-warning/16",
    text: "text-warning-foreground",
    dot: "bg-warning",
    tile: "bg-warning/4",
    value: "text-warning-foreground",
    icon: "text-warning",
    alert:
      "border-warning/32 bg-warning/4 text-foreground [&>svg]:text-warning",
  },
  info: {
    surface: "bg-info/8 text-info-foreground dark:bg-info/16",
    text: "text-info-foreground",
    dot: "bg-info",
    tile: "bg-info/4",
    value: "text-info-foreground",
    icon: "text-info",
    alert: "border-info/32 bg-info/4 text-foreground [&>svg]:text-info",
  },
  neutral: {
    surface: "bg-muted text-muted-foreground",
    text: "text-muted-foreground",
    dot: "bg-muted-foreground/64",
    tile: "bg-card",
    value: "text-foreground",
    icon: "text-muted-foreground",
    alert:
      "border-border bg-transparent text-card-foreground dark:bg-input/32 [&>svg]:text-muted-foreground",
  },
};
