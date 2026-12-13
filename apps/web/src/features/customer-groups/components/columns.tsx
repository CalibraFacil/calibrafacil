import { t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'

import type { CustomerGroupsListData } from '@calibra-facil/client-runtime'

export type CustomerGroupRow = CustomerGroupsListData['data'][number]

export const customerGroupsColumns: ColumnDef<CustomerGroupRow>[] = [
  {
    accessorKey: 'name',
    header: () => t`Grupo`,
    meta: { truncate: 'lg' },
    cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
  },
  {
    accessorKey: 'branchCount',
    header: () => t`Unidades`,
    meta: { numeric: true },
  },
]
