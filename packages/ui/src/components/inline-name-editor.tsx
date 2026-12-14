import { useState, type ReactNode } from "react";

import { Button } from "./button";
import { Input } from "./input";
import { cn } from "../lib/utils";

export function InlineNameEditor({
  initialValue = "",
  label,
  placeholder,
  submitLabel,
  cancelLabel,
  hint,
  pending = false,
  maxLength,
  onSubmit,
  onCancel,
  className,
}: {
  initialValue?: string;
  label: string;
  placeholder?: string;
  submitLabel: ReactNode;
  cancelLabel: ReactNode;
  hint?: ReactNode;
  pending?: boolean;
  maxLength?: number;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  className?: string;
}) {
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();
  const unchanged = trimmed === initialValue.trim();
  const submit = () => {
    if (pending) return;
    if (!trimmed) return;
    if (unchanged) {
      onCancel();
      return;
    }
    onSubmit(trimmed);
  };

  return (
    <form
      data-slot="inline-name-editor"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Input
          autoFocus
          aria-label={label}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          readOnly={pending}
          aria-busy={pending || undefined}
          className="min-w-0 flex-1 basis-56"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              if (!pending) onCancel();
            }
          }}
        />
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button type="submit" size="sm" loading={pending} disabled={!trimmed}>
            {submitLabel}
          </Button>
        </div>
      </div>
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </form>
  );
}
