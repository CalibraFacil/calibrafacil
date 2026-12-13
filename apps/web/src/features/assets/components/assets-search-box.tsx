import { t } from '@lingui/core/macro'
import { ListSearch } from '@calibra-facil/ui/list-frame'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

/**
 * The assets list's search box. The typed text lives here, not in the page:
 * a keystroke re-renders only this box, and the page (table, filters) renders
 * again when the search is committed to the URL. Remount it with a new `key`
 * to drop the draft ("Limpar filtros").
 */
export function AssetsSearchBox({
  committed,
  onCommit,
}: {
  committed: string
  onCommit: (value: string) => void
}) {
  const box = useDebouncedSearch({ committed, onCommit })
  return (
    <ListSearch
      value={box.value}
      onValueChange={box.onChange}
      placeholder={t`Buscar por nome, tag ou série…`}
      className="sm:w-60"
    />
  )
}
