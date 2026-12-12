/**
 * Focus surfaces (spec §3.3, principle 6): a route that owns the whole screen
 * declares `staticData: { focus: true }`, and the dashboard layout then
 * renders it without the app shell (no module rail, views panel or top bar).
 * The route keeps its id, its guards and its offline allowlist entry: only the
 * chrome goes. Today: Bench mode, `/dashboard/jobs/$id/execute`.
 */
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** Render without the app shell (a focus surface). */
    focus?: boolean
  }
}

/** Whether the leaf route that rendered is a focus surface. */
export function isFocusRoute(
  staticData: { focus?: boolean } | undefined,
): boolean {
  return staticData?.focus === true
}
