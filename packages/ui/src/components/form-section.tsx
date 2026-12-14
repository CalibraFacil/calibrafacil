import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Fieldset, FieldsetLegend } from "./fieldset";

export function FormSection({
  title,
  description,
  disabled,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "title" | "children" | "className"> & {
  title: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Fieldset
      data-slot="form-section"
      {...props}
      render={<fieldset disabled={disabled} />}
      disabled={disabled}
      className={cn(
        "grid min-w-0 gap-x-10 gap-y-4 border-border py-8 first:pt-0 not-first:border-t lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <FieldsetLegend className="font-semibold text-base tracking-tight sm:text-sm">
          {title}
        </FieldsetLegend>
        {description ? (
          <p className="text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 max-w-2xl flex-col gap-5">{children}</div>
    </Fieldset>
  );
}

export function FormRow({
  columns = 2,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  columns?: 2 | 3;
}) {
  return (
    <div
      data-slot="form-row"
      {...props}
      className={cn(
        "grid min-w-0 gap-5",
        columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
