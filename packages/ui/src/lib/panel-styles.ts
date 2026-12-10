/**
 * The instrument-panel surface and action-button classes, kept apart from
 * `instrument-panel.tsx` (which pulls in `motion` and the tooltip stack) so
 * code that must stay out of the initial bundle graph, like the router-level
 * boundaries, can wear the same look without importing it.
 */

/**
 * The coss/ui Card surface: a quiet alpha hairline border, `shadow-xs` and a
 * one-pixel inner highlight (the `before:` layer), no heavy drop shadow.
 * `rounded-2xl` outer radius keeps nested `rounded-xl` content concentric.
 */
export const PANEL_CLASS =
  "relative min-w-0 rounded-2xl border bg-card not-dark:bg-clip-padding text-card-foreground shadow-xs/5 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-2xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/6%)]";

/**
 * Extra classes for a console action button. The coss button already carries
 * its press feedback (inset shadow) and a 44px touch target on coarse
 * pointers, so this only keeps a double-tap from zooming on touch screens.
 */
export const ACTION_BUTTON_CLASS = "touch-manipulation";
