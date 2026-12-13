/**
 * RevisionStamp: the chip that says which revision of a record, which GUM
 * engine version and which method revision a result came from
 * (`Rev. 0 · GUM 0.6.0 · ROT-002 rev.1`).
 *
 * Real data only (spec §7.2: no decorative seals). A coss outline `Badge`
 * with the revision in the foreground and the rest muted. `stampIn` marks the
 * one rare moment of the redesign ("Certificado assinado") the way coss
 * overlays appear: a 200 ms fade that scales up from 0.96, with CSS
 * `@starting-style` (no animation library). Under reduced motion it only fades.
 */

import { t } from "@lingui/core/macro";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils";
import { Badge } from "./badge";

export type RevisionStampProps = Omit<ComponentProps<"span">, "children"> & {
  /** Record revision ("0", "3"). Shown as `REV. 3`. */
  revision?: string | number;
  /** GUM engine version ("0.6.0"). Shown as `GUM 0.6.0`. */
  engine?: string;
  /** Method code with its revision ("ROT-002 rev.1"). Shown as is. */
  method?: string;
  /** `sm` sits in a heading line or a row; `md` in a card or a decision panel. */
  size?: "sm" | "md";
  /** Play the stamp-in moment when the chip first renders (after signing). */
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
