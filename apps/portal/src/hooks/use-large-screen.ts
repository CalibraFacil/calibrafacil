import { useSyncExternalStore } from "react";

function useMinWidth(query: string) {
  return useSyncExternalStore(
    (callback) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener("change", callback);
      return () => mediaQuery.removeEventListener("change", callback);
    },
    () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia(query).matches,
    () => false,
  );
}

// Tailwind's `lg` breakpoint: where decorative side panels start to show.
const LARGE_SCREEN_QUERY = "(min-width: 1024px)";
// Tailwind's `xl`: with the sidebar open, the page column is only wide enough
// for a title and several header buttons from here.
const WIDE_SCREEN_QUERY = "(min-width: 1280px)";

/** False on the server and on small screens, so heavy decoration never loads there. */
export function useIsLargeScreen() {
  return useMinWidth(LARGE_SCREEN_QUERY);
}

/**
 * True from `xl`: room for the title plus every secondary header action.
 * Without `matchMedia` (jsdom) it reads as wide, so a test sees every action.
 */
export function useIsWideScreen() {
  const matches = useMinWidth(WIDE_SCREEN_QUERY);
  return typeof window.matchMedia === "function" ? matches : true;
}
