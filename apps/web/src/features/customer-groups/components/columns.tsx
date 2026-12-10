import { type ColumnDef } from '@tanstack/react-table'
import { HugeiconsIcon } from '@hugeicons/react'
import { Building03Icon } from '@hugeicons/core-free-icons'

import type { CustomerGroupsListData } from '@calibra-facil/client-runtime'

export type CustomerGroupRow = CustomerGroupsListData['data'][number]

export const customerGroupsColumns: ColumnDef<CustomerGroupRow>[] = [
  {
    accessorKey: 'name',
    header: 'Grupo',
    cell: ({ row }) => (
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
        >
          <HugeiconsIcon icon={Building03Icon} className="size-4" />
        </span>
        <span className="font-medium">{row.original.name}</span>
      </div>
    ),
  },
  {
    accessorKey: 'branchCount',
    header: 'Unidades',
    cell: ({ row }) => (
      <span className="tabular-nums">
        {row.original.branchCount}{' '}
        {row.original.branchCount === 1 ? 'unidade' : 'unidades'}
      </span>
    ),
  },
]
