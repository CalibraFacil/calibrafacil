import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { recordRouteId } from '@/lib/route-identifiers'
import { plural, t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { METHOD_MACHINE } from '@calibra-facil/schemas/machines'
import { Link } from '@tanstack/react-router'
import {
  ArchiveIcon,
  CopyIcon,
  EllipsisIcon,
  EyeIcon,
  PencilIcon,
} from 'lucide-react'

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
import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'

export type Method = MethodListItem

export interface MethodsTableMeta {
  onArchive?: (method: Method) => void
  onNewVersion?: (method: Method) => void
}

export function describeMethodContent(method: Method): string {
  const fields = method.dataFields.length
  const formulas = method.formulas.length
  const fieldCount = plural(fields, {
    0: '# campos',
    one: '# campo',
    other: '# campos',
  })
  const formulaCount = plural(formulas, {
    0: '# fórmulas',
    one: '# fórmula',
    other: '# fórmulas',
  })
  return t`${fieldCount} · ${formulaCount}`
}

function moreActionsLabel(name: string): string {
  return t`Mais ações para ${name}`
}

export function MethodRowActions({
  method,
  meta,
}: {
  method: Method
  meta?: MethodsTableMeta
}) {
  const id = recordRouteId(method)
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={ROW_ACTIONS_TRIGGER_CLASS}
            aria-label={moreActionsLabel(method.name)}
          />
        }
      >
        <EllipsisIcon className="size-4" />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem
          render={(props) => (
            <Link
              {...props}
              to="/dashboard/methods/$id"
              params={{ id }}
              className={cn(props.className, 'flex w-full items-center')}
            >
              <EyeIcon className="mr-2 size-4" />
              {t`Ver detalhes`}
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
                <PencilIcon className="mr-2 size-4" />
                {t`Editar`}
              </Link>
            )}
          />
        )}
        {METHOD_MACHINE.canTransition(method.status, 'archive') && (
          <>
            <MenuSeparator />
            <MenuItem onClick={() => meta?.onNewVersion?.(method)}>
              <CopyIcon className="mr-2 size-4" />
              {t`Nova versão`}
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              onClick={() => meta?.onArchive?.(method)}
              className="text-destructive-foreground"
            >
              <ArchiveIcon className="mr-2 size-4" />
              {t`Arquivar`}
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
    header: () => t`Método`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TruncatedText className={FLEX_FILL} text={row.original.name}>
        <Link
          to="/dashboard/methods/$id"
          params={{ id: recordRouteId(row.original) }}
          tabIndex={-1}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
      </TruncatedText>
    ),
  },
  {
    accessorKey: 'assetTypeName',
    header: () => t`Tipo de instrumento`,
    meta: { truncate: 'sm', empty: () => t`Sem tipo de instrumento` },
    cell: ({ row }) =>
      assetTypeLabel(
        row.original.assetTypeSlug,
        row.original.assetTypeName,
      ) || <EmptyValue />,
  },
  {
    accessorKey: 'version',
    header: () => t`Versão`,
    cell: ({ row }) => (
      <span className="font-mono">v{row.original.version}</span>
    ),
  },
  {
    id: 'content',
    header: () => t`Conteúdo`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => (
      <span className="text-muted-foreground">
        {describeMethodContent(row.original)}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    meta: { cellClassName: '*:align-top' },
    cell: ({ row }) => <MethodStatusBadge status={row.original.status} />,
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row, table }) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions
      const meta = table.options.meta as MethodsTableMeta | undefined
      return <MethodRowActions method={row.original} meta={meta} />
    },
  },
]
