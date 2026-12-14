const SUPPRESS_WINDOW_MS = 150;

export function createSidebarScrollTapGuard(
  now: () => number = () => performance.now(),
) {
  let lastScrollAt = Number.NEGATIVE_INFINITY;

  return {
    noteScroll() {
      lastScrollAt = now();
    },
    shouldSuppressTap() {
      return now() - lastScrollAt < SUPPRESS_WINDOW_MS;
    },
  };
}
