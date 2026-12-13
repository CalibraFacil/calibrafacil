/**
 * Peek: the side drawer that previews a record from any list row, board card,
 * search result or relation (spec §4 "Peek drawer"): the record's header,
 * plate, primary action and last events, with "Abrir ↵" to the full record.
 *
 * Built on the Base UI dialog the `sheet` primitive uses. Controlled only
 * (`open` / `onOpenChange`), so the open record lives in the URL
 * (`?peek=CAL-2026-0116`) and Back closes it.
 *
 * Keyboard: the drawer takes focus on its own surface, so the next keys are
 * the peek's: Enter opens the record, Space or Esc closes, J/K (↓/↑) move to
 * the next/previous row (`onNavigate`). On close, focus returns to the
 * element focused before it opened, or to `returnFocus` (the row now selected
 * after J/K).
 *
 * Non-modal by default: no backdrop, the list stays usable and clicking
 * another row re-targets the peek instead of closing it. Drawn as the coss
 * inset sheet (a floating rounded-2xl panel from `sm` up, full height on
 * phones). Enters and leaves to the right in 160 ms ease-out; under reduced
 * motion it only fades.
 *
 * The drawer is already a card, so its body never holds another one: put the
 * record's fields in `<DataPlate variant="plain">` (no border, shadow or
 * padding), not the default card plate.
 *
 * @example
 * <Peek open={open} onOpenChange={setOpen} title="CAL-2026-0116" icon={<Icon />}>
 *   <DataPlate label="Dados do instrumento" variant="plain" columns={2}>
 *     <DataPlateField label="Nº de série" mono>1A0457712</DataPlateField>
 *     <DataPlateField label="Cliente">Farmacêutica Ipê</DataPlateField>
 *   </DataPlate>
 *   <PeekSection title="Últimos eventos">...</PeekSection>
 * </Peek>
 */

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
  /** Record title ("Certificado nº 0116/2026"). Names the dialog. */
  title: ReactNode;
  /** Glyph before the title (the record type's metrology icon). */
  icon?: ReactNode;
  /** Small label above the title. Default "Prévia". */
  eyebrow?: string;
  /** Status line under the title (pills, instrument, customer). */
  description?: ReactNode;
  /** Action row (the record's primary action first, then secondary ones). */
  actions?: ReactNode;
  /** Opens the full record (header "Abrir ↵" button and Enter on the drawer). */
  onOpenRecord?: () => void;
  /** Label of the open-record button. Default "Abrir". */
  openLabel?: string;
  /** J/K or ↓/↑ while the drawer has focus: 1 = next row, -1 = previous. */
  onNavigate?: (direction: 1 | -1) => void;
  /** Where focus goes on close. Default: what was focused before opening. */
  returnFocus?: RefObject<HTMLElement | null> | (() => HTMLElement | null);
  /** Modal: backdrop, focus trap, outside click closes. Default false. */
  modal?: boolean;
  /** `default` 26 rem, `wide` 34 rem (an evidence table). Full width on phones. */
  size?: "default" | "wide";
  className?: string;
  /** Body: plate, release state, last events... */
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
    // Only keys pressed on the drawer's own surface: a focused button or
    // field inside keeps its native Enter/Space.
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
                  {/* A key hint means nothing on a phone or a touch screen. */}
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
                {/* The status pill here is a tab stop and opens on tap (no row link around it). */}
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

/** A titled block inside the peek body ("Liberação ao cliente", "Últimos eventos"). */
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
