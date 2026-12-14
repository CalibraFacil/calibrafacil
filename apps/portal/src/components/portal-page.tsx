import type { ComponentProps } from "react";

import { PageContainer } from "@calibra-facil/ui/page-container";
import { cn } from "@calibra-facil/ui/utils";

export function PortalPage({
  size = "default",
  className,
  ...props
}: ComponentProps<"div"> & { size?: "default" | "narrow" }) {
  return (
    <PageContainer
      className={cn(
        size === "narrow" ? "portal-shell-sm" : "portal-shell",
        className,
      )}
      {...props}
    />
  );
}
