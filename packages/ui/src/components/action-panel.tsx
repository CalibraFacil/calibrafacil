import { t } from "@lingui/core/macro";
import { EllipsisIcon } from "lucide-react";
import {
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "./command";
import { Kbd, KbdGroup } from "./kbd";
import {
  hasCommandModifier,
  matchesShortcut,
  type Shortcut,
  shortcutTokens,
  useIsMacPlatform,
  useWindowKeydown,
} from "./keyboard";
import { Popover, PopoverPopup, PopoverTrigger } from "./popover";

export type { Shortcut };

export type ActionPanelAction = {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: Shortcut;
  onSelect: () => void;
  disabledReason?: string;
  destructive?: boolean;
  section?: string;
  keywords?: ReadonlyArray<string>;
};

export type ActionPanelProps = {
  actions: ReadonlyArray<ActionPanelAction>;
  primaryId?: string;
  label?: string;
  trigger?: ReactElement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  hotkey?: Shortcut;
  bindShortcuts?: boolean;
  placeholder?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
  hideShortcuts?: boolean;
};

function isBindable(shortcut: Shortcut | undefined): shortcut is Shortcut {
  return (
    shortcut !== undefined && (shortcut.mod === true || shortcut.alt === true)
  );
}

function orderActions(
  actions: ReadonlyArray<ActionPanelAction>,
  primaryId: string | undefined,
) {
  const primary = actions.find((action) => action.id === primaryId);
  const rest = actions.filter((action) => action !== primary);
  const sections: Array<{
    heading: string | undefined;
    items: ActionPanelAction[];
  }> = [];
  for (const action of rest.filter((item) => !item.destructive)) {
    const existing = sections.find(
      (section) => section.heading === action.section,
    );
    if (existing) existing.items.push(action);
    else sections.push({ heading: action.section, items: [action] });
  }
  sections.sort(
    (a, b) => Number(a.heading !== undefined) - Number(b.heading !== undefined),
  );
  const destructive = rest.filter((item) => item.destructive);
  return { primary, sections, destructive };
}

function ShortcutHint({ tokens }: { tokens: string[] }) {
  return (
    <KbdGroup aria-hidden="true" className="ms-auto self-center">
      {tokens.map((token) => (
        <Kbd key={token}>{token}</Kbd>
      ))}
    </KbdGroup>
  );
}

export function ActionPanel({
  actions,
  primaryId,
  label = t`Ações`,
  trigger,
  open,
  defaultOpen = false,
  onOpenChange,
  hotkey,
  bindShortcuts = false,
  placeholder = t`Buscar ações…`,
  align = "end",
  side = "bottom",
  className,
  hideShortcuts = false,
}: ActionPanelProps) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const isOpen = open ?? innerOpen;
  const mac = useIsMacPlatform();

  const setOpen = (next: boolean) => {
    if (open === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  const run = (action: ActionPanelAction) => {
    if (action.disabledReason !== undefined) return;
    setOpen(false);
    action.onSelect();
  };

  const findByShortcut = (
    event: Pick<
      KeyboardEvent,
      "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
    >,
  ) =>
    actions.find(
      (action) =>
        isBindable(action.shortcut) && matchesShortcut(event, action.shortcut),
    );

  useWindowKeydown((event) => {
    if (event.defaultPrevented) return;
    if (hotkey !== undefined && !isOpen && matchesShortcut(event, hotkey)) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!bindShortcuts || isOpen) return;
    if (!hasCommandModifier(event)) return;
    const action = findByShortcut(event);
    if (action === undefined || action.disabledReason !== undefined) return;
    if (action.destructive) return;
    event.preventDefault();
    action.onSelect();
  });

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!hasCommandModifier(event)) return;
    const action = findByShortcut(event);
    if (action === undefined) return;
    event.preventDefault();
    run(action);
  };

  const { primary, sections, destructive } = orderActions(actions, primaryId);
  const searchTarget = label.toLowerCase();

  const renderItem = (action: ActionPanelAction, isPrimary: boolean) => {
    const unavailable = action.disabledReason !== undefined;
    const tokens = isPrimary
      ? ["↵"]
      : isBindable(action.shortcut)
        ? shortcutTokens(action.shortcut, mac)
        : [];
    const shortcut = tokens.join(" ");
    return (
      <CommandItem
        className={cn(
          "min-h-9 items-start gap-2.5 rounded-md py-2 sm:min-h-8",
          action.destructive &&
            "text-destructive-foreground data-[selected=true]:bg-destructive/8 data-[selected=true]:text-destructive-foreground dark:data-[selected=true]:bg-destructive/16",
          unavailable && "cursor-not-allowed data-[selected=true]:bg-accent/64",
        )}
        data-unavailable={unavailable || undefined}
        key={action.id}
        keywords={
          action.keywords === undefined ? undefined : [...action.keywords]
        }
        onSelect={() => run(action)}
        value={`${action.id} ${action.label}`}
      >
        {action.icon === undefined ? null : (
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 shrink-0 text-muted-foreground",
              action.destructive && "text-destructive-foreground",
              unavailable && "opacity-64",
            )}
          >
            {action.icon}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn("truncate", unavailable && "opacity-64")}>
            {action.label}
          </span>
          {unavailable ? (
            <span className="text-muted-foreground text-xs leading-4">
              <span className="sr-only">{t`Indisponível:`} </span>
              {action.disabledReason}
            </span>
          ) : null}
        </span>
        {tokens.length > 0 && !unavailable && !hideShortcuts ? (
          <ShortcutHint tokens={tokens} />
        ) : null}
        {tokens.length > 0 && !unavailable ? (
          <span className="sr-only">{t`, atalho ${shortcut}`}</span>
        ) : null}
      </CommandItem>
    );
  };

  return (
    <Popover onOpenChange={(next) => setOpen(next)} open={isOpen}>
      <PopoverTrigger
        render={
          trigger ?? (
            <Button aria-label={label} size="icon" variant="outline">
              <EllipsisIcon />
            </Button>
          )
        }
      />
      <PopoverPopup
        align={align}
        className={cn(
          "w-[min(22rem,calc(100vw-2rem))] gap-0 overflow-hidden rounded-xl p-0 before:rounded-[calc(var(--radius-xl)-1px)]",
          className,
        )}
        data-slot="action-panel"
        side={side}
      >
        <Command label={label} loop onKeyDown={handlePanelKeyDown}>
          <CommandInput
            aria-label={t`Buscar em ${searchTarget}`}
            placeholder={placeholder}
          />
          <CommandList className="max-h-[min(22rem,var(--available-height,22rem))] p-1.5">
            <CommandEmpty>{t`Nenhuma ação encontrada.`}</CommandEmpty>
            {primary === undefined ? null : (
              <CommandGroup>{renderItem(primary, true)}</CommandGroup>
            )}
            {sections.map((section) => (
              <CommandGroup
                heading={section.heading}
                key={section.heading ?? "__ungrouped"}
              >
                {section.items.map((action) => renderItem(action, false))}
              </CommandGroup>
            ))}
            {destructive.length === 0 ? null : (
              <>
                <CommandSeparator />
                <CommandGroup>
                  {destructive.map((action) => renderItem(action, false))}
                </CommandGroup>
              </>
            )}
          </CommandList>
          {hideShortcuts ? null : (
            <div
              aria-hidden="true"
              className="flex items-center gap-4 border-t bg-muted/72 px-3 py-2 text-muted-foreground text-xs"
            >
              <span className="flex items-center gap-1.5">
                <KbdGroup>
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd>
                </KbdGroup>
                {t`navegar`}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>↵</Kbd> {t`executar`}
              </span>
              <span className="flex items-center gap-1.5">
                {/* oxlint-disable-next-line calibra/no-unlocalized-strings */}
                <Kbd>Esc</Kbd> {t`fechar`}
              </span>
            </div>
          )}
        </Command>
      </PopoverPopup>
    </Popover>
  );
}
