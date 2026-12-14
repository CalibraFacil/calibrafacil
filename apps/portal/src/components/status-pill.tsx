import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps } from "react";

import { StatusBadge } from "@calibra-facil/ui/status-badge";

type StatusPillProps = Omit<ComponentProps<typeof StatusBadge>, "size"> & {
  tone: SignalTone;
  size?: "sm" | "md";
};

export function StatusPill({ size: _size, ...props }: StatusPillProps) {
  return <StatusBadge {...props} />;
}
