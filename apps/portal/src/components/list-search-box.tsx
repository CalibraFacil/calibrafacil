import { ListSearch } from "@calibra-facil/ui/list-frame";
import { useDebouncedSearch } from "@calibra-facil/ui/use-debounced-search";

/**
 * A server-filtered list's search box. The typed text lives here, not in the
 * page: a keystroke re-renders only this box, and the page (table, rows,
 * filters, counts) renders again when the search is committed to the URL
 * (`onCommit`, debounced by `useDebouncedSearch`). Remount it with a new `key`
 * to drop a draft ("Limpar filtros"); an external change of `committed` (the
 * back button) resyncs it by itself.
 */
export function ListSearchBox({
  committed,
  onCommit,
  placeholder,
  className,
}: {
  committed: string;
  /** Sets the URL state; runs from a timer, so use setters only. */
  onCommit: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const box = useDebouncedSearch({ committed, onCommit });
  return (
    <ListSearch
      value={box.value}
      onValueChange={box.onChange}
      placeholder={placeholder}
      className={className}
    />
  );
}
