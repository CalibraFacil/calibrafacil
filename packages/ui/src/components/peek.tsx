import { t } from "@lingui/core/macro";
import { Dialog as PeekPrimitive } from "@base-ui/react/dialog";
import { CornerDownLeftIcon, XIcon } from "lucide-react";
import {
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { hasCommandModifier } from "./keyboard";
import { Kbd } from "./kbd";
import { StatusBadgeFocusable } from "./status-badge";
import {
  ICON_TILE_CLASS,
  LABEL_CLASS,
  SECTION_TITLE_CLASS,
} from "./record-styles";

export type PeekProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  icon?: ReactNode;
  eyebrow?: string;
  description?: ReactNode;
  actions?: ReactNode;
  onOpenRecord?: () => void;
  openLabel?: string;
  onNavigate?: (direction: 1 | -1) => void;
  returnFocus?: RefObject<HTMLElement | null> | (() => HTMLElement | null);
  modal?: boolean;
  size?: "default" | "wide";
  className?: string;
  children?: ReactNode;
};

export function Peek({
  open,
  onOpenChange,
  title,
  icon,
  eyebrow = t`Prévia`,
  description,
  actions,
  onOpenRecord,
  openLabel = t`Abrir`,
  onNavigate,
  returnFocus,
  modal = false,
  size = "default",
  className,
  children,
}: PeekProps) {
  const popupRef = useRef<HTMLDivElement>(null);

  const finalFocus =
    returnFocus === undefined
      ? true
      : typeof returnFocus === "function"
        ? () => returnFocus() ?? true
        : returnFocus;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || hasCommandModifier(event))
      return;
    if (event.key === "Enter" && onOpenRecord) {
      event.preventDefault();
      onOpenRecord();
    } else if (event.key === " ") {
      event.preventDefault();
      onOpenChange(false);
    } else if (onNavigate && (event.key === "j" || event.key === "ArrowDown")) {
      event.preventDefault();
      onNavigate(1);
    } else if (onNavigate && (event.key === "k" || event.key === "ArrowUp")) {
      event.preventDefault();
      onNavigate(-1);
    }
  };

  return (
    <PeekPrimitive.Root
      disablePointerDismissal={!modal}
      modal={modal}
      onOpenChange={(next) => onOpenChange(next)}
      open={open}
    >
      <PeekPrimitive.Portal>
        {modal ? (
          <PeekPrimitive.Backdrop
            className="fixed inset-0 z-50 bg-black/24 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0"
            data-slot="peek-backdrop"
          />
        ) : null}
        <PeekPrimitive.Popup
          className={cn(
            "fixed inset-y-0 end-0 z-50 flex w-full flex-col border-s bg-popover not-dark:bg-clip-padding text-popover-foreground text-sm shadow-lg/5 outline-none sm:inset-y-2 sm:end-2 sm:rounded-2xl sm:border",
            size === "wide" ? "sm:w-[34rem]" : "sm:w-[26rem]",
            "transition-[translate,opacity] duration-[160ms] ease-[cubic-bezier(0.2,0,0,1)] data-ending-style:translate-x-6 data-ending-style:opacity-0 data-starting-style:translate-x-6 data-starting-style:opacity-0 motion-reduce:data-ending-style:translate-x-0 motion-reduce:data-starting-style:translate-x-0",
            className,
          )}
          data-slot="peek"
          finalFocus={finalFocus}
          initialFocus={popupRef}
          onKeyDown={handleKeyDown}
          ref={popupRef}
        >
          <header
            className="flex flex-col gap-3 border-b px-5 pt-3 pb-5"
            data-slot="peek-header"
          >
            <div className="-me-2 flex items-center gap-1">
              <span className={cn(LABEL_CLASS, "flex-1")}>{eyebrow}</span>
              {onOpenRecord ? (
                <Button onClick={onOpenRecord} size="sm" variant="ghost">
                  {openLabel}
                  <Kbd
                    aria-hidden="true"
                    className="max-sm:hidden pointer-coarse:hidden"
                  >
                    <CornerDownLeftIcon />
                  </Kbd>
                </Button>
              ) : null}
              <PeekPrimitive.Close
                aria-label={t`Fechar prévia`}
                render={
                  <Button
                    aria-label={t`Fechar prévia`}
                    size="icon-sm"
                    variant="ghost"
                  />
                }
              >
                <XIcon />
              </PeekPrimitive.Close>
            </div>
            <PeekPrimitive.Title className="flex min-w-0 items-center gap-3 font-semibold text-lg leading-7 tracking-[-0.01em]">
              {icon === undefined ? null : (
                <span aria-hidden="true" className={ICON_TILE_CLASS}>
                  {icon}
                </span>
              )}
              <span className="min-w-0 truncate">{title}</span>
            </PeekPrimitive.Title>
            {description === undefined ? null : (
              <PeekPrimitive.Description
                className="flex flex-wrap items-center gap-2 text-muted-foreground text-sm"
                render={<div />}
              >
                <StatusBadgeFocusable>{description}</StatusBadgeFocusable>
              </PeekPrimitive.Description>
            )}
            {actions === undefined ? null : (
              <div
                className="mt-1 flex flex-wrap items-center gap-2"
                data-slot="peek-actions"
              >
                {actions}
              </div>
            )}
          </header>
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5"
            data-slot="peek-body"
          >
            {children}
          </div>
        </PeekPrimitive.Popup>
      </PeekPrimitive.Portal>
    </PeekPrimitive.Root>
  );
}

export function PeekSection({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={title}
      className={cn("flex flex-col gap-2.5 not-first:mt-6", className)}
    >
      <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
      {children}
    </section>
  );
}
