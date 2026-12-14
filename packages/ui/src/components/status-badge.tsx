import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useId,
  useRef,
  useState,
} from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Badge } from "./badge";
import { Tooltip, TooltipPopup, TooltipPrimitive } from "./tooltip";

type StatusBadgeProps = ComponentProps<typeof Badge> & {
  tone: SignalTone;
  dot?: boolean;
  description?: ReactNode;
  descriptionLabel?: ReactNode;
};

const StatusBadgeFocusContext = createContext(false);

function StatusBadgeFocusable({ children }: { children: ReactNode }) {
  return (
    <StatusBadgeFocusContext value={true}>{children}</StatusBadgeFocusContext>
  );
}

function StatusBadge({
  tone,
  dot = true,
  description,
  descriptionLabel,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  const descriptionId = useId();
  const focusable = use(StatusBadgeFocusContext);
  const [open, setOpen] = useState(false);
  const pointerType = useRef<string>("");
  const hasDescription =
    description !== undefined && description !== null && description !== "";

  const badge = (
    <Badge
      data-tone={tone}
      className={cn("gap-1.5", STATUS_TONE[tone].surface, className)}
      {...(hasDescription
        ? {
            "aria-describedby": descriptionId,
            "data-has-description": "",
            ...(focusable ? { tabIndex: 0 } : {}),
          }
        : {})}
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

  if (!hasDescription) return badge;

  return (
    <>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipPrimitive.Trigger
          render={badge}
          {...(focusable
            ? {
                closeOnClick: false,
                onPointerDown: (event: { pointerType: string }) => {
                  pointerType.current = event.pointerType;
                },
                onClick: () => {
                  if (pointerType.current === "touch") setOpen((was) => !was);
                },
              }
            : {})}
        />
        <TooltipPopup className="max-w-60" data-slot="status-badge-tooltip">
          <span className="flex flex-col gap-0.5 py-0.5 text-left">
            <span className="font-semibold text-foreground">
              {descriptionLabel ?? children}
            </span>
            <span className="text-[0.8125rem] text-muted-foreground leading-snug">
              {description}
            </span>
          </span>
        </TooltipPopup>
      </Tooltip>
      <span hidden id={descriptionId}>
        {description}
      </span>
    </>
  );
}

export { StatusBadge, StatusBadgeFocusable };
export type { StatusBadgeProps };
