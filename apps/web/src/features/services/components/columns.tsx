import {
  methodRouteId,
  serviceRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  MoreHorizontalIcon,
  ViewIcon,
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
import type { ServiceListItem } from '@/features/services/types'
import { formatPrice } from '@calibra-facil/shared/format'

export type Service = ServiceListItem

export interface ServicesTableMeta {
  onDeactivate?: (service: Service) => void
  onReactivate?: (service: Service) => void
}

/** "3 dias" / "1 dia"; null when the service has no turnaround. */
export function formatTat(tat: number | null): string | null {
  if (tat === null) {
    return null
  }
  return `${tat} ${tat === 1 ? 'dia' : 'dias'}`
}

export function ServiceStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge tone={isActive ? 'ok' : 'neutral'}>
      {isActive ? 'Ativo' : 'Inativo'}
    </StatusBadge>
  )
}

export const servicesColumns: ColumnDef<Service>[] = [
  {
    accessorKey: 'name',
    header: 'Serviço',
    cell: ({ row }) => (
      <div className="min-w-0">
        <Link
          to="/dashboard/services/$id"
          params={{ id: serviceRouteId(row.original) }}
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
    accessorKey: 'methodName',
    header: 'Método',
    cell: ({ row }) =>
      row.original.methodName ? (
        <Link
          to="/dashboard/methods/$id"
          params={{
            id: row.original.methodVersion
              ? methodRouteId({
                  name: row.original.methodName,
                  version: row.original.methodVersion,
                })
              : String(row.original.methodId),
          }}
          className="text-primary hover:underline"
        >
          {row.original.methodName}
        </Link>
      ) : (
        <StatusBadge tone="warning">Sem método</StatusBadge>
      ),
  },
  {
    accessorKey: 'assetTypeName',
    header: 'Instrumento',
    cell: ({ row }) =>
      row.original.assetTypeName || (
        <span className="text-muted-foreground">Qualquer</span>
      ),
  },
  {
    accessorKey: 'price',
    header: () => <span className="block text-end">Preço</span>,
    cell: ({ row }) => (
      <span className="block whitespace-nowrap text-end font-medium tabular-nums">
        {formatPrice(row.original.price, row.original.currency)}
      </span>
    ),
  },
  {
    accessorKey: 'tat',
    header: () => <span className="block text-end">Prazo</span>,
    cell: ({ row }) => {
      const tat = formatTat(row.original.tat)
      return (
        <span className="block whitespace-nowrap text-end tabular-nums">
          {tat ?? <span className="text-muted-foreground/72">—</span>}
        </span>
      )
    },
  },
  {
    accessorKey: 'isActive',
    header: 'Status',
    cell: ({ row }) => <ServiceStatusBadge isActive={row.original.isActive} />,
  },
  {
    id: 'actions',
    cell: ({ row, table }) => {
      const meta = servicesTableMeta(table.options.meta)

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
                    to="/dashboard/services/$id"
                    params={{ id: serviceRouteId(row.original) }}
                  />
                }
              >
                <HugeiconsIcon icon={ViewIcon} />
                Visualizar
              </MenuItem>
              <MenuItem
                render={
                  <Link
                    to="/dashboard/services/$id/edit"
                    params={{ id: serviceRouteId(row.original) }}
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

function servicesTableMeta(meta: unknown): ServicesTableMeta {
  if (!meta || typeof meta !== 'object') return {}
  const record = Object.fromEntries(Object.entries(meta))
  const { onDeactivate, onReactivate } = record
  return {
    onDeactivate:
      typeof onDeactivate === 'function'
        ? (service) => onDeactivate(service)
        : undefined,
    onReactivate:
      typeof onReactivate === 'function'
        ? (service) => onReactivate(service)
        : undefined,
  }
}
