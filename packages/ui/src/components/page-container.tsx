import type { ComponentProps } from "react";

import { cn } from "../lib/utils";

const WIDTH = {
  narrow: "max-w-3xl",
  default: "max-w-6xl",
  wide: "max-w-[90rem]",
  full: "max-w-none",
} satisfies Record<string, string>;

export function PageContainer({
  width = "default",
  className,
  ...props
}: ComponentProps<"div"> & { width?: keyof typeof WIDTH }) {
  return (
    <div
      data-slot="page-container"
      data-width={width}
      className={cn(
        "mx-auto flex w-full min-w-0 flex-col gap-6",
        WIDTH[width],
        className,
      )}
      {...props}
    />
  );
}
