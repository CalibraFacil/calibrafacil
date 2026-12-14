import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps, ReactElement } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";

const RING_TONE: Record<SignalTone | "primary", string> = {
  ok: STATUS_TONE.ok.icon,
  critical: STATUS_TONE.critical.icon,
  warning: STATUS_TONE.warning.icon,
  info: STATUS_TONE.info.icon,
  neutral: "text-muted-foreground",
  primary: "text-primary",
};

export function progressRingFraction(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, done / total));
}

type ProgressRingProps = Omit<ComponentProps<"svg">, "children"> & {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: SignalTone | "primary";
  label?: string;
};

export function ProgressRing({
  value,
  size = 16,
  strokeWidth = 2,
  tone = "primary",
  label,
  className,
  ...props
}: ProgressRingProps): ReactElement {
  const fraction = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  const a11y = label
    ? { role: "img", "aria-label": label }
    : { "aria-hidden": true };
  return (
    <svg
      data-slot="progress-ring"
      data-value={fraction}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className={cn("shrink-0 -rotate-90", RING_TONE[tone], className)}
      {...a11y}
      {...props}
    >
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        strokeWidth={strokeWidth}
        className="stroke-border"
      />
      {fraction > 0 ? (
        <circle
          data-slot="progress-ring-indicator"
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap={fraction < 1 ? "round" : "butt"}
          strokeDasharray={`${circumference * fraction} ${circumference}`}
        />
      ) : null}
    </svg>
  );
}
