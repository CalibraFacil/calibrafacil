import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  customerDetailQueryOptions,
  useCustomersSearchData,
} from '@/features/customers/queries'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

export function CustomerSearchCombobox({
  value,
  onValueChange,
  excludeIds,
  id,
  size,
  placeholder = t`Buscar cliente…`,
  'aria-label': ariaLabel,
}: {
  value: number | null
  onValueChange: (customerId: number | null) => void
  excludeIds?: ReadonlySet<number>
  id?: string
  size?: 'sm' | 'default' | 'lg'
  placeholder?: string
  'aria-label'?: string
}) {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [term, setTerm] = useState('')
  const box = useDebouncedSearch({ committed: term, onCommit: setTerm })
  const [picked, setPicked] = useState<{ id: number; name: string } | null>(
    null,
  )

  const { data: searchData, isFetching } = useCustomersSearchData({
    activeOrganizationId,
    enabled: !isContextSwitching,
    search: term,
  })
  const customers = (searchData?.data ?? []).filter(
    (customer) => !excludeIds?.has(customer.id),
  )
  const hasMore =
    searchData !== undefined &&
    searchData.pagination.total > searchData.data.length

  const inResults = customers.find((customer) => customer.id === value)
  const needsRecord = value !== null && !inResults && picked?.id !== value
  const { data: record } = useQuery({
    ...customerDetailQueryOptions(String(value ?? 0)),
    enabled: needsRecord && searchData !== undefined,
  })
  const selectedName =
    value === null
      ? ''
      : (inResults?.name ??
        (picked?.id === value ? picked.name : (record?.name ?? '')))

  function backToSelection() {
    box.reset()
    setTerm('')
  }

  return (
    <Combobox
      value={value === null ? '' : String(value)}
      filter={null}
      onValueChange={(next) => {
        const nextId = next ? Number(next) : null
        const match = customers.find((customer) => customer.id === nextId)
        setPicked(match ? { id: match.id, name: match.name } : null)
        backToSelection()
        onValueChange(nextId)
      }}
      onOpenChange={(open) => {
        if (!open) backToSelection()
      }}
    >
      <ComboboxInput
        id={id}
        size={size}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        value={box.isEditing ? box.value : selectedName}
        onChange={(event) => box.onChange(event.target.value)}
        showClear={value !== null}
      />
      <ComboboxContent>
        <ComboboxList>
          <ComboboxEmpty>
            {isFetching || box.isDebouncing
              ? t`Buscando…`
              : hasMore
                ? t`Digite para buscar mais clientes`
                : t`Nenhum cliente encontrado`}
          </ComboboxEmpty>
          {customers.map((customer) => (
            <ComboboxItem key={customer.id} value={String(customer.id)}>
              {customer.name}
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
