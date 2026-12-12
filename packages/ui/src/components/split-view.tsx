/**
 * SplitView: list | detail | aside, the layout of every decision queue and
 * triage pipeline (spec §3.1, §3.4, principle 5 "decide in one place, with
 * the evidence beside the decision").
 *
 * Each pane scrolls on its own. Under `xl` the aside drops under the detail
 * (one scroller); under `md` only one pane shows: `mobilePane` picks it (the
 * list, or the detail once an item is selected).
 *
 * `useListNavigation` is the queue's keyboard: J/K (and ↓/↑) move the
 * selection, Home/End jump, Enter activates (open / primary action), Space
 * peeks. Selection is controlled (`selectedId` / `onSelect`) so it lives in the
 * URL (`?item=CAL-2026-0125`). With `global`, J/K also work when focus is
 * elsewhere on the page (not in a field).
 *
 * **Rows are text-only.** The list is an ARIA `listbox` and each row an
 * `option`; ARIA forbids interactive content (links, buttons, inputs) inside an
 * option, and a nested control would also take the tab stop and the Enter/Space
 * keys from the row. A row shows status, text and badges only. Everything you
 * can do to a row goes through the keys the list owns (Enter activates, Space
 * peeks) or the `ActionPanel` in the detail pane or the peek, never through a
 * control inside the row. When a row genuinely needs its own link or button,
 * build the list as a plain `ul` of links instead of using this hook.
 */

import {
  useId,
  useRef,
  type ComponentProps,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { cn } from "../lib/utils";
import {
  hasCommandModifier,
  isEditableTarget,
  useWindowKeydown,
} from "./keyboard";
import {
  type CssVarStyle,
  FOCUS_RING_CLASS,
  SELECTED_ROW_CLASS,
} from "./record-styles";

export type SplitViewProps = Omit<ComponentProps<"div">, "children"> & {
  list: ReactNode;
  detail: ReactNode;
  aside?: ReactNode;
  /** Accessible names of the panes. */
  listLabel: string;
  detailLabel: string;
  asideLabel?: string;
  /** CSS widths. Defaults: list 330px, aside 316px (spec §3.4). */
  listWidth?: string;
  asideWidth?: string;
  /** Which pane a phone shows. Default "list". */
  mobilePane?: "list" | "detail";
};

export function SplitView({
  list,
  detail,
  aside,
  listLabel,
  detailLabel,
  asideLabel = "Painel lateral",
  listWidth = "330px",
  asideWidth = "316px",
  mobilePane = "list",
  className,
  style,
  ...props
}: SplitViewProps) {
  const widths: CssVarStyle = {
    "--split-list": listWidth,
    "--split-aside": asideWidth,
  };
  return (
    <div
      className={cn(
        "grid h-full min-h-0 grid-cols-1 md:grid-cols-[var(--split-list)_minmax(0,1fr)]",
        aside !== undefined &&
          "xl:grid-cols-[var(--split-list)_minmax(0,1fr)_var(--split-aside)]",
        className,
      )}
      data-mobile-pane={mobilePane}
      data-slot="split-view"
      style={{ ...style, ...widths }}
      {...props}
    >
      <section
        aria-label={listLabel}
        className={cn(
          "relative min-h-0 overflow-y-auto overscroll-contain border-border md:border-e",
          mobilePane === "detail" && "max-md:hidden",
        )}
        data-slot="split-view-list"
      >
        {list}
      </section>
      <div
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain",
          aside !== undefined && "xl:contents",
          mobilePane === "list" && "max-md:hidden",
        )}
      >
        <section
          aria-label={detailLabel}
          className="relative min-w-0 xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain"
          data-slot="split-view-detail"
        >
          {detail}
        </section>
        {aside === undefined ? null : (
          <aside
            aria-label={asideLabel}
            className="relative min-w-0 border-border border-t bg-sidebar xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:border-s xl:border-t-0"
            data-slot="split-view-aside"
          >
            {aside}
          </aside>
        )}
      </div>
    </div>
  );
}

export type ListNavigationOptions = {
  /** Item ids in display order. */
  ids: ReadonlyArray<string>;
  /** The selected id (from the URL), or null. */
  selectedId: string | null | undefined;
  /** Select an item (write it to the URL). */
  onSelect: (id: string) => void;
  /** Enter on an item: open it / run its primary action. */
  onActivate?: (id: string) => void;
  /** Space on an item: open the peek. */
  onPeek?: (id: string) => void;
  /** Accessible name of the list ("Calibrações em revisão"). */
  label: string;
  /** J/K also work when focus is outside the list (not in a field or dialog). */
  global?: boolean;
  /** Wrap from the last item to the first. Default false. */
  loop?: boolean;
};

