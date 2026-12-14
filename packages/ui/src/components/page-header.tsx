import { t } from "@lingui/core/macro";
import { ChevronLeftIcon, EllipsisIcon, type LucideIcon } from "lucide-react";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "./menu";
import { Tabs, TabsList, TabsTab } from "./tabs";

export type PageAction = {
  label: string;
  icon?: LucideIcon;
  onClick?: () => void;
  render?: ReactElement;
  disabled?: boolean;
  destructive?: boolean;
  id?: string;
};

export type PageMetaItem = {
  label: ReactNode;
  icon?: LucideIcon;
  tone?: SignalTone;
  id?: string;
};

export type PageHeaderProps = {
  title: ReactNode;
  titleAdornment?: ReactNode;
  media?: ReactNode;
  description?: ReactNode;
  meta?: ReadonlyArray<PageMetaItem>;
  primaryAction?: ReactNode;
  actions?: ReadonlyArray<PageAction>;
  menuActions?: ReadonlyArray<PageAction>;
  back?: { label: string; render: ReactElement };
  tabs?: ReactNode;
  className?: string;
};

const NO_ACTIONS: ReadonlyArray<PageAction> = [];

function actionKey(action: PageAction) {
  return action.id ?? action.label;
}

function PageActionMenuItem({
  action,
  className,
}: {
  action: PageAction;
  className?: string;
}) {
  return (
    <MenuItem
      className={className}
      disabled={action.disabled}
      onClick={action.onClick}
      render={action.render}
      variant={action.destructive ? "destructive" : "default"}
    >
      {action.icon ? <action.icon /> : null}
      {action.label}
    </MenuItem>
  );
}

export function PageHeader({
  title,
  titleAdornment,
  media,
  description,
  meta,
  primaryAction,
  actions = NO_ACTIONS,
  menuActions = NO_ACTIONS,
  back,
  tabs,
  className,
}: PageHeaderProps) {
  const hasOverflow = actions.length > 0 || menuActions.length > 0;

  return (
    <header
      data-slot="page-header"
      className={cn("flex min-w-0 flex-col gap-4", className)}
    >
      {back ? (
        <Button
          variant="link"
          size="sm"
          render={back.render}
          className="-ms-0.5 h-auto w-fit gap-1 p-0 text-muted-foreground hover:text-foreground sm:h-auto"
        >
          <ChevronLeftIcon aria-hidden />
          {back.label}
        </Button>
      ) : null}
      <div className="flex min-w-0 flex-col gap-x-6 gap-y-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {media ? (
            <div className="flex size-10 shrink-0 items-center justify-center">
              {media}
            </div>
          ) : null}
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="min-w-0 text-balance font-heading font-semibold text-xl tracking-tight sm:text-2xl">
                {title}
              </h1>
              {titleAdornment}
            </div>
            {description ? (
              <p className="mt-1 max-w-3xl text-pretty text-muted-foreground text-sm">
                {description}
              </p>
            ) : null}
            {meta && meta.length > 0 ? <PageMeta items={meta} /> : null}
          </div>
        </div>
        {primaryAction || hasOverflow ? (
          <div
            data-slot="page-header-actions"
            className="flex shrink-0 items-center gap-2 max-sm:flex-row-reverse max-sm:justify-end"
          >
            {actions.map((action) => (
              <Button
                key={actionKey(action)}
                variant={action.destructive ? "destructive-outline" : "outline"}
                className="max-sm:hidden"
                disabled={action.disabled}
                onClick={action.onClick}
                render={action.render}
              >
                {action.icon ? <action.icon /> : null}
                {action.label}
              </Button>
            ))}
            {hasOverflow ? (
              <Menu>
                <MenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={t`Mais ações`}
                      className={cn(menuActions.length === 0 && "sm:hidden")}
                    />
                  }
                >
                  <EllipsisIcon />
                </MenuTrigger>
                <MenuPopup align="end">
                  {actions.map((action) => (
                    <PageActionMenuItem
                      key={actionKey(action)}
                      action={action}
                      className="sm:hidden"
                    />
                  ))}
                  {actions.length > 0 && menuActions.length > 0 ? (
                    <MenuSeparator className="sm:hidden" />
                  ) : null}
                  {menuActions.map((action) => (
                    <PageActionMenuItem
                      key={actionKey(action)}
                      action={action}
                    />
                  ))}
                </MenuPopup>
              </Menu>
            ) : null}
            {primaryAction}
          </div>
        ) : null}
      </div>
      {tabs}
    </header>
  );
}

export function PageMeta({
  items,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  items: ReadonlyArray<PageMetaItem>;
}) {
  return (
    <div
      data-slot="page-meta"
      className={cn(
        "-mx-1 mt-1.5 overflow-hidden px-1 text-muted-foreground text-sm tabular-nums",
        className,
      )}
      {...props}
    >
      <div className="-ms-4 flex flex-wrap items-center gap-y-1">
        {items.map((item, index) => (
          <span
            key={item.id ?? index}
            data-slot="page-meta-item"
            className={cn(
              "inline-flex min-w-0 items-center",
              item.tone && item.tone !== "neutral" && "font-medium",
              item.tone && STATUS_TONE[item.tone].text,
            )}
          >
            <span
              aria-hidden
              className="w-4 shrink-0 text-center font-normal text-muted-foreground/48"
            >
              ·
            </span>
            <span className="inline-flex min-w-0 items-center gap-1.5">
              {item.icon ? (
                <item.icon aria-hidden className="size-4 shrink-0 opacity-80" />
              ) : item.tone ? (
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    STATUS_TONE[item.tone].dot,
                  )}
                />
              ) : null}
              {item.label}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export type PageTab = {
  value: string;
  label: ReactNode;
  count?: number;
  render?: ReactElement;
  id?: string;
  controls?: string;
};

export function PageTabs({
  value,
  onValueChange,
  items,
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  onValueChange?: (value: string) => void;
  items: ReadonlyArray<PageTab>;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      className={cn(
        "-mb-px gap-0 overflow-x-auto border-b [scrollbar-width:none]",
        className,
      )}
    >
      <TabsList variant="underline" aria-label={ariaLabel} className="py-0!">
        {items.map((item) => (
          <TabsTab
            key={item.value}
            value={item.value}
            render={item.render}
            id={item.id}
            aria-controls={item.controls}
            nativeButton={item.render ? false : undefined}
            aria-current={
              item.render && item.value === value ? "page" : undefined
            }
            className="h-10! grow-0 px-2 text-sm hover:bg-transparent! hover:text-foreground focus-visible:ring-inset data-active:text-foreground sm:h-10! sm:px-2.5"
          >
            {item.label}
            {item.count !== undefined ? " " : null}
            {item.count !== undefined ? (
              <span className="font-normal text-muted-foreground text-xs tabular-nums">
                {item.count}
              </span>
            ) : null}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}
