import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";

export function DetailsSection({
  title,
  action,
  className,
  children,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section
      data-slot="details-section"
      className={cn("flex min-w-0 flex-col gap-2", className)}
      {...props}
    >
      <div className="flex min-h-7 items-center justify-between gap-2 px-0.5">
        <h2 className="font-medium text-muted-foreground text-sm">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DetailsList({ className, ...props }: ComponentProps<"dl">) {
  return (
    <dl
      data-slot="details-list"
      className={cn(
        "flex min-w-0 flex-col rounded-xl border bg-card not-dark:bg-clip-padding px-3.5 text-card-foreground text-sm shadow-xs/5",
        "*:not-last:border-b",
        className,
      )}
      {...props}
    />
  );
}

export function DetailsItem({
  label,
  icon: Icon,
  mono = false,
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  label: ReactNode;
  icon?: LucideIcon;
  mono?: boolean;
  children?: ReactNode;
}) {
  const isEmpty =
    children === null ||
    children === undefined ||
    children === false ||
    children === "";
  return (
    <div
      data-slot="details-item"
      {...props}
      className={cn(
        "grid min-h-11 grid-cols-[minmax(6rem,2fr)_minmax(0,3fr)] items-center gap-3 py-2.5",
        className,
      )}
    >
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "flex min-w-0 items-center gap-2 break-words",
          mono && "font-mono text-[0.8125rem] tabular-nums",
        )}
      >
        {Icon ? (
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ) : null}
        {isEmpty ? (
          <span className="text-muted-foreground/72">—</span>
        ) : (
          <span className="min-w-0">{children}</span>
        )}
      </dd>
    </div>
  );
}
