import type { ComponentProps } from "react";

import { PageContainer } from "@calibra-facil/ui/page-container";
import { cn } from "@calibra-facil/ui/utils";

/**
 * The page column of every authenticated portal page: the shared
 * `PageContainer` (centred, 24px rhythm between header and blocks) wearing the
 * portal's progressive shells, which widen on FHD+/ultrawide monitors
 * (`.portal-shell` for lists and dashboards, `.portal-shell-sm` for focused
 * detail pages and forms; see styles.css). The shell pads the edges; a page
 * adds no horizontal padding.
 */
export function PortalPage({
  size = "default",
  className,
  ...props
}: ComponentProps<"div"> & { size?: "default" | "narrow" }) {
  return (
    <PageContainer
      // `.portal-shell*` are unlayered, so their max-width wins over the
      // container's utility cap.
      className={cn(
        size === "narrow" ? "portal-shell-sm" : "portal-shell",
        className,
      )}
      {...props}
    />
  );
}
