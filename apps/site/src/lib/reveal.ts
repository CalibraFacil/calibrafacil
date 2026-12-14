import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";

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
