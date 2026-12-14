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
import type { MaterialOption } from '../detail-model'
import { useServiceOrderMaterialsData } from '../queries'

export function QuoteItemMaterialPicker({
  materialId,
  disabled = false,
  onSelectMaterial,
  onClearMaterial,
}: {
  materialId: number | null
  disabled?: boolean
  onSelectMaterial: (material: MaterialOption) => void
  onClearMaterial: () => void
}) {
  const [search, setSearch] = useState('')
  const [selectedMaterial, setSelectedMaterial] =
    useState<MaterialOption | null>(null)
  const { data, isLoading } = useServiceOrderMaterialsData(search)
  const materials = data?.data ?? []

  const activeMaterial = materialId === null ? null : selectedMaterial
  const displayValue = activeMaterial ? activeMaterial.name : search
  const hasValue = materialId !== null || search.length > 0

  return (
    <Combobox
      value={materialId === null ? '' : String(materialId)}
      onValueChange={(value) => {
        if (!value) {
          setSelectedMaterial(null)
          setSearch('')
          onClearMaterial()
          return
        }
        const material = materials.find((item) => String(item.id) === value)
        if (!material) return
        setSelectedMaterial(material)
        setSearch('')
        onSelectMaterial(material)
      }}
      disabled={disabled}
    >
      <ComboboxInput
        className="w-full"
        placeholder={t`Buscar material...`}
        value={displayValue}
        onChange={(event) => {
          if (materialId !== null) {
            setSelectedMaterial(null)
            onClearMaterial()
          }
          setSearch(event.target.value)
        }}
        showClear={hasValue}
      />
      <ComboboxContent>
        <ComboboxList>
          <ComboboxEmpty>
            {isLoading
              ? t`Carregando materiais...`
              : t`Nenhum material encontrado`}
          </ComboboxEmpty>
          {materials.map((material) => {
            const priceLabel =
              material.unitPriceCents === null
                ? null
                : formatMoney(material.unitPriceCents, material.currency)
            const stockQuantity = material.stockQuantity ?? ''
            const stockLabel =
              material.controlsStock && material.stockQuantity !== null
                ? t`Estoque: ${stockQuantity}`
                : null
            const subtitle = [material.sku, priceLabel, stockLabel]
              .filter(Boolean)
              .join(' | ')
            return (
              <ComboboxItem key={material.id} value={String(material.id)}>
                <div className="flex flex-col">
                  <span>{material.name}</span>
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
