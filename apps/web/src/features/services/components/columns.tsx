import {
  methodRouteId,
  serviceRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import {
  CircleCheckIcon,
  EllipsisIcon,
  EyeIcon,
  PencilIcon,
  XIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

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
  return plural(tat, { 0: '0 dias', one: '# dia', other: '# dias' })
}

export function ServiceStatusBadge({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge tone={isActive ? 'ok' : 'neutral'}>
      {isActive ? t`Ativo` : t`Inativo`}
    </StatusBadge>
  )
}

export function makeServicesColumns(): ColumnDef<Service>[] {
  return [
    {
      // One line per service (a register); the description is on its page.
      accessorKey: 'name',
      header: t`Serviço`,
      meta: columnFit({ flex: 'half' }),
      cell: ({ row }) => (
        <TruncatedText className={FLEX_FILL} text={row.original.name}>
          <Link
            to="/dashboard/services/$id"
            params={{ id: serviceRouteId(row.original) }}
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
      accessorKey: 'methodName',
      header: t`Método`,
      // A badge off the text baseline keeps the 40 px row.
      meta: { cellClassName: '*:align-top' },
      cell: ({ row }) =>
        row.original.methodName ? (
          <TruncatedText size="sm" text={row.original.methodName}>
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
              tabIndex={-1}
              className="hover:underline"
            >
              {row.original.methodName}
            </Link>
          </TruncatedText>
        ) : (
          <StatusBadge tone="warning">{t`Sem método`}</StatusBadge>
        ),
    },
    {
      accessorKey: 'assetTypeName',
      header: t`Instrumento`,
      meta: { truncate: 'sm', ...columnFit({ showFrom: 'xl' }) },
      cell: ({ row }) =>
        row.original.assetTypeName || (
          <span className="text-muted-foreground">{t`Qualquer`}</span>
        ),
    },
    {
      accessorKey: 'price',
      header: t`Preço`,
      meta: { numeric: true },
      cell: ({ row }) => formatPrice(row.original.price, row.original.currency),
    },
    {
      accessorKey: 'tat',
      header: t({ message: 'Prazo', context: 'service turnaround' }),
      meta: { numeric: true },
      cell: ({ row }) => formatTat(row.original.tat) ?? <EmptyValue />,
    },
    {
      accessorKey: 'isActive',
      header: t`Status`,
      // A badge off the text baseline keeps the 40 px row.
      meta: { cellClassName: '*:align-top' },
      cell: ({ row }) => (
        <ServiceStatusBadge isActive={row.original.isActive} />
      ),
    },
    {
      id: 'actions',
      meta: { align: 'end' },
      cell: ({ row, table }) => {
        const meta = servicesTableMeta(table.options.meta)
        const serviceName = row.original.name

        return (
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={ROW_ACTIONS_TRIGGER_CLASS}
                  aria-label={t`Mais ações de ${serviceName}`}
                />
              }
            >
              <EllipsisIcon />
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
                <EyeIcon />
                {t`Visualizar`}
              </MenuItem>
              <MenuItem
                render={
                  <Link
                    to="/dashboard/services/$id/edit"
                    params={{ id: serviceRouteId(row.original) }}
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
}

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
