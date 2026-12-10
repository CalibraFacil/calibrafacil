import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { ReactElement } from "react";
import { cn } from "../lib/utils";

export function Label({
  className,
  render,
  ...props
}: useRender.ComponentProps<"label">): ReactElement {
  const defaultProps = {
    className: cn(
      "inline-flex items-center gap-2 font-medium text-base/4.5 text-foreground select-none sm:text-sm/4 peer-disabled:cursor-not-allowed peer-disabled:opacity-64 group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-64",
      className,
    ),
    "data-slot": "label",
  };

  return useRender({
    defaultTagName: "label",
    props: mergeProps<"label">(defaultProps, props),
    render,
  });
}
