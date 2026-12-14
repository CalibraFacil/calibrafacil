import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import type { ShortcutBinding } from "../lib/shortcuts";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { ShortcutKeys } from "./shortcuts";

const emptyMediaVariants = cva(
  "flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    compoundVariants: [
      { variant: "icon", size: "default", className: "size-9" },
      { variant: "icon", size: "sm", className: "size-8" },
    ],
    variants: {
      size: {
        default: "",
        sm: "",
      },
      variant: {
        default: "bg-transparent",
        icon: "relative flex shrink-0 items-center justify-center rounded-md border bg-card not-dark:bg-clip-padding text-foreground shadow-sm/5 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-md)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/6%)] [&_svg:not([class*='size-'])]:size-4.5",
      },
    },
  },
);

export function Empty({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center justify-center gap-6 text-balance px-6 py-12 text-center md:py-20",
        className,
      )}
      data-slot="empty"
      {...props}
    />
  );
}

export function EmptyHeader({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn(
        "flex max-w-sm flex-col items-center text-center",
        className,
      )}
      data-slot="empty-header"
      {...props}
    />
  );
}

export function EmptyMedia({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<"div"> &
  VariantProps<typeof emptyMediaVariants>): ReactElement {
  return (
    <div
      className={cn("relative", size === "sm" ? "mb-4" : "mb-6")}
      data-slot="empty-media"
      data-size={size}
      data-variant={variant}
    >
      {variant === "icon" && (
        <>
          <div
            aria-hidden="true"
            className={cn(
              emptyMediaVariants({ variant, size }),
              "pointer-events-none absolute bottom-px origin-bottom-left -translate-x-0.5 -rotate-10 scale-84 shadow-none",
            )}
          />
          <div
            aria-hidden="true"
            className={cn(
              emptyMediaVariants({ variant, size }),
              "pointer-events-none absolute bottom-px origin-bottom-right translate-x-0.5 rotate-10 scale-84 shadow-none",
            )}
          />
        </>
      )}
      <div
        className={cn(emptyMediaVariants({ variant, size }), className)}
        {...props}
      />
    </div>
  );
}

export type EmptyTitleElement = "h1" | "h2" | "h3" | "h4" | "div";

export function EmptyTitle({
  className,
  as: Element = "h3",
  ...props
}: ComponentProps<"h3"> & { as?: EmptyTitleElement }): ReactElement {
  return (
    <Element
      className={cn(
        "font-heading font-semibold text-lg tracking-tight",
        className,
      )}
      data-slot="empty-title"
      {...props}
    />
  );
}

export function EmptyDescription({
  className,
  ...props
}: ComponentProps<"p">): ReactElement {
  return (
    <div
      className={cn(
        "text-muted-foreground text-sm [&>a:hover]:text-primary [&>a]:underline [&>a]:underline-offset-4 [[data-slot=empty-title]+&]:mt-1",
        className,
      )}
      data-slot="empty-description"
      {...props}
    />
  );
}

export function EmptyContent({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn(
        "flex w-full min-w-0 max-w-sm flex-col items-center gap-4 text-balance text-sm",
        className,
      )}
      data-slot="empty-content"
      {...props}
    />
  );
}

export type EmptyStateAction = {
  label: ReactNode;
  onClick?: () => void;
  render?: ReactElement;
  shortcut?: ShortcutBinding;
  disabled?: boolean;
};

function EmptyStateButton({
  action,
  variant,
  size,
}: {
  action: EmptyStateAction;
  variant: "default" | "outline";
  size: "default" | "sm";
}): ReactElement {
  return (
    <Button
      type={action.render ? undefined : "button"}
      variant={variant}
      size={size === "sm" ? "sm" : "default"}
      onClick={action.onClick}
      disabled={action.disabled}
      {...(action.render ? { render: action.render } : {})}
    >
      {action.label}
      {action.shortcut ? (
        <ShortcutKeys
          aria-hidden
          binding={action.shortcut}
          className={cn(
            "ms-1 -me-1 pointer-coarse:hidden",
            variant === "default" &&
              "text-primary-foreground/72 [&_[data-slot=kbd]]:bg-primary-foreground/16 [&_[data-slot=kbd]]:text-primary-foreground",
          )}
        />
      ) : null}
    </Button>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  titleAs,
  description,
  actions,
  primaryAction,
  secondaryAction,
  size = "default",
  className,
  ...props
}: Omit<ComponentProps<"div">, "title" | "children"> & {
  icon?: LucideIcon;
  title: ReactNode;
  titleAs?: EmptyTitleElement;
  description?: ReactNode;
  actions?: ReactNode;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  size?: "default" | "sm";
}): ReactElement {
  const formulaActions =
    primaryAction || secondaryAction ? (
      <>
        {primaryAction ? (
          <EmptyStateButton
            action={primaryAction}
            variant="default"
            size={size}
          />
        ) : null}
        {secondaryAction ? (
          <EmptyStateButton
            action={secondaryAction}
            variant="outline"
            size={size}
          />
        ) : null}
      </>
    ) : null;
  const allActions = actions ?? formulaActions;
  return (
    <Empty
      data-size={size}
      {...props}
      className={cn(size === "sm" && "gap-4 px-4 py-8 md:py-10", className)}
    >
      <EmptyHeader>
        {Icon ? (
          <EmptyMedia variant="icon" size={size}>
            <Icon aria-hidden />
          </EmptyMedia>
        ) : null}
        <EmptyTitle as={titleAs} className={cn(size === "sm" && "text-base")}>
          {title}
        </EmptyTitle>
        {description ? (
          <EmptyDescription>{description}</EmptyDescription>
        ) : null}
      </EmptyHeader>
      {allActions ? (
        <EmptyContent className="flex-row flex-wrap justify-center gap-2">
          {allActions}
        </EmptyContent>
      ) : null}
    </Empty>
  );
}
