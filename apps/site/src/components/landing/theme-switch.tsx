import { useState } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from "lucide-react";

import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { cn } from "@calibra-facil/ui/utils";

type Choice = "system" | "light" | "dark";

const STORAGE_KEY = "cf-theme";

const CHOICES: {
  value: Choice;
  label: MessageDescriptor;
  icon: LucideIcon;
}[] = [
  { value: "system", label: msg`Tema do sistema`, icon: MonitorIcon },
  { value: "light", label: msg`Tema claro`, icon: SunIcon },
  { value: "dark", label: msg`Tema escuro`, icon: MoonIcon },
];

function stored(): Choice {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/**
 * Each screenshot has a picture per theme, and the hidden one's lazy image is
 * never fetched. When the theme flips (this switch, or the OS while the page
 * follows it), the browser does not re-check a lazy image that was hidden
 * inside the viewport, so the newly shown pictures near the screen are asked
 * to load at once; the rest still load lazily as the reader scrolls.
 */
function loadShownScreenshots() {
  for (const img of document.querySelectorAll<HTMLImageElement>(
    "picture[data-theme] img",
  )) {
    if (img.complete || img.offsetParent === null) continue;
    if (img.getBoundingClientRect().top < window.innerHeight * 1.5) {
      img.loading = "eager";
    }
  }
}

/**
 * The manual override of the colour scheme (DESIGN.md §2.3). index.html
 * applies the stored choice before paint and follows the OS otherwise; this
 * writes the choice and applies it at once. A per-reader convenience: when
 * storage is blocked the page simply follows the OS.
 */
export function ThemeSwitch() {
  // The prerendered page cannot know the reader's choice: start from
  // "system", as the server did, and read the stored one after hydration.
  const [choice, setChoice] = useState<Choice>("system");
  useMountEffect(() => setChoice(stored()));
  useMountEffect(() => {
    const observer = new MutationObserver(loadShownScreenshots);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  });

  const choose = (next: Choice) => {
    setChoice(next);
    try {
      if (next === "system") window.localStorage.removeItem(STORAGE_KEY);
      else window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice lasts until the page is reloaded.
    }
    const root = document.documentElement;
    const dark =
      next === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : next === "dark";
    root.classList.toggle("dark", dark);
    if (next === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", next);
  };

  return (
    // Its own width at every breakpoint, with a visible label the group is
    // named by.
    <div className="flex w-fit items-center gap-2.5 self-start lg:self-auto">
      <span id="tema-da-pagina" className="text-[0.8125rem] text-tx-2">
        <Trans>Tema</Trans>
      </span>
      <div
        role="group"
        aria-labelledby="tema-da-pagina"
        className="inline-flex w-fit rounded-lg border border-line-2 p-0.5"
      >
        {CHOICES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-label={i18n._(option.label)}
            aria-pressed={choice === option.value}
            onClick={() => choose(option.value)}
            className={cn(
              "inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-tx-2 transition-colors duration-150 ease-out outline-none hover:text-tx focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11",
              choice === option.value && "bg-s3 text-tx",
            )}
          >
            <option.icon aria-hidden className="size-4" />
          </button>
        ))}
      </div>
    </div>
  );
}
