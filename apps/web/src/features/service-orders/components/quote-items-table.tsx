import { t } from '@lingui/core/macro'
import { currencySymbol, formatNumber } from '@calibra-facil/shared/format'
import { cn } from '@calibra-facil/ui/utils'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { moneyFieldError } from '@/lib/finance-formatters'
import {
  ITEM_TYPE_LABELS,
  money,
  quoteItemLineTotal,
  type MaterialOption,
  type QuoteDraftItem,
} from '@/features/service-orders/detail-model'
import type { ServiceOrderItemType } from '@/features/service-orders/types'
import { QuoteItemMaterialPicker } from '@/features/service-orders/components/quote-item-material-picker'

function toServiceOrderItemType(value: string): ServiceOrderItemType {
  switch (value) {
    case 'part':
    case 'external_service':
    case 'freight':
    case 'discount':
    case 'evaluation_fee':
    case 'other':
    case 'service':
      return value
    default:
      return 'service'
  }
}

/**
 * The quote editor as an entry table (spec §4: the quote lives in a
 * `TableFrame`): one row per line, a total in the footer. A part row also
 * offers the material catalog above its description; picking one fills the
 * description, unit and price, and typing instead drops back to free text.
 */
export function QuoteItemsTable({
  items,
  total,
  catalogAvailable,
  onChange,
  onChangeType,
  onRemove,
  onSelectMaterial,
  onClearMaterial,
  currency,
}: {
  items: ReadonlyArray<QuoteDraftItem>
  total: number
  /** ISO 4217 code of the order's money; BRL when absent (the desktop mirror). */
  currency?: string
  /** The parts catalog is a cloud read; offline the rows stay free text. */
  catalogAvailable: boolean
  onChange: (itemId: string, patch: Partial<QuoteDraftItem>) => void
  onChangeType: (itemId: string, type: QuoteDraftItem['type']) => void
  onRemove: (itemId: string) => void
  onSelectMaterial: (itemId: string, material: MaterialOption) => void
  onClearMaterial: (itemId: string) => void
}) {
  return (
    <TableFrame
      label={t`Itens do orçamento`}
      density="entry"
      className="min-w-168"
    >
      <TableHeader>
        <TableRow>
          <TableHead className="w-36">{t`Tipo`}</TableHead>
          <TableHead className="min-w-40">{t`Descrição`}</TableHead>
          <TableHead numeric className="w-20">
            {t`Qtd.`}
          </TableHead>
          <TableHead className="w-20">{t`Un.`}</TableHead>
          <TableHead numeric className="w-32">
            {t`Valor unit.`}
          </TableHead>
          <TableHead numeric className="w-28">
            {t`Total`}
          </TableHead>
          <TableHead className="w-10">
            <span className="sr-only">{t`Ações`}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item, index) => {
          const lineTotal = quoteItemLineTotal(item)
          const unitPriceError = moneyFieldError(item.unitPrice)
          const position = index + 1
          return (
            <TableRow key={item.id}>
              <TableCell className="align-top">
                <NativeSelect
                  size="sm"
                  aria-label={t`Tipo do item ${position}`}
                  className="w-full pointer-coarse:h-11"
                  value={item.type}
                  onChange={(event) =>
                    onChangeType(
                      item.id,
                      toServiceOrderItemType(event.target.value),
                    )
                  }
                >
                  {Object.entries(ITEM_TYPE_LABELS).map(([value, label]) => (
                    <NativeSelectOption key={value} value={value}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </TableCell>
              <TableCell className="align-top">
                <div className="flex flex-col gap-1.5">
                  {item.type === 'part' ? (
                    <QuoteItemMaterialPicker
                      materialId={item.materialId ?? null}
                      disabled={!catalogAvailable}
                      onSelectMaterial={(material) =>
                        onSelectMaterial(item.id, material)
                      }
                      onClearMaterial={() => onClearMaterial(item.id)}
                    />
                  ) : null}
                  <Input
                    aria-label={t`Descrição do item ${position}`}
                    className="h-8 pointer-coarse:h-11"
                    value={item.description}
                    onChange={(event) =>
                      onChange(item.id, { description: event.target.value })
                    }
                    placeholder={
                      item.type === 'part'
                        ? t`Peça utilizada`
                        : index === 0
                          ? t`Serviço executado`
                          : t`Descrição do item`
                    }
                  />
                </div>
              </TableCell>
              <TableCell numeric className="align-top">
                <Input
                  aria-label={t`Quantidade do item ${position}`}
                  className="h-8 text-end tabular-nums pointer-coarse:h-11"
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(event) =>
                    onChange(item.id, { quantity: event.target.value })
                  }
                />
              </TableCell>
              <TableCell className="align-top">
                <Input
                  aria-label={t`Unidade do item ${position}`}
                  className="h-8 pointer-coarse:h-11"
                  value={item.unit}
                  onChange={(event) =>
                    onChange(item.id, { unit: event.target.value })
                  }
                />
              </TableCell>
              <TableCell numeric className="align-top">
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 start-2.5 flex items-center text-muted-foreground text-sm">
                    {currencySymbol(currency)}
                  </span>
                  <Input
                    aria-label={t`Valor unitário do item ${position}`}
                    className={cn(
                      currencySymbol(currency).length > 2 ? 'ps-11' : 'ps-9',
                      'h-8 text-end tabular-nums pointer-coarse:h-11',
                    )}
                    inputMode="decimal"
                    value={item.unitPrice}
                    onChange={(event) =>
                      onChange(item.id, { unitPrice: event.target.value })
                    }
                    placeholder={formatNumber(0, {
                      decimals: 2,
                      grouping: false,
                    })}
                    aria-invalid={unitPriceError !== null}
                  />
                </div>
                {unitPriceError ? (
                  <p role="alert" className="mt-1 text-destructive text-xs">
                    {unitPriceError}
                  </p>
                ) : null}
              </TableCell>
              <TableCell numeric className="align-top font-medium tabular-nums">
                <span className="flex min-h-8 items-center justify-end">
                  {lineTotal === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    money(lineTotal, currency)
                  )}
                </span>
              </TableCell>
              <TableCell className="align-top">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => onRemove(item.id)}
                  disabled={items.length === 1}
                  aria-label={t`Remover item ${position}`}
                >
                  <Trash2Icon className="size-4" />
                </Button>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={5} className="text-muted-foreground">
            {t`Total previsto`}
          </TableCell>
          <TableCell numeric className="font-semibold tabular-nums">
            {money(total, currency)}
          </TableCell>
          <TableCell />
        </TableRow>
      </TableFooter>
    </TableFrame>
  )
}
