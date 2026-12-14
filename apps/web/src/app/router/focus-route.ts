declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    focus?: boolean
  }
}

export function isFocusRoute(
  staticData: { focus?: boolean } | undefined,
): boolean {
  return staticData?.focus === true
}
