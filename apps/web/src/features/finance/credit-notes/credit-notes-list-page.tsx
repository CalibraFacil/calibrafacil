import { useMemo } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileMinusIcon, TriangleAlertIcon } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { parseAsString, useQueryState } from 'nuqs'
import { plural, t } from '@lingui/core/macro'
import {
  BILLING_CREDIT_NOTE_STATUS,
  BILLING_CREDIT_NOTE_STATUSES,
} from '@calibra-facil/shared'
import type { CreditNoteListItem } from '@calibra-facil/contracts'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'

import { CreditNoteStatusBadge } from '@/features/finance/components/finance-status-badges'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { Money } from '@/features/finance/finance-display'
import { formatFinanceDate } from '@/lib/finance-formatters'
import { StackedRow } from '@/shared/stacked-rows'

import { creditNoteReasonLabel, creditNoteTitle } from './credit-note-display'
import { useCreditNotes } from './queries'

function makeColumns(): ColumnDef<CreditNoteListItem, unknown>[] {
  return [
    {
      accessorKey: 'creditNoteNumber',
      id: 'number',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Nota de crédito`} />
      ),
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          truncate="md"
          primary={
            <Link
              to="/dashboard/finance/credit-notes/$id"
              params={{ id: row.original.publicId }}
              tabIndex={-1}
              className={
                row.original.creditNoteNumber
                  ? 'font-medium font-mono hover:underline'
                  : 'font-medium hover:underline'
              }
            >
              {creditNoteTitle(row.original)}
            </Link>
          }
          secondary={creditNoteReasonLabel(row.original.reasonCode)}
        />
      ),
    },
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: t`Documento de origem`,
      meta: { label: t`Documento de origem` },
      cell: ({ row }) => (
        <span className="font-mono">{row.original.documentNumber}</span>
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title={t`Cliente`} />,
      meta: { label: t`Cliente` },
    },
    {
      accessorKey: 'status',
      id: 'status',
      header: t`Status`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Status` },
      cell: ({ row }) => <CreditNoteStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'issueDate',
      id: 'issueDate',
      header: ({ column }) => <SortHeader column={column} title={t`Emissão`} />,
      meta: { label: t`Emissão` },
      cell: ({ row }) =>
        row.original.issueDate
          ? formatFinanceDate(row.original.issueDate)
          : null,
    },
    {
      accessorKey: 'totalCents',
      id: 'totalCents',
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.totalCents}
          currency={row.original.currency}
          className="font-medium"
        />
      ),
    },
  ]
}

export function CreditNotesListPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusParam, setStatusParam] = useQueryState('status', parseAsString)
  const creditNotesQuery = useCreditNotes()
  const columns = useMemo(() => makeColumns(), [])
  const creditNotes = creditNotesQuery.data?.data ?? []
  const status =
    statusParam && BILLING_CREDIT_NOTE_STATUSES.some((s) => s === statusParam)
      ? statusParam
      : 'all'
  const count = creditNotes.length
  const drafts = creditNotes.filter((note) => note.status === 'DRAFT').length
  const meta: PageMetaItem[] | undefined = creditNotesQuery.data
    ? [
        {
          label: plural(count, {
            0: '0 notas de crédito',
            one: '# nota de crédito',
            other: '# notas de crédito',
          }),
        },
        ...(drafts > 0
          ? [
              {
                label: plural(drafts, {
                  0: '0 rascunhos',
                  one: '# rascunho a emitir',
                  other: '# rascunhos a emitir',
                }),
                tone: 'warning' as const,
              },
            ]
          : []),
      ]
    : undefined

  return (
    <PageContainer>
      <PageHeader
        title={t`Notas de crédito`}
        description={
          meta
            ? undefined
            : t`Créditos ao cliente sobre documentos já emitidos, total ou parcial.`
        }
        meta={meta}
      />

      {creditNotesQuery.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar as notas de crédito.`}</AlertTitle>
          <AlertDescription>
            {creditNotesQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={creditNotesQuery.isFetching}
              onClick={() => void creditNotesQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <FinanceDataTable
          columns={columns}
          data={creditNotes}
          isLoading={creditNotesQuery.isPending}
          density="rich"
          getRowId={(row) => String(row.id)}
          searchPlaceholder={t`Buscar por número, documento ou cliente…`}
          search={query}
          onSearchChange={(value) => void setQuery(value || null)}
          primaryFilter={{
            columnId: 'status',
            options: BILLING_CREDIT_NOTE_STATUS.options,
            ariaLabel: t`Filtrar notas de crédito por status`,
            value: status,
            onValueChange: (value) =>
              void setStatusParam(value === 'all' ? null : value),
          }}
          initialSorting={[{ id: 'issueDate', desc: true }]}
          itemNoun={[t`nota de crédito`, t`notas de crédito`]}
          mobileLabel={t`Notas de crédito`}
          onRowClick={(row) =>
            navigate({
              to: '/dashboard/finance/credit-notes/$id',
              params: { id: row.publicId },
            })
          }
          emptyIcon={FileMinusIcon}
          emptyState={t`Nenhuma nota de crédito ainda`}
          emptyDescription={t`Para creditar um cliente, abra um documento emitido em Recebíveis e use Emitir nota de crédito.`}
          emptyActions={
            <Button
              variant="outline"
              render={<Link to="/dashboard/finance/receivables" />}
            >
              {t`Abrir recebíveis`}
            </Button>
          }
          renderMobileRow={(note) => (
            <StackedRow
              link={(props) => (
                <Link
                  to="/dashboard/finance/credit-notes/$id"
                  params={{ id: note.publicId }}
                  {...props}
                />
              )}
              icon={FileMinusIcon}
              title={creditNoteTitle(note)}
              subtitle={note.customerName}
              badge={<CreditNoteStatusBadge status={note.status} />}
              facts={[
                note.documentNumber ?? '',
                note.issueDate ? formatFinanceDate(note.issueDate) : '',
              ].filter(Boolean)}
            />
          )}
        />
      )}
    </PageContainer>
  )
}
