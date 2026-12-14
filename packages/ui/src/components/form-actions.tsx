import { t } from "@lingui/core/macro";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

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
  pending?: boolean;
  submitDisabled?: boolean;
  status?: ReactNode;
  sticky?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-slot="form-actions"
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
