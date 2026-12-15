import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { InfoIcon } from 'lucide-react'
import type { DocumentCreditDto } from '@calibra-facil/contracts'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'

import { CreditNoteStatusBadge } from '@/features/finance/components/finance-status-badges'
import { Money } from '@/features/finance/finance-display'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { ValueTable } from '@/shared/value-table'

import { creditBlockText, creditNoteTitle } from './credit-note-display'

export function DocumentCreditSection({
  credit,
}: {
  credit: DocumentCreditDto
}) {
  const refusal = credit.block === 'country_refuses'
  if (refusal) {
    return (
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>{t`Nota de crédito não se aplica a este documento`}</AlertTitle>
        <AlertDescription>{creditBlockText(credit)}</AlertDescription>
      </Alert>
    )
  }
  if (credit.creditNotes.length === 0) return null

  const credited = formatFinanceMoney(
    credit.creditedTotalCents,
    credit.currency,
  )
  const total = formatFinanceMoney(credit.totalCents, credit.currency)
  const remaining = formatFinanceMoney(
    credit.remainingTotalCents,
    credit.currency,
  )
  const blocked =
    credit.block === 'fully_credited' ? creditBlockText(credit) : null

  return (
    <section aria-labelledby="doc-credit-notes" className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5 px-0.5">
        <h2
          id="doc-credit-notes"
          className="flex min-h-7 items-center font-medium text-muted-foreground text-sm"
        >
          {t`Notas de crédito`}
        </h2>
        <p className="text-muted-foreground text-xs">
          {t`${credited} creditados de ${total}; resta ${remaining}.`}
        </p>
      </div>
      <ValueTable
        label={t`Notas de crédito do documento`}
        minWidth="min-w-[32rem]"
      >
        <TableHeader>
          <TableRow>
            <TableHead>{t`Número`}</TableHead>
            <TableHead>{t`Status`}</TableHead>
            <TableHead>{t`Emissão`}</TableHead>
            <TableHead numeric>{t`Valor`}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {credit.creditNotes.map((note) => (
            <TableRow key={note.id}>
              <TableCell>
                <Link
                  to="/dashboard/finance/credit-notes/$id"
                  params={{ id: note.publicId }}
                  className="font-mono hover:underline"
                >
                  {creditNoteTitle(note)}
                </Link>
              </TableCell>
              <TableCell>
                <CreditNoteStatusBadge status={note.status} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {note.issueDate ? formatFinanceDate(note.issueDate) : null}
              </TableCell>
              <TableCell numeric>
                <Money cents={note.totalCents} currency={note.currency} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
      {blocked ? (
        <p className="px-0.5 text-muted-foreground text-xs">{blocked}</p>
      ) : null}
    </section>
  )
}
