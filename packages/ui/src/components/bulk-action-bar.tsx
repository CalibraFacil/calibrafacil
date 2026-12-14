import { t } from "@lingui/core/macro";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { Kbd } from "./kbd";

export function BulkActionBar({
  count,
  label,
  children,
  onClear,
  className,
}: {
  count: number;
  label: string;
  children?: ReactNode;
  onClear: () => void;
  className?: string;
}) {
  if (count === 0) return null;
  return (
    <div
      role="toolbar"
      aria-label={t`Ações na seleção`}
      data-slot="bulk-action-bar"
      className={cn(
        "fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-1 rounded-xl border bg-popover p-1 ps-3 text-popover-foreground text-sm shadow-lg/5",
        "transition-[translate,opacity] duration-150 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none",
        className,
      )}
    >
      <span
        aria-live="polite"
        className="whitespace-nowrap pe-1 font-medium tabular-nums"
        data-slot="bulk-action-count"
      >
        {label}
      </span>
      <span aria-hidden className="mx-1 h-5 w-px bg-border" />
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {children}
      </div>
      <span aria-hidden className="mx-1 h-5 w-px bg-border" />
      <Button
        variant="ghost"
        size="sm"
        onClick={onClear}
        aria-label={t`Limpar seleção`}
        title={t`Limpar seleção`}
        className="gap-1.5 text-muted-foreground"
      >
        <Kbd aria-hidden className="max-sm:hidden pointer-coarse:hidden">
          {t`Esc`}
        </Kbd>
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
