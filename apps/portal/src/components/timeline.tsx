import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { CheckIcon, type LucideIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";

type TimelineItemState = "done" | "current" | "upcoming";

export type TimelineItem = {
  title: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  state?: TimelineItemState;
  tone?: SignalTone;
  icon?: LucideIcon;
};

export function Timeline({
  items,
  className,
  label,
}: {
  items: Array<TimelineItem>;
  className?: string;
  label?: string;
}) {
  return (
    <ol aria-label={label} className={cn("relative", className)}>
      {items.map((item, index) => {
        const state = item.state ?? "done";
        const tone = item.tone ?? (state === "upcoming" ? "neutral" : "info");
        const isLast = index === items.length - 1;

        return (
          <li key={index} className="relative flex gap-3 pb-5 last:pb-0">
            {!isLast ? (
              <span
                aria-hidden
                className="bg-border absolute top-7 bottom-1 left-[11px] w-px"
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                state === "upcoming"
                  ? "border-border text-muted-foreground/50 border border-dashed bg-card"
                  : STATUS_TONE[tone].surface,
              )}
            >
              {state === "current" ? (
                <span
                  className={cn(
                    "size-2 rounded-full ring-2 ring-current/24",
                    STATUS_TONE[tone].dot,
                  )}
                />
              ) : state === "done" ? (
                item.icon ? (
                  <item.icon className="size-3.5" />
                ) : (
                  <CheckIcon className="size-3.5" />
                )
              ) : (
                <span className="bg-muted-foreground/40 size-1.5 rounded-full" />
              )}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex items-baseline justify-between gap-2">
                <p
                  className={cn(
                    "text-sm font-medium",
                    state === "upcoming" && "text-muted-foreground",
                  )}
                >
                  {item.title}
                </p>
                {item.meta ? (
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {item.meta}
                  </span>
                ) : null}
              </div>
              {item.description ? (
                <p className="text-muted-foreground mt-0.5 text-sm text-pretty">
                  {item.description}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
