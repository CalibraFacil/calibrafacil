import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { t } from '@lingui/core/macro'
import { useState } from 'react'

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import { formatMoney } from '@calibra-facil/shared/format'
import type { ServiceCatalogOption } from '../detail-model'
import { useServiceOrderServicesData } from '../queries'

export function QuoteItemServicePicker({
  assetTypeName,
  disabled = false,
  onSelectService,
}: {
  assetTypeName: string | null
  disabled?: boolean
  onSelectService: (service: ServiceCatalogOption) => void
}) {
  const [search, setSearch] = useState('')
  const { data, isLoading } = useServiceOrderServicesData(search)
  const services = (data?.data ?? []).filter(
    (service) =>
      service.assetTypeId === null ||
      assetTypeName === null ||
      service.assetTypeName === assetTypeName,
  )

  return (
    <Combobox
      value=""
      onValueChange={(value) => {
        const service = services.find((item) => String(item.id) === value)
        if (!service) return
        setSearch('')
        onSelectService(service)
      }}
      disabled={disabled}
    >
      <ComboboxInput
        className="w-full"
        placeholder={t`Buscar no catálogo de serviços...`}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        showClear={search.length > 0}
      />
      <ComboboxContent>
        <ComboboxEmpty>
          {isLoading
            ? t`Carregando serviços...`
            : t`Nenhum serviço do catálogo para este instrumento`}
        </ComboboxEmpty>
        <ComboboxList>
          {services.map((service) => {
            const subtitle = [
              assetTypeLabel(service.assetTypeSlug, service.assetTypeName),
              service.price === null
                ? null
                : formatMoney(service.price, service.currency),
            ]
              .filter(Boolean)
              .join(' | ')
            return (
              <ComboboxItem key={service.id} value={String(service.id)}>
                <div className="flex flex-col">
                  <span>{service.name}</span>
                  {subtitle ? (
                    <span className="text-xs text-muted-foreground">
                      {subtitle}
                    </span>
                  ) : null}
                </div>
              </ComboboxItem>
            )
          })}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
