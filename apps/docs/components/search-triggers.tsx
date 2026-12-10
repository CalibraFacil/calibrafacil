"use client";

import { Search } from "lucide-react";
import { useSearchContext } from "fumadocs-ui/contexts/search";
import { useTranslations } from "fumadocs-ui/contexts/i18n";

// The two search buttons of the layout (the icon in the mobile header, the
// field in the sidebar), replacing fumadocs' own so that they carry what
// theirs lacks: `aria-keyshortcuts` (the hotkey is Ctrl+K or Cmd+K,
// fumadocs' SearchProvider), and a name that is just "Buscar": the keys drawn
// inside the field are a hint for the eye and hidden from the name
// ("Buscar Ctrl K" is not what the button is called).
const SHORTCUTS = "Control+K Meta+K";

type TriggerProps = { hideIfDisabled?: boolean; className?: string };

/** The icon button of the mobile header. */
export function SearchIconTrigger({ hideIfDisabled, className }: TriggerProps) {
  const { setOpenSearch, enabled } = useSearchContext();
  const t = useTranslations();
  if (hideIfDisabled && !enabled) return null;
  return (
    <button
      type="button"
      data-search=""
      aria-label={t.searchOpen}
      aria-keyshortcuts={SHORTCUTS}
      onClick={() => setOpenSearch(true)}
      className={`inline-flex size-8 items-center justify-center rounded-lg text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground focus-visible:outline-2 focus-visible:outline-fd-primary [&_svg]:size-4.5 ${className ?? ""}`}
    >
      <Search aria-hidden="true" />
    </button>
  );
}

/** The field-shaped button of the sidebar. */
export function SearchFieldTrigger({
  hideIfDisabled,
  className,
}: TriggerProps) {
  const { enabled, hotKey, setOpenSearch } = useSearchContext();
  const t = useTranslations();
  if (hideIfDisabled && !enabled) return null;
  return (
    <button
      type="button"
      data-search-full=""
      aria-keyshortcuts={SHORTCUTS}
      onClick={() => setOpenSearch(true)}
      className={`inline-flex items-center gap-2 rounded-lg border bg-fd-secondary/50 p-1.5 ps-2 text-sm text-fd-muted-foreground transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground ${className ?? ""}`}
    >
      <Search className="size-4" aria-hidden="true" />
      {t.search}
      <span aria-hidden="true" className="ms-auto inline-flex gap-0.5">
        {hotKey.map((key) => (
          <kbd
            key={typeof key.key === "string" ? key.key : "modifier"}
            className="rounded-md border bg-fd-background px-1.5"
          >
            {key.display}
          </kbd>
        ))}
      </span>
    </button>
  );
}
