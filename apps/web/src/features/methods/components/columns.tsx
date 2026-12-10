import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { type ColumnDef } from '@tanstack/react-table'
import { METHOD_MACHINE } from '@calibra-facil/schemas/machines'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Archive01Icon,
  Copy01Icon,
  Edit02Icon,
  MoreHorizontalIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import {
  Menu,
  MenuPopup,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import type { MethodListItem } from '@/features/methods/types'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { cn } from '@calibra-facil/ui/utils'

export type Method = MethodListItem

export interface MethodsTableMeta {
  onArchive?: (method: Method) => void
  onNewVersion?: (method: Method) => void
}

/** "3 campos · 10 fórmulas": the size of a method at a glance. */
export function describeMethodContent(method: Method): string {
  const fields = method.dataFields.length
  const formulas = method.formulas.length
  return `${fields} ${fields === 1 ? 'campo' : 'campos'} · ${formulas} ${
    formulas === 1 ? 'fórmula' : 'fórmulas'
  }`
}

/** The "…" menu of a method (table row and phone row share it). */
export function MethodRowActions({
  method,
  meta,
}: {
  method: Method
  meta?: MethodsTableMeta
}) {
  const id = methodRouteId(method)
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Mais ações para ${method.name}`}
          />
        }
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
      </MenuTrigger>
      <MenuPopup align="end">
        {/*
          Always offered, for every status. The lifecycle actions of a method
          under review (technical review, quality approval) live on the detail
          page, where the reviewer can read the formulas before signing off —
          a regulated approval must not be one click away from a list row.
          Without this item the menu rendered EMPTY for a method "Em
          aprovação", "Revisão técnica" or "Arquivado": a control that opens
          onto nothing.
        */}
        <MenuItem
          render={(props) => (
            <Link
              {...props}
              to="/dashboard/methods/$id"
              params={{ id }}
              className={cn(props.className, 'flex w-full items-center')}
            >
              <HugeiconsIcon icon={ViewIcon} className="mr-2 size-4" />
              Ver detalhes
            </Link>
          )}
        />
        {METHOD_MACHINE.canTransition(method.status, 'edit') && (
          <MenuItem
            render={(props) => (
              <Link
                {...props}
                to="/dashboard/methods/$id/edit"
                params={{ id }}
                className={cn(props.className, 'flex w-full items-center')}
              >
                <HugeiconsIcon icon={Edit02Icon} className="mr-2 size-4" />
                Editar
              </Link>
            )}
          />
        )}
        {METHOD_MACHINE.canTransition(method.status, 'archive') && (
          <>
            <MenuSeparator />
            <MenuItem onClick={() => meta?.onNewVersion?.(method)}>
              <HugeiconsIcon icon={Copy01Icon} className="mr-2 size-4" />
              Nova versão
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              onClick={() => meta?.onArchive?.(method)}
              className="text-destructive-foreground"
            >
              <HugeiconsIcon icon={Archive01Icon} className="mr-2 size-4" />
              Arquivar
            </MenuItem>
          </>
        )}
      </MenuPopup>
    </Menu>
  )
}

export const methodsColumns: ColumnDef<Method>[] = [
  {
    accessorKey: 'name',
    header: 'Método',
    cell: ({ row }) => (
      <div className="min-w-0">
        <Link
          to="/dashboard/methods/$id"
          params={{ id: methodRouteId(row.original) }}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
        {row.original.description && (
          <p className="max-w-md truncate text-muted-foreground text-xs">
            {row.original.description}
          </p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'assetTypeName',
    header: 'Tipo de instrumento',
    cell: ({ row }) =>
      row.original.assetTypeName || (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    accessorKey: 'version',
    header: 'Versão',
    cell: ({ row }) => (
      <span className="font-mono text-[0.8125rem] tabular-nums">
        v{row.original.version}
      </span>
    ),
  },
  {
    id: 'content',
    header: 'Conteúdo',
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm tabular-nums whitespace-nowrap">
        {describeMethodContent(row.original)}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <MethodStatusBadge status={row.original.status} />,
  },
  {
    id: 'actions',
    cell: ({ row, table }) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- TanStack table meta is supplied by this table instance.
      const meta = table.options.meta as MethodsTableMeta | undefined
      return <MethodRowActions method={row.original} meta={meta} />
    },
  },
]
