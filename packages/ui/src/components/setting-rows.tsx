import { useRender } from "@base-ui/react/use-render";
import { mergeProps } from "@base-ui/react/merge-props";
import { ChevronRightIcon, type LucideIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "../lib/utils";

export function SettingsGroup({
  id,
  title,
  description,
  action,
  className,
  children,
}: {
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      id={id}
      aria-labelledby={title ? titleId : undefined}
      data-slot="settings-group"
      className={cn(
        "flex min-w-0 scroll-mt-16 flex-col gap-3 md:scroll-mt-4",
        className,
      )}
    >
      {title || action ? (
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 space-y-0.5">
            {title ? (
              <h2 id={titleId} className="font-semibold text-sm">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="text-pretty text-muted-foreground text-sm">
                {description}
              </p>
            ) : null}
          </div>
          {action ? (
            <div className="flex shrink-0 items-center gap-2">{action}</div>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function SettingsCard({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="settings-card"
      className={cn(
        "@container/settings min-w-0 divide-y overflow-hidden rounded-xl border bg-card",
        className,
      )}
      {...props}
    />
  );
}

type SettingRowIds = { labelId: string; helpId: string | undefined };

export function SettingRow({
  id,
  label,
  help,
  htmlFor,
  control,
  dimmed = false,
  nested = false,
  tone = "default",
  inline = false,
  className,
  children,
}: {
  id?: string;
  inline?: boolean;
  label: ReactNode;
  help?: ReactNode;
  htmlFor?: string;
  control?: ReactNode | ((ids: SettingRowIds) => ReactNode);
  dimmed?: boolean;
  nested?: boolean;
  tone?: "default" | "destructive";
  className?: string;
  children?: ReactNode;
}) {
  const labelId = useId();
  const generatedHelpId = useId();
  const helpId = help ? generatedHelpId : undefined;
  const renderedControl =
    typeof control === "function" ? control({ labelId, helpId }) : control;
  const LabelTag = htmlFor ? "label" : "span";
  return (
    <div
      id={id}
      data-slot="setting-row"
      data-dimmed={dimmed || undefined}
      data-nested={nested || undefined}
      className={cn(
        "relative min-w-0 scroll-mt-16 px-4 py-3.5 transition-colors duration-700 data-revealed:bg-accent motion-reduce:transition-none md:scroll-mt-4",
        nested &&
          "ps-9 before:absolute before:inset-y-0 before:start-5 before:w-px before:bg-border",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 gap-3 @md/settings:gap-6",
          inline
            ? "flex-row items-center justify-between"
            : "flex-col @md/settings:flex-row @md/settings:items-center @md/settings:justify-between",
        )}
      >
        <div
          className={cn("min-w-0 flex-1 space-y-0.5", dimmed && "opacity-64")}
        >
          <LabelTag
            id={labelId}
            htmlFor={htmlFor}
            className={cn(
              "block font-medium text-sm",
              htmlFor && "cursor-pointer",
              tone === "destructive" && "text-destructive-foreground",
            )}
          >
            {label}
          </LabelTag>
          {help ? (
            <p
              id={helpId}
              className="text-pretty text-muted-foreground text-sm"
            >
              {help}
            </p>
          ) : null}
        </div>
        {renderedControl ? (
          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 @md/settings:justify-end">
            {renderedControl}
          </div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function SettingValue({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="setting-value"
      className={cn(
        "text-pretty text-muted-foreground text-sm tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

export function SettingsEntry({
  icon: Icon,
  title,
  description,
  value,
  locked = false,
  render,
  className,
  ...props
}: Omit<useRender.ComponentProps<"a">, "title"> & {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  value?: ReactNode;
  locked?: boolean;
}) {
  const content = (
    <>
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block font-medium text-sm",
            locked && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        {description ? (
          <span className="block text-pretty text-muted-foreground text-sm">
            {description}
          </span>
        ) : null}
        {value ? (
          <span className="mt-0.5 block truncate text-foreground/80 text-sm tabular-nums sm:hidden">
            {value}
          </span>
        ) : null}
      </span>
      {value ? (
        <span className="ms-auto max-w-[45%] shrink-0 truncate text-end text-muted-foreground text-sm tabular-nums max-sm:hidden">
          {value}
        </span>
      ) : null}
      {locked ? null : (
        <ChevronRightIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground/72 rtl:rotate-180"
        />
      )}
    </>
  );
  const defaultProps = {
    "data-slot": "settings-entry",
    "data-locked": locked || undefined,
    className: cn(
      "flex min-h-14 min-w-0 items-center gap-3 px-4 py-3 outline-none",
      locked
        ? "text-muted-foreground [&>[aria-hidden]]:opacity-64"
        : "transition-colors hover:bg-accent/48 focus-visible:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      className,
    ),
    children: content,
  };
  return useRender({
    defaultTagName: locked ? "div" : "a",
    props: mergeProps<"a">(defaultProps, props),
    render: locked ? undefined : render,
  });
}