export type ListNavigation = {
  /** Spread on the list element (`ul`/`div`): listbox role, name, keys. */
  listProps: HTMLAttributes<HTMLElement> & {
    role: "listbox";
    ref: (element: HTMLElement | null) => void;
  };
  /**
   * Spread on each row: option role, roving tabindex, selection, click. The
   * row must not contain interactive children (see {@link SplitView}).
   */
  getItemProps: (id: string) => HTMLAttributes<HTMLElement> & {
    id: string;
    role: "option";
    tabIndex: number;
    "aria-selected": boolean;
    "data-selected": boolean;
    ref: (element: HTMLElement | null) => void;
  };
  /** Move the selection by `delta` rows (what J/K do). */
  move: (delta: 1 | -1) => void;
  /** Class for a row: hover fill, focus ring, and the selection fill + brand bar. */
  itemClassName: (selected: boolean) => string;
};

/** The DOM id of a row (stable, valid for `aria-activedescendant` and anchors). */
function domId(base: string, id: string): string {
  return `${base}-${id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

export function useListNavigation({
  ids,
  selectedId,
  onSelect,
  onActivate,
  onPeek,
  label,
  global = false,
  loop = false,
}: ListNavigationOptions): ListNavigation {
  const base = useId().replace(/:/g, "");
  const elements = useRef(new Map<string, HTMLElement>());
  const listRef = useRef<HTMLElement | null>(null);

  const current =
    selectedId != null && ids.includes(selectedId) ? selectedId : null;
  // The tab stop: the selected row, else the first one.
  const tabStop = current ?? ids[0] ?? null;

  const focusItem = (id: string) => {
    const element = elements.current.get(id);
    if (!element) return;
    element.focus({ preventScroll: true });
    if (typeof element.scrollIntoView === "function")
      element.scrollIntoView({ block: "nearest" });
  };

  const targetFor = (delta: number): string | null => {
    if (ids.length === 0) return null;
    if (current === null)
      return delta > 0 ? (ids[0] ?? null) : (ids.at(-1) ?? null);
    const index = ids.indexOf(current) + delta;
    if (index < 0) return loop ? (ids.at(-1) ?? null) : (ids[0] ?? null);
    if (index >= ids.length)
      return loop ? (ids[0] ?? null) : (ids.at(-1) ?? null);
    return ids[index] ?? null;
  };

  const select = (id: string | null, focus: boolean) => {
    if (id === null) return;
    if (id !== current) onSelect(id);
    if (focus) focusItem(id);
    else {
      const element = elements.current.get(id);
      if (element && typeof element.scrollIntoView === "function")
        element.scrollIntoView({ block: "nearest" });
    }
  };

  const focusInList = () =>
    typeof document !== "undefined" &&
    listRef.current !== null &&
    listRef.current.contains(document.activeElement);

  const move = (delta: 1 | -1) => select(targetFor(delta), focusInList());

  const handleListKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (hasCommandModifier(event) || isEditableTarget(event.target)) return;
    const focusedId = [...elements.current].find(
      ([, element]) => element === event.target,
    )?.[0];
    switch (event.key) {
      case "j":
      case "ArrowDown":
        event.preventDefault();
        select(targetFor(1), true);
        return;
      case "k":
      case "ArrowUp":
        event.preventDefault();
        select(targetFor(-1), true);
        return;
      case "Home":
        event.preventDefault();
        select(ids[0] ?? null, true);
        return;
      case "End":
        event.preventDefault();
        select(ids.at(-1) ?? null, true);
        return;
      case "Enter":
        if (focusedId !== undefined && onActivate) {
          event.preventDefault();
          if (focusedId !== current) onSelect(focusedId);
          onActivate(focusedId);
        }
        return;
      case " ":
        if (focusedId !== undefined && onPeek) {
          event.preventDefault();
          if (focusedId !== current) onSelect(focusedId);
          onPeek(focusedId);
        }
        return;
      default:
    }
  };

  useWindowKeydown((event) => {
    if (!global || event.defaultPrevented) return;
    if (
      hasCommandModifier(event) ||
      event.shiftKey ||
      isEditableTarget(event.target)
    )
      return;
    if (event.key !== "j" && event.key !== "k") return;
    // The list handles its own keys; a dialog (peek, confirmation) owns its keys.
    if (focusInList()) return;
    if (
      event.target instanceof Element &&
      event.target.closest("[role=dialog],[role=alertdialog]")
    )
      return;
    event.preventDefault();
    select(targetFor(event.key === "j" ? 1 : -1), false);
  });

  return {
    listProps: {
      role: "listbox",
      "aria-label": label,
      "aria-orientation": "vertical",
      onKeyDown: handleListKeyDown,
      ref: (element: HTMLElement | null) => {
        listRef.current = element;
      },
    },
    getItemProps: (id: string) => ({
      id: domId(base, id),
      role: "option",
      tabIndex: id === tabStop ? 0 : -1,
      "aria-selected": id === current,
      "data-selected": id === current,
      ref: (element: HTMLElement | null) => {
        if (element) elements.current.set(id, element);
        else elements.current.delete(id);
      },
      onClick: () => {
        if (id !== current) onSelect(id);
      },
    }),
    move,
    itemClassName: (selected: boolean) =>
      cn(
        "cursor-default transition-colors duration-100",
        FOCUS_RING_CLASS,
        selected ? SELECTED_ROW_CLASS : "hover:bg-accent",
      ),
  };
}
