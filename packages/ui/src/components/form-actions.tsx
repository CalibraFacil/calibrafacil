import { t } from "@lingui/core/macro";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

/**
 * The save bar of a page form: sticks to the bottom of the viewport while the
 * form is taller than the screen, so Save is always one click away. Cancel on
 * the left of the primary button; an optional `status` ("Alterações não
 * salvas", the last save time) on the far left.
 *
 * While sticky, the document gets a bottom `scroll-padding` (see
 * `@calibra-facil/ui/tokens.css`), so a field reached with Tab never ends up
 * hidden under the bar. Other props (`id`, `data-tour`, `aria-*`) go to the
 * bar's `<div>`.
 *
 * Pass `children` instead of the cancel/submit props for a custom set of
 * buttons. The submit button is `type="submit"`, so put the bar inside the
 * `<form>`.
 *
 * ```tsx
 * <FormActions onCancel={() => navigate({ to: ".." })} submitLabel="Salvar" pending={mutation.isPending} />
 * ```
 */
export function FormActions({
  onCancel,
  cancelLabel = t`Cancelar`,
  submitLabel = t`Salvar`,
  pending = false,
  submitDisabled = false,
  status,
  sticky = true,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  onCancel?: () => void;
  cancelLabel?: string;
  submitLabel?: string;
  /** Shows the spinner on the submit button and blocks a second submit. */
  pending?: boolean;
  submitDisabled?: boolean;
  status?: ReactNode;
  /** `false` for forms inside dialogs and sheets, which have their own footer. */
  sticky?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-slot="form-actions"
      // Read by the page's scroll-padding rule (tokens.css), so a field
      // focused with Tab scrolls clear of the sticky bar.
      data-sticky={sticky ? "" : undefined}
      {...props}
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 border-t bg-background/88 py-3 backdrop-blur-sm",
        sticky && "sticky bottom-0 z-20 mt-2",
        className,
      )}
    >
      {status ? (
        <div className="me-auto min-w-0 text-muted-foreground text-sm">
          {status}
        </div>
      ) : null}
      {children ?? (
        <>
          {onCancel ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              disabled={pending}
              className="max-sm:flex-1"
            >
              {cancelLabel}
            </Button>
          ) : null}
          <Button
            type="submit"
            loading={pending}
            disabled={submitDisabled}
            className="max-sm:flex-1"
          >
            {submitLabel}
          </Button>
        </>
      )}
    </div>
  );
}
