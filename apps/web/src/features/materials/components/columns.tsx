import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { CircleCheckIcon, EllipsisIcon, PencilIcon, XIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { formatNumber } from '@calibra-facil/shared/format'
import type { MaterialListItem } from '@/features/materials/types'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import { formatFinanceMoney } from '@/lib/finance-formatters'

export type Material = MaterialListItem

export interface MaterialsTableMeta {
  onDeactivate?: (material: Material) => void
  onReactivate?: (material: Material) => void
}

/** A material's cost or price in its own currency (BRL when absent), or "Sob consulta". */
export function formatMaterialMoney(
  valueInCents: number | null,
  currency: string = DEFAULT_LAB_CURRENCY,
): string {
  if (valueInCents === null) {
    return t`Sob consulta`
  }

  return formatFinanceMoney(valueInCents, currency)
}

/** The stock cell: a balance, "Sem saldo" or nothing when stock is not tracked. */
export function MaterialStock({ material }: { material: Material }) {
  if (!material.controlsStock) {
    return <span className="text-muted-foreground/72">{t`Não controla`}</span>
  }
  if (material.stockQuantity === null) {
    return <span className="text-muted-foreground">{t`Sem saldo`}</span>
  }
  const depleted = material.stockQuantity <= 0
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {depleted ? (
        <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
      ) : null}
      <span className={depleted ? 'text-destructive-foreground' : undefined}>
        {formatNumber(material.stockQuantity)}
      </span>
      {depleted ? <span className="sr-only">{t`(esgotado)`}</span> : null}
    </span>
  )
}

export function MaterialStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge tone={isActive ? 'ok' : 'neutral'}>
      {isActive ? t`Ativo` : t`Inativo`}
    </StatusBadge>
  )
}

export const materialsColumns: ColumnDef<Material>[] = [
  {
    // One line per material (a register); the description is on its page.
    accessorKey: 'name',
    header: () => t`Material`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TruncatedText className={FLEX_FILL} text={row.original.name}>
        <Link
          to="/dashboard/materials/$id/edit"
          params={{ id: String(row.original.id) }}
          // The row is the tab stop (Enter opens it); the link stays for
          // Cmd/Ctrl-click and a new tab.
          tabIndex={-1}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
      </TruncatedText>
    ),
  },
  {
    accessorKey: 'sku',
    header: () => t`Código`,
    cell: ({ row }) =>
      row.original.sku ? (
        <span className="font-mono">{row.original.sku}</span>
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'unit',
    header: () => t`Un.`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.unit}</span>
    ),
  },
  {
    accessorKey: 'unitCostCents',
    header: () => t`Custo`,
    meta: { numeric: true, ...columnFit({ showFrom: '1440' }) },
    cell: ({ row }) =>
      formatMaterialMoney(row.original.unitCostCents, row.original.currency),
  },
  {
    accessorKey: 'unitPriceCents',
    header: () => t`Preço`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
    cell: ({ row }) =>
      formatMaterialMoney(row.original.unitPriceCents, row.original.currency),
  },
  {
    accessorKey: 'stockQuantity',
    header: () => t`Estoque`,
    meta: { numeric: true },
    cell: ({ row }) => <MaterialStock material={row.original} />,
  },
  {
    accessorKey: 'isActive',
    header: () => t`Status`,
    // A badge off the text baseline keeps the 40 px row.
    meta: { cellClassName: '*:align-top' },
    cell: ({ row }) => <MaterialStatusBadge isActive={row.original.isActive} />,
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row, table }) => {
      const meta = materialsTableMeta(table.options.meta)
      const materialName = row.original.name

      return (
        <Menu>
          <MenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className={ROW_ACTIONS_TRIGGER_CLASS}
                aria-label={t`Mais ações de ${materialName}`}
              />
            }
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end">
            <MenuItem
              render={
                <Link
                  to="/dashboard/materials/$id/edit"
                  params={{ id: String(row.original.id) }}
                />
              }
            >
              <PencilIcon />
              {t`Editar`}
            </MenuItem>
            <MenuSeparator />
            {row.original.isActive ? (
              <MenuItem
                variant="destructive"
                onClick={() => meta.onDeactivate?.(row.original)}
              >
                <XIcon />
                {t`Desativar`}
              </MenuItem>
            ) : (
              <MenuItem onClick={() => meta.onReactivate?.(row.original)}>
                <CircleCheckIcon />
                {t`Reativar`}
              </MenuItem>
            )}
          </MenuPopup>
        </Menu>
      )
    },
  },
]

function materialsTableMeta(meta: unknown): MaterialsTableMeta {
  if (!meta || typeof meta !== 'object') return {}
  const record = Object.fromEntries(Object.entries(meta))
  const { onDeactivate, onReactivate } = record
  return {
    onDeactivate:
      typeof onDeactivate === 'function'
        ? (material) => onDeactivate(material)
        : undefined,
    onReactivate:
      typeof onReactivate === 'function'
        ? (material) => onReactivate(material)
        : undefined,
  }
}
