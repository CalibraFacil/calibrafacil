import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  MoreHorizontalIcon,
} from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { formatNumber } from '@calibra-facil/shared/format'
import type { MaterialListItem } from '@/features/materials/types'
import { formatFinanceMoney } from '@/lib/finance-formatters'

export type Material = MaterialListItem

export interface MaterialsTableMeta {
  onDeactivate?: (material: Material) => void
  onReactivate?: (material: Material) => void
}

export function formatMaterialMoney(valueInCents: number | null): string {
  if (valueInCents === null) {
    return 'Sob consulta'
  }

  return formatFinanceMoney(valueInCents, 'BRL')
}

/** The stock cell: a balance, "Sem saldo" or nothing when stock is not tracked. */
export function MaterialStock({ material }: { material: Material }) {
  if (!material.controlsStock) {
    return <span className="text-muted-foreground/72">Não controla</span>
  }
  if (material.stockQuantity === null) {
    return <span className="text-muted-foreground">Sem saldo</span>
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
      {depleted ? <span className="sr-only">(esgotado)</span> : null}
    </span>
  )
}

export function MaterialStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge tone={isActive ? 'ok' : 'neutral'}>
      {isActive ? 'Ativo' : 'Inativo'}
    </StatusBadge>
  )
}

export const materialsColumns: ColumnDef<Material>[] = [
  {
    accessorKey: 'name',
    header: 'Material',
    cell: ({ row }) => (
      <div className="min-w-0">
        <Link
          to="/dashboard/materials/$id/edit"
          params={{ id: String(row.original.id) }}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
        {row.original.description ? (
          <p className="max-w-xs truncate text-muted-foreground text-xs">
            {row.original.description}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'sku',
    header: 'Código',
    cell: ({ row }) =>
      row.original.sku ? (
        <span className="whitespace-nowrap font-mono text-[0.8125rem]">
          {row.original.sku}
        </span>
      ) : (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    accessorKey: 'unit',
    header: 'Un.',
    cell: ({ row }) => (
      <span className="text-muted-foreground">{row.original.unit}</span>
    ),
  },
  {
    accessorKey: 'unitCostCents',
    header: () => <span className="block text-end">Custo</span>,
    cell: ({ row }) => (
      <span className="block whitespace-nowrap text-end tabular-nums">
        {formatMaterialMoney(row.original.unitCostCents)}
      </span>
    ),
  },
  {
    accessorKey: 'unitPriceCents',
    header: () => <span className="block text-end">Preço</span>,
    cell: ({ row }) => (
      <span className="block whitespace-nowrap text-end font-medium tabular-nums">
        {formatMaterialMoney(row.original.unitPriceCents)}
      </span>
    ),
  },
  {
    accessorKey: 'stockQuantity',
    header: () => <span className="block text-end">Estoque</span>,
    cell: ({ row }) => (
      <span className="block text-end">
        <MaterialStock material={row.original} />
      </span>
    ),
  },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => <MaterialStatusBadge isActive={row.original.isActive} />,
  },
  {
    id: 'actions',
    cell: ({ row, table }) => {
      const meta = materialsTableMeta(table.options.meta)

      return (
        <div className="flex justify-end">
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Mais ações de ${row.original.name}`}
                />
              }
            >
              <HugeiconsIcon icon={MoreHorizontalIcon} />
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
                <HugeiconsIcon icon={Edit02Icon} />
                Editar
              </MenuItem>
              <MenuSeparator />
              {row.original.isActive ? (
                <MenuItem
                  variant="destructive"
                  onClick={() => meta.onDeactivate?.(row.original)}
                >
                  <HugeiconsIcon icon={Cancel01Icon} />
                  Desativar
                </MenuItem>
              ) : (
                <MenuItem onClick={() => meta.onReactivate?.(row.original)}>
                  <HugeiconsIcon icon={CheckmarkCircle02Icon} />
                  Reativar
                </MenuItem>
              )}
            </MenuPopup>
          </Menu>
        </div>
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
