import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps } from "react";

import { StatusBadge } from "@calibra-facil/ui/status-badge";

type StatusPillProps = Omit<ComponentProps<typeof StatusBadge>, "size"> & {
  tone: SignalTone;
  /** Kept for existing call sites; the badge has one compact size. */
  size?: "sm" | "md";
};

/**
 * The portal's status pill, in the canonical `SignalTone` language: the lab
 * app's `StatusBadge` (coss tinted badge + leading tone dot), so a status reads
 * the same in both apps. Used on the dashboard, lists, detail headers and the
 * timelines.
 */
export function StatusPill({ size: _size, ...props }: StatusPillProps) {
  return <StatusBadge {...props} />;
}
