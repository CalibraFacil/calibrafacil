import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Badge } from "./badge";

type StatusBadgeProps = ComponentProps<typeof Badge> & {
  tone: SignalTone;
  /** The leading tone dot. On by default so colour is never the only cue. */
  dot?: boolean;
};

/**
 * A status pill painted by its tone (see `@calibra-facil/shared/status-vocabulary`):
 * the coss tinted Badge with a leading dot in the tone's solid colour.
 */
function StatusBadge({
  tone,
  dot = true,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <Badge
      data-tone={tone}
      className={cn("gap-1.5", STATUS_TONE[tone].surface, className)}
      {...props}
    >
      {dot ? (
        <span
          aria-hidden
          data-slot="status-badge-dot"
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            STATUS_TONE[tone].dot,
          )}
        />
      ) : null}
      {children}
    </Badge>
  );
}

export { StatusBadge };
