import type { ComponentProps } from "react";

import { cn } from "../lib/utils";

const WIDTH = {
  /** Settings forms, single-record editors. */
  narrow: "max-w-3xl",
  /** Detail pages and most list pages. */
  default: "max-w-6xl",
  /** Dense lists and dashboards. */
  wide: "max-w-[90rem]",
  /** Boards, editors and tables that use every pixel. */
  full: "max-w-none",
} satisfies Record<string, string>;

/**
 * The page column inside the app shell: centred, width-capped, with the
 * standard vertical rhythm between the header and the blocks below (24px).
 * The shell already pads the edges; a page adds no horizontal padding.
 */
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
