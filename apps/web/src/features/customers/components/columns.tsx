import { type ColumnDef } from '@tanstack/react-table'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { qualificationPresentation } from '@/features/customers/due-model'
import type { CustomerListItem } from '@/features/customers/types'

export type Client = CustomerListItem

function QualificationBadge({ status }: { status: string | null | undefined }) {
  const qualification = qualificationPresentation(status)
  if (!qualification) {
    return <span className="text-muted-foreground/72">—</span>
  }
  return (
    <StatusBadge tone={qualification.tone}>{qualification.label}</StatusBadge>
  )
}

export function PortalBadge({ linked }: { linked: boolean }) {
  return (
    <StatusBadge tone={linked ? 'ok' : 'neutral'}>
      {linked ? 'Vinculado' : 'Sem acesso'}
    </StatusBadge>
  )
}

export const clientsColumns: ColumnDef<Client>[] = [
  {
    accessorKey: 'name',
    header: 'Cliente',
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{row.original.name}</span>
          <SyncStateBadge syncState={row.original.syncState} />
        </div>
        {row.original.tradeName ? (
          <span className="truncate text-muted-foreground text-xs">
            {row.original.tradeName}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'taxId',
    header: 'CNPJ/CPF',
    cell: ({ row }) =>
      row.original.taxId ? (
        <span className="whitespace-nowrap font-mono text-[0.8125rem]">
          {row.original.taxId}
        </span>
      ) : (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    accessorKey: 'email',
    header: 'Contato',
    cell: ({ row }) =>
      row.original.email || row.original.phone ? (
        <div className="flex min-w-0 flex-col">
          <span className="truncate">{row.original.email ?? '—'}</span>
          {row.original.phone ? (
            <span className="text-muted-foreground text-xs tabular-nums">
              {row.original.phone}
            </span>
          ) : null}
        </div>
      ) : (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    accessorKey: 'groupName',
    header: 'Grupo',
    cell: ({ row }) =>
      row.original.groupName ?? (
        <span className="text-muted-foreground/72">—</span>
      ),
  },
  {
    id: 'qualification',
    header: 'Qualificação',
    cell: ({ row }) => (
      <QualificationBadge
        status={row.original.compliance?.qualificationStatus}
      />
    ),
  },
  {
    accessorKey: 'authOrganizationId',
    header: 'Portal',
    cell: ({ row }) => (
      <PortalBadge linked={Boolean(row.original.authOrganizationId)} />
    ),
  },
]
