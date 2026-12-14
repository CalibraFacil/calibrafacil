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

const LARGE_SCREEN_QUERY = "(min-width: 1024px)";
const WIDE_SCREEN_QUERY = "(min-width: 1280px)";

export function useIsLargeScreen() {
  return useMinWidth(LARGE_SCREEN_QUERY);
}

export function useIsWideScreen() {
  const matches = useMinWidth(WIDE_SCREEN_QUERY);
  return typeof window.matchMedia === "function" ? matches : true;
}
