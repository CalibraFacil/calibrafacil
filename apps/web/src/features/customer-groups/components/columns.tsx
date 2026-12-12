import { type ColumnDef } from '@tanstack/react-table'

import type { CustomerGroupsListData } from '@calibra-facil/client-runtime'

export type CustomerGroupRow = CustomerGroupsListData['data'][number]

export const customerGroupsColumns: ColumnDef<CustomerGroupRow>[] = [
  {
    accessorKey: 'name',
    header: 'Grupo',
    meta: { truncate: 'lg' },
    cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
  },
  {
    accessorKey: 'branchCount',
    header: 'Unidades',
    meta: { numeric: true },
  },
]
