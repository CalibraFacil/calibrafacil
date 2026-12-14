import { t } from "@lingui/core/macro";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils";
import { Badge } from "./badge";

export type RevisionStampProps = Omit<ComponentProps<"span">, "children"> & {
  revision?: string | number;
  engine?: string;
  method?: string;
  size?: "sm" | "md";
  stampIn?: boolean;
};

export function RevisionStamp({
  revision,
  engine,
  method,
  size = "sm",
  stampIn = false,
  className,
  ...props
}: RevisionStampProps) {
  const segments: Array<{ key: string; visible: string; spoken: string }> = [];
  if (revision !== undefined) {
    segments.push({
      key: "rev",
      visible: t`Rev. ${revision}`,
      spoken: t`revisão ${revision}`,
    });
  }
  if (engine !== undefined) {
    segments.push({
      key: "engine",
      visible: `GUM ${engine}`,
      spoken: t`motor GUM ${engine}`,
    });
  }
  if (method !== undefined) {
    segments.push({
      key: "method",
      visible: method,
      spoken: t`método ${method}`,
    });
  }
  if (segments.length === 0) return null;

  return (
    <Badge
      className={cn(
        "gap-1 font-normal text-muted-foreground tabular-nums",
        stampIn &&
          "transition-[opacity,scale] duration-200 ease-out starting:scale-96 starting:opacity-0 motion-reduce:starting:scale-100",
        className,
      )}
      data-slot="revision-stamp"
      size={size === "sm" ? "default" : "lg"}
      variant="outline"
      {...props}
    >
      <span aria-hidden="true" className="contents">
        {segments.map((segment, index) => (
          <span className="contents" key={segment.key}>
            {index > 0 ? (
              <span className="text-muted-foreground/64">·</span>
            ) : null}
            <span
              className={
                index === 0 ? "font-medium text-foreground" : undefined
              }
            >
              {segment.visible}
            </span>
          </span>
        ))}
      </span>
      <span className="sr-only">
        {segments.map((segment) => segment.spoken).join(", ")}
      </span>
    </Badge>
  );
}
