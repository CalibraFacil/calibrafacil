"use client";

import { CodeBlock, Pre } from "fumadocs-ui/components/codeblock";
import { useMemo, type ComponentProps } from "react";

export type Labelled<T> = T & { "data-region-label"?: string };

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

const tabStopWhenScrolling = regionWhenScrolling();

export function CodeRegion({
  "data-region-label": label,
  ...props
}: Labelled<ComponentProps<"pre">>) {
  const name =
    label !== undefined && /^Diagram(a)?\b/i.test(props.title?.trim() ?? "")
      ? label
      : [label ?? "Código", props.title].filter(Boolean).join(": ");
  return (
    <CodeBlock
      {...props}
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
