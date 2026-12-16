import { t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import { qualificationPresentation } from '@/features/customers/due-model'
import type { CustomerListItem } from '@/features/customers/types'
import {
  CountryNeededBadge,
  customerNeedsCountry,
} from '@/features/customers/components/customer-country'
import { primaryIdentifierText } from '@/shared/country/identifiers-model'

export type Client = CustomerListItem

function QualificationBadge({ status }: { status: string | null | undefined }) {
  const qualification = qualificationPresentation(status)
  if (!qualification) return <EmptyValue />
  return (
    <StatusBadge tone={qualification.tone}>{qualification.label}</StatusBadge>
  )
}

export function PortalBadge({ linked }: { linked: boolean }) {
  return (
    <StatusBadge tone={linked ? 'ok' : 'neutral'}>
      {linked ? t`Vinculado` : t`Sem acesso`}
    </StatusBadge>
  )
}

export const clientsColumns: ColumnDef<Client>[] = [
  {
    accessorKey: 'name',
    header: () => t`Cliente`,
    meta: columnFit({ flex: 'half-from-xl' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className={cn(FLEX_FILL, 'flex items-center gap-2')}>
            <TruncatedText className="max-w-none font-medium">
              {row.original.name}
            </TruncatedText>
            <SyncStateBadge syncState={row.original.syncState} />
            {customerNeedsCountry(row.original) ? <CountryNeededBadge /> : null}
          </span>
        }
        secondary={
          row.original.tradeName ? (
            <TruncatedText className={FLEX_FILL}>
              {row.original.tradeName}
            </TruncatedText>
          ) : null
        }
      />
    ),
  },
  {
    id: 'taxId',
    accessorFn: (customer) => primaryIdentifierText(customer.identifiers),
    header: () => t`CNPJ/CPF`,
    meta: { empty: () => t`Sem CNPJ/CPF` },
    cell: ({ row }) => {
      const identifier = primaryIdentifierText(row.original.identifiers)
      return identifier ? (
        <span className="font-mono">{identifier}</span>
      ) : (
        <EmptyValue />
      )
    },
  },
  {
    accessorKey: 'email',
    header: () => t`Contato`,
    meta: {
      ...columnFit({ flex: 'half', showFrom: 'xl' }),
      empty: () => t`Sem contato`,
    },
    cell: ({ row }) =>
      row.original.email || row.original.phone ? (
        <TwoLineCell
          primary={
            row.original.email ? (
              <TruncatedText className={FLEX_FILL}>
                {row.original.email}
              </TruncatedText>
            ) : (
              <EmptyValue label={t`Sem e-mail`} />
            )
          }
          secondary={row.original.phone}
        />
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'groupName',
    header: () => t`Grupo`,
    meta: {
      truncate: 'sm',
      ...columnFit({ showFrom: '1440' }),
      empty: () => t`Sem grupo`,
    },
    cell: ({ row }) => row.original.groupName ?? <EmptyValue />,
  },
  {
    id: 'qualification',
    header: () => t`Qualificação`,
    meta: { empty: () => t`Sem qualificação` },
    cell: ({ row }) => (
      <QualificationBadge
        status={row.original.compliance?.qualificationStatus}
      />
    ),
  },
  {
    accessorKey: 'hasPortalAccess',
    header: () => t`Portal`,
    cell: ({ row }) => (
      <PortalBadge linked={row.original.hasPortalAccess === true} />
    ),
  },
]
