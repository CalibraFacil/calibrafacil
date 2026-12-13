"use client";

import type { SortedResult } from "fumadocs-core/search";
import { useDocsSearch } from "fumadocs-core/search/client";
import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogListItem,
  SearchDialogOverlay,
  useSearchList,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import Link from "fumadocs-core/link";
import { useI18n } from "fumadocs-ui/contexts/i18n";
import { ArrowUpRight } from "lucide-react";
import {
  Fragment,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";

import { activeOption } from "@/lib/active-option";
import { defaultLanguage, isLang, langPrefix, type Lang } from "@/lib/i18n";
import { docsSearchClients } from "@/lib/search-client";
import {
  destinationOf,
  normalizePathname,
  resultsStatus,
} from "@/lib/search-dialog-model";
import { developmentPath, docsBasePath, selfHostingPath } from "@/lib/site";
import { docsStrings, uiTranslations } from "@/lib/translations";

/** The language of the page the dialog opens on (fumadocs' provider has it). */
function useLang(): Lang {
  const { locale } = useI18n();
  return locale !== undefined && isLang(locale) ? locale : defaultLanguage;
}

const LIST_ID = "docs-search-results";

const optionId = (resultId: string) => `${LIST_ID}-${resultId}`;

type ListItemProps = ComponentProps<typeof SearchDialogListItem>;
type ListItem = NonNullable<
  ComponentProps<typeof SearchDialogList>["items"]
>[number];

/**
 * Renders nothing for the result that is not highlighted. For the one that is,
 * it publishes its id (activeOption) from a ref callback: it runs when the
 * highlight moves here, which is when the input has to point at it.
 */
function ActiveOptionMarker({ resultId }: { resultId: string }) {
  const { active } = useSearchList();
  if (active !== resultId) return null;
  return (
    <span
      hidden
      ref={() => {
        activeOption.set(optionId(resultId));
      }}
    />
  );
}

/**
 * A result as an option of the results listbox (the base item is a bare
 * button). fumadocs calls this as a function, not as a component: no hooks
 * here, the marker is the component.
 *
 * An option is not a tab stop: the arrow keys move the highlight
 * (`aria-activedescendant` on the input points at it) and Enter opens it, so
 * Tab goes from the field to the close button instead of through every result.
 */
function ResultOption(props: ListItemProps) {
  return (
    <>
      <SearchDialogListItem
        {...props}
        role="option"
        tabIndex={-1}
        id={optionId(props.item.id)}
      />
      <ActiveOptionMarker resultId={props.item.id} />
    </>
  );
}

/**
 * After a result is chosen the dialog closes and the router moves to its page,
 * and focus would be left on the body. It goes to the new page's title (or to
 * the heading the result names) once the page is there: the router changes the
 * pathname when the new page renders.
 */
function focusDestination(url: string) {
  const { pathname, id } = destinationOf(url, docsBasePath);
  let attempts = 0;
  const attempt = () => {
    if (normalizePathname(window.location.pathname) === pathname) {
      const target =
        (id === null ? null : document.getElementById(id)) ??
        document.querySelector<HTMLElement>("#nd-page h1") ??
        document.getElementById("nd-page");
      if (target) {
        // A heading is not focusable by itself; -1 lets a script focus it.
        if (!target.hasAttribute("tabindex")) {
          target.setAttribute("tabindex", "-1");
        }
        target.focus();
        return;
      }
    }
    attempts += 1;
    if (attempts < 40) window.setTimeout(attempt, 50);
  };
  window.setTimeout(attempt, 50);
}

/** The visible button that opens the search: where focus goes back to when the page had none. */
function searchTrigger(): HTMLElement | null {
  const triggers = document.querySelectorAll<HTMLElement>(
    "button[data-search-full], button[data-search]",
  );
  for (const trigger of triggers) {
    if (
      trigger.getClientRects().length > 0 &&
      getComputedStyle(trigger).visibility !== "hidden"
    ) {
      return trigger;
    }
  }
  return null;
}

/** The text of a result with its `<mark>`ed words (lib/search-client.ts) as the list shows them. */
function Highlighted({ content }: { content: string }) {
  let offset = 0;
  const parts: ReactNode[] = [];
  for (const part of content.split(/(<mark>.*?<\/mark>)/g)) {
    // Where the part starts in the text: no two parts share it.
    const key = offset;
    offset += part.length;
    parts.push(
      part.startsWith("<mark>") ? (
        <span key={key} className="text-fd-primary underline">
          {part.slice("<mark>".length, -"</mark>".length)}
        </span>
      ) : (
        <Fragment key={key}>{part}</Fragment>
      ),
    );
  }
  return <>{parts}</>;
}

/**
 * A result that leaves the docs (a card to the guides in the repository), as
 * the list shows it: its trail says where it goes ("Repositório (GitHub)", in
 * the place of the docs' name), the arrow says it opens another site, and the
 * name a screen reader gives it says in which tab.
 */
function ExternalResult({
  result,
  lang,
}: {
  result: SortedResult;
  lang: Lang;
}) {
  const isPage = result.type === "page";
  return (
    <>
      <div className="inline-flex items-center text-fd-muted-foreground text-xs empty:hidden">
        {result.breadcrumbs?.join(" › ")}
      </div>
      {!isPage && (
        <div
          role="none"
          className="absolute inset-s-3 inset-y-0 w-px bg-fd-border"
        />
      )}
      <div
        className={`min-w-0 ${
          isPage ? "font-medium" : "ps-4 text-fd-popover-foreground/80"
        }`}
      >
        <Highlighted content={result.content} />
        <ArrowUpRight
          aria-hidden="true"
          className="ms-1 inline size-3.5 align-text-top text-fd-muted-foreground"
        />
        <span className="sr-only"> {docsStrings[lang].opensInNewTab}</span>
      </div>
    </>
  );
}

/**
 * A result as a row of the list. One that leaves the docs is an action of the
 * list, not a link for fumadocs to open: fumadocs opens an external result
 * with `window.open(url, "_blank")`, which hands the new tab a reference to
 * this page (`window.opener`), and focuses it. The action opens it with
 * `noopener` and nothing else.
 */
function toListItem(result: SortedResult, lang: Lang): ListItem {
  if (!("external" in result) || result.external !== true) return result;
  return {
    id: result.id,
    type: "action",
    node: <ExternalResult result={result} lang={lang} />,
    onSelect: () => {
      window.open(result.url, "_blank", "noopener");
    },
  };
}

/**
 * What the list says when nothing matched: a reader looking for how to host
 * the system or for the code's design is pointed at the two sections for
 * people who run and change it.
 */
function NoResults() {
  const lang = useLang();
  const text = docsStrings[lang];
  const linkClass = "font-medium text-fd-primary underline underline-offset-2";
  return (
    <div className="px-4 py-10 text-center text-sm text-fd-muted-foreground">
      <p>{uiTranslations[lang].searchNoResult}</p>
      <p className="mt-2">
        {text.noResultsHint}{" "}
        <Link
          href={`${langPrefix(lang)}${selfHostingPath}`}
          className={linkClass}
        >
          {text.noResultsHostingLink}
        </Link>{" "}
        {text.noResultsAnd}{" "}
        <Link
          href={`${langPrefix(lang)}${developmentPath}`}
          className={linkClass}
        >
          {text.noResultsArchitectureLink}
        </Link>
        .
      </p>
    </div>
  );
}

/** Search over the static index exported with the docs, ranked by title first (lib/search-client.ts). */
export function DocsSearchDialog(props: SharedProps) {
  const lang = useLang();
  const text = docsStrings[lang];
  const { search, setSearch, query } = useDocsSearch({
    client: docsSearchClients[lang],
  });
  const results = Array.isArray(query.data) ? query.data : null;
  // The same array until the results change: the list puts the highlight back
  // on the first row whenever it gets a new one.
  const items = useMemo(
    () => results?.map((result) => toListItem(result, lang)) ?? null,
    [results, lang],
  );
  const hasResults = items !== null && items.length > 0;

  // The highlighted result, as the input's active descendant: only while that
  // result is in the list.
  const highlighted = useSyncExternalStore(
    activeOption.subscribe,
    activeOption.get,
    () => null,
  );
  const activeDescendant = items?.some(
    (item) => optionId(item.id) === highlighted,
  )
    ? (highlighted ?? undefined)
    : undefined;

  // Focus goes back to what opened the dialog, whether the click on the
  // search button or Ctrl+K from the page (the button then), unless a result
  // was chosen: that moves to another page.
  const opener = useRef<HTMLElement | null>(null);
  const chosen = useRef(false);

  return (
    <SearchDialog
      search={search}
      onSearchChange={setSearch}
      isLoading={query.isLoading}
      onSelect={(item) => {
        // A card that leaves the docs is an action: it opened its own tab and
        // the dialog closed, and focus goes back to the opener like it does on
        // Esc. Only a page of the docs takes it away.
        if (item.type === "action") return;
        chosen.current = true;
        focusDestination(item.url);
      }}
      {...props}
    >
      <SearchDialogOverlay />
      <SearchDialogContent
        onOpenAutoFocus={() => {
          // Radix has not moved focus yet: this is the element that had it.
          chosen.current = false;
          opener.current =
            document.activeElement instanceof HTMLElement &&
            document.activeElement !== document.body
              ? document.activeElement
              : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (chosen.current) return;
          const target =
            opener.current?.isConnected === true
              ? opener.current
              : searchTrigger();
          target?.focus();
        }}
      >
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput
            aria-label={text.searchInputLabel}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={hasResults}
            aria-controls={hasResults ? LIST_ID : undefined}
            aria-activedescendant={activeDescendant}
          />
          {/* The visible label is "ESC": the name has to contain it. */}
          <SearchDialogClose aria-label={text.searchCloseLabel} />
          <p role="status" className="sr-only">
            {resultsStatus(
              search,
              query.isLoading,
              query.error !== undefined,
              results,
              lang,
            )}
          </p>
        </SearchDialogHeader>
        <SearchDialogList
          id={LIST_ID}
          {...(hasResults
            ? { role: "listbox", "aria-label": text.searchResultsLabel }
            : {})}
          items={items}
          Item={ResultOption}
          Empty={NoResults}
        />
      </SearchDialogContent>
    </SearchDialog>
  );
}
