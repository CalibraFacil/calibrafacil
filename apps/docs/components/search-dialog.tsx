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

function Highlighted({ content }: { content: string }) {
  let offset = 0;
  const parts: ReactNode[] = [];
  for (const part of content.split(/(<mark>.*?<\/mark>)/g)) {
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

export function DocsSearchDialog(props: SharedProps) {
  const lang = useLang();
  const text = docsStrings[lang];
  const { search, setSearch, query } = useDocsSearch({
    client: docsSearchClients[lang],
  });
  const results = Array.isArray(query.data) ? query.data : null;
  const items = useMemo(
    () => results?.map((result) => toListItem(result, lang)) ?? null,
    [results, lang],
  );
  const hasResults = items !== null && items.length > 0;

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

  const opener = useRef<HTMLElement | null>(null);
  const chosen = useRef(false);

  return (
    <SearchDialog
      search={search}
      onSearchChange={setSearch}
      isLoading={query.isLoading}
      onSelect={(item) => {
        if (item.type === "action") return;
        chosen.current = true;
        focusDestination(item.url);
      }}
      {...props}
    >
      <SearchDialogOverlay />
      <SearchDialogContent
        onOpenAutoFocus={() => {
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
