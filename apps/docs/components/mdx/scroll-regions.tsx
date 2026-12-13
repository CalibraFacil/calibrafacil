"use client";

import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock";
import { useMemo, type ComponentProps } from "react";

// The accessible name of a scroll region, worked out per page at compile time
// (lib/rehype-region-labels.ts) and passed down as `data-region-label`.
export type Labelled<T> = T & { "data-region-label"?: string };

/**
 * Ref callback for a box that scrolls sideways: it is a tab stop (a keyboard
 * user can reach it and scroll it) only while its content is wider than it is,
 * and loses the stop when a resize makes the content fit. A box that does not
 * scroll has nothing to do with the keyboard.
 *
 * With a `label`, the box is also a named region only while it scrolls: a
 * table or a formula that fits is part of the text, not a landmark of its own
 * (a page of small tables would otherwise list a dozen of them).
 */
function regionWhenScrolling(label?: string) {
  return (box: HTMLElement | null) => {
    if (!box) return;
    const update = () => {
      if (box.scrollWidth > box.clientWidth + 1) {
        box.setAttribute("tabindex", "0");
        if (label) {
          box.setAttribute("role", "region");
          box.setAttribute("aria-label", label);
        }
      } else {
        box.removeAttribute("tabindex");
        if (label) {
          box.removeAttribute("role");
          box.removeAttribute("aria-label");
        }
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    for (const child of box.children) observer.observe(child);
    return () => observer.disconnect();
  };
}

// The code block's viewport is a region fumadocs makes (role and name), so the
// ref only handles its tab stop.
const tabStopWhenScrolling = regionWhenScrolling();

// Code blocks, tables and display equations scroll sideways when they are wider
// than the column (390px): while one does, it is a named region and
// keyboard-focusable, with a visible focus ring and an edge shadow on the side
// that still has content (`.scroll-region` and `.scroll-cue` in app/global.css).
export function CodeRegion({
  "data-region-label": label,
  ...props
}: Labelled<ComponentProps<"pre">>) {
  // A diagram's label is its title (lib/rehype-region-labels.ts): said once.
  const name =
    label !== undefined && /^Diagram(a)?\b/i.test(props.title?.trim() ?? "")
      ? label
      : [label ?? "Código", props.title].filter(Boolean).join(": ");
  return (
    <CodeBlock
      {...props}
      // fumadocs sets the viewport's role and tab stop itself and takes no ref
      // for it: the figure's ref finds it.
      ref={(figure) =>
        tabStopWhenScrolling(
          figure?.querySelector<HTMLElement>('[role="region"]') ?? null,
        )
      }
      viewportProps={{ "aria-label": name, className: "scroll-cue" }}
    >
      <Pre>{props.children}</Pre>
    </CodeBlock>
  );
}

export function TableRegion({
  "data-region-label": label,
  ...props
}: Labelled<ComponentProps<"table">>) {
  const region = useMemo(() => regionWhenScrolling(label ?? "Tabela"), [label]);
  return (
    <div
      ref={region}
      className="scroll-region scroll-cue relative overflow-auto prose-no-margin my-6"
    >
      <table {...props} />
    </div>
  );
}

// rehype-katex emits the display equation as a plain <span class="katex-display">.
export function EquationRegion({
  "data-region-label": label,
  className,
  ...props
}: Labelled<ComponentProps<"span">>) {
  const region = useMemo(
    () => regionWhenScrolling(label ?? "Equação"),
    [label],
  );
  return (
    <span
      ref={region}
      className={`scroll-region scroll-cue ${className ?? ""}`}
      {...props}
    />
  );
}
