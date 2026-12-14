import { t } from '@lingui/core/macro'
import { ListSearch } from '@calibra-facil/ui/list-frame'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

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
