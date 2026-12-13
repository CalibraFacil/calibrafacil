"use client";

import { Search } from "lucide-react";
import { useTranslations } from "fumadocs-ui/contexts/i18n";
import { useSearchContext } from "fumadocs-ui/contexts/search";

/** Opens the same search dialog as the header's search field. */
export function OpenSearchButton() {
  const { setOpenSearch } = useSearchContext();
  const t = useTranslations();
  return (
    <button
      type="button"
      onClick={() => setOpenSearch(true)}
      className="inline-flex items-center gap-1.5 rounded-lg border bg-fd-card px-3.5 py-2 text-sm font-medium text-fd-card-foreground shadow-xs transition-colors hover:bg-fd-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fd-primary"
    >
      <Search className="size-4" aria-hidden="true" />
      {t.search}
    </button>
  );
}
