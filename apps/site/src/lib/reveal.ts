import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";

/**
 * The page's one entrance: a block marked `data-reveal` fades and rises into
 * place the first time it scrolls into view, and never again (DESIGN.md §2.7).
 *
 * The prerendered page shows every block. This runs after hydration: blocks
 * already on screen are marked done first, so nothing that is visible blinks;
 * only then does `html.reveal` hide the rest until the observer sees them.
 * Without JavaScript, without IntersectionObserver or under
 * prefers-reduced-motion nothing is hidden at all.
 */
export function useReveal() {
  useMountEffect(() => {
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const blocks = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    const pending: HTMLElement[] = [];
    for (const block of blocks) {
      if (block.getBoundingClientRect().top < window.innerHeight) {
        block.setAttribute("data-in", "");
      } else {
        pending.push(block);
      }
    }

    const root = document.documentElement;
    root.classList.add("reveal");
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-in", "");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    for (const block of pending) observer.observe(block);
    return () => {
      observer.disconnect();
      root.classList.remove("reveal");
    };
  });
}
