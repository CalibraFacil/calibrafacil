import { t } from '@lingui/core/macro'
import { TriangleAlertIcon } from 'lucide-react'

import { IDENTIFIER_SCHEMES } from '@calibra-facil/shared/country'
import { taxCodeId } from '@calibra-facil/shared/tax'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import type { BillingDocumentDetails } from '@/features/finance/types'
import {
  taxCodeLabel,
  taxLineLabel,
  taxWarningMessage,
} from '@/features/finance/tax-display'

type DocumentItem = BillingDocumentDetails['items'][number]
type TaxCode = BillingDocumentDetails['taxCodes'][number]

export function itemTaxCodeId(item: DocumentItem): string {
  return taxCodeId(item.taxes)
}

export function TaxWarningsAlert({
  document,
}: {
  document: BillingDocumentDetails
}) {
  if (document.taxWarnings.length === 0) return null
  return (
    <Alert variant="warning" data-testid="tax-warnings">
      <TriangleAlertIcon />
      <AlertTitle>{t`Confira os impostos antes de emitir`}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {document.taxWarnings.map((warning) => (
            <li key={warning}>
              {taxWarningMessage(warning, {
                taxCurrency: document.taxCurrency,
              })}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

export function ItemTaxCell({
  document,
  item,
  pending,
  onChange,
}: {
  document: BillingDocumentDetails
  item: DocumentItem
  pending: boolean
  onChange: (code: TaxCode) => void
}) {
  const label = taxCodeLabel(item.taxes, document.sellerCountry)
  if (document.status !== 'DRAFT' || document.taxCodes.length <= 1) {
    return <span className="text-sm">{label}</span>
  }
  const current = itemTaxCodeId(item)
  const codes = document.taxCodes.some((code) => code.id === current)
    ? document.taxCodes
    : [{ id: current, lines: item.taxes }, ...document.taxCodes]
  return (
    <Select
      value={current}
      onValueChange={(value) => {
        const code = codes.find((candidate) => candidate.id === value)
        if (code && code.id !== current) onChange(code)
      }}
    >
      <SelectTrigger
        size="sm"
        className="min-w-40"
        disabled={pending}
        aria-label={t`Imposto do item`}
      >
        {label}
      </SelectTrigger>
      <SelectContent>
        {codes.map((code) => (
          <SelectItem key={code.id} value={code.id}>
            {taxCodeLabel(code.lines, document.sellerCountry)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function TaxTotalsItems({
  document,
}: {
  document: BillingDocumentDetails
}) {
  return (
    <>
      {document.taxSummary.map((row) => {
        const base = formatFinanceMoney(row.baseCents, document.currency)
        return (
          <DetailsItem
            key={`${row.taxType}-${row.category}-${row.ratePercent}-${row.jurisdiction ?? ''}`}
            label={taxLineLabel(row, document.sellerCountry)}
            className="tabular-nums"
          >
            <span className="flex flex-col items-end">
              {formatFinanceMoney(row.taxCents, document.currency)}
              <span className="text-muted-foreground text-xs">
                {t`sobre ${base}`}
              </span>
            </span>
          </DetailsItem>
        )
      })}
      {document.taxCurrency && document.taxCurrencyTaxCents !== null ? (
        <DetailsItem
          label={t`Imposto em ${document.taxCurrency}`}
          className="tabular-nums"
        >
          {formatFinanceMoney(
            document.taxCurrencyTaxCents,
            document.taxCurrency,
          )}
        </DetailsItem>
      ) : null}
    </>
  )
}

function identifierLabel(scheme: string): string {
  const known = Object.entries(IDENTIFIER_SCHEMES).find(
    ([key]) => key === scheme,
  )
  return known ? known[1].localName : scheme
}

export function FrozenTaxDetails({
  document,
}: {
  document: BillingDocumentDetails
}) {
  const seller = document.sellerSnapshot
  const buyer = document.buyerSnapshot
  if (!seller && !buyer && document.legalMentions.length === 0) return null
  return (
    <DetailsSection title={t`Dados fiscais na emissão`}>
      <DetailsList>
        {seller
          ? seller.identifiers.map((identifier) => (
              <DetailsItem
                key={`seller-${identifier.scheme}-${identifier.value}`}
                label={t`Laboratório · ${identifierLabel(identifier.scheme)}`}
                className="font-mono"
              >
                {identifier.display}
              </DetailsItem>
            ))
          : null}
        {seller
          ? seller.taxRegistrations.map((registration) => (
              <DetailsItem
                key={`registration-${registration.taxType}-${registration.subdivision ?? ''}`}
                label={t`Laboratório · registro ${registration.taxType}`}
                className="font-mono"
              >
                {registration.registrationNumber}
              </DetailsItem>
            ))
          : null}
        {buyer
          ? buyer.identifiers.map((identifier) => (
              <DetailsItem
                key={`buyer-${identifier.scheme}-${identifier.value}`}
                label={t`Cliente · ${identifierLabel(identifier.scheme)}`}
                className="font-mono"
              >
                {identifier.display}
              </DetailsItem>
            ))
          : null}
      </DetailsList>
      {document.legalMentions.length > 0 ? (
        <Panel className="mt-3 flex flex-col gap-1.5 p-3.5 text-pretty text-sm">
          {document.legalMentions.map((mention) => (
            <p key={`${mention.key}-${mention.text}`}>{mention.text}</p>
          ))}
        </Panel>
      ) : null}
    </DetailsSection>
  )
}
