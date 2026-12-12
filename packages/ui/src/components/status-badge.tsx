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
  /** The leading tone dot. On by default so colour is never the only cue. */
  dot?: boolean;
  /**
   * What the state means and who acts next, in one sentence. When set, the
   * badge shows it in a tooltip (240 px wide at most) under the state label
   * in bold, and exposes it to assistive technology via `aria-describedby`.
   * The badge itself looks the same with or without it.
   */
  description?: ReactNode;
  /**
   * The bold first line of the tooltip. Defaults to the badge's children,
   * which is the state label in almost every call site.
   */
  descriptionLabel?: ReactNode;
};

/**
 * Inside this provider a described badge is a tab stop of its own, so a
 * keyboard user reaches its tooltip (focus opens it, Esc closes it), and a tap
 * on a touch screen opens and closes it. Record headers and the peek header
 * provide it.
 *
 * List rows do not, on purpose: a row is one tab stop (its link), and a focusable
 * badge inside it would be a second one, or an interactive element nested in a
 * link. In a row the badge keeps the hover tooltip as a mouse shortcut, and the
 * meaning reaches keyboard and touch users through the row's peek (and record),
 * where the same badge is focusable and tappable. The default is therefore off.
 */
const StatusBadgeFocusContext = createContext(false);

function StatusBadgeFocusable({ children }: { children: ReactNode }) {
  return (
    <StatusBadgeFocusContext value={true}>{children}</StatusBadgeFocusContext>
  );
}

/**
 * A status pill painted by its tone (see `@calibra-facil/shared/status-vocabulary`):
 * the coss tinted Badge with a leading dot in the tone's solid colour.
 * Pass `description` to explain the state: on hover everywhere, and on focus
 * and on tap where it sits in a `StatusBadgeFocusable` (record and peek
 * headers). The sentence is also the badge's accessible description.
 */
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
  // Base UI tooltips ignore touch; a tap on a focusable badge toggles it instead.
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
        {/* The primitive trigger, so the badge keeps data-slot="badge". */}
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
