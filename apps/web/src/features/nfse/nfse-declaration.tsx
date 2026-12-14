import { t } from '@lingui/core/macro'
import { TriangleAlertIcon } from 'lucide-react'
import type { NfseDpsDraft } from '@calibra-facil/schemas'
import { Badge } from '@calibra-facil/ui/badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { formatFinanceMoney } from '@/lib/finance-formatters'

import { draftNetCents, draftPreview, type DraftPreviewSection } from './forms'

type Row = DraftPreviewSection['rows'][number]

function Value({ row }: { row: Row }) {
  if (!row.missing) return <>{row.value}</>
  return (
    <span
      data-missing=""
      className={cn(
        'inline-flex items-start gap-1.5',
        STATUS_TONE.warning.text,
      )}
    >
      <TriangleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>{row.value}</span>
    </span>
  )
}

function Group({
  section,
  className,
}: {
  section: DraftPreviewSection
  className?: string
}) {
  const titleId = `nfse-declaration-${section.id}`
  return (
    <section
      aria-labelledby={titleId}
      data-group={section.id}
      className={cn('flex min-w-0 flex-col gap-2 px-4 py-3.5', className)}
    >
      <h3 id={titleId} className="font-medium text-muted-foreground text-xs">
        {section.title}
      </h3>
      <dl className="flex flex-col gap-2 text-sm">
        {section.rows.map((row) => (
          <div key={row.label} className="flex min-w-0 flex-col">
            <dt className="text-muted-foreground text-xs">{row.label}</dt>
            <dd className="min-w-0 break-words">
              <Value row={row} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function NfseDeclaration({
  draft,
  currency,
  position,
}: {
  draft: NfseDpsDraft
  currency: string
  position?: { index: number; total: number }
}) {
  const sections = draftPreview(draft, (cents) =>
    formatFinanceMoney(cents, currency),
  )
  const byId = (id: DraftPreviewSection['id']) =>
    sections.find((section) => section.id === id)
  const provider = byId('provider')
  const customer = byId('customer')
  const service = byId('service')
  const amounts = byId('amounts')
  const ibsCbs = byId('ibs_cbs')
  const net = formatFinanceMoney(draftNetCents(draft), currency)
  const index = position?.index ?? 1
  const total = position?.total ?? 1

  return (
    <article
      aria-label={t`Declaração que será enviada`}
      data-slot="nfse-declaration"
      className="overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xs/5"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b px-4 py-2.5">
        <p className="font-medium text-sm">
          {t`Declaração de prestação de serviço`}
        </p>
        {total > 1 ? (
          <Badge variant="outline">{t`Nota ${index} de ${total}`}</Badge>
        ) : null}
      </header>

      {amounts ? (
        <section
          aria-labelledby="nfse-declaration-amounts"
          data-group="amounts"
          className="grid gap-x-6 gap-y-3 border-b px-4 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3
              id="nfse-declaration-amounts"
              className="font-medium text-muted-foreground text-xs"
            >
              {amounts.title}
            </h3>
            <p
              data-slot="nfse-declaration-total"
              className="font-semibold text-2xl tabular-nums leading-8 tracking-[-0.015em]"
            >
              {net}
            </p>
            <p className="text-muted-foreground text-xs">
              {t`Valor líquido da nota`}
            </p>
          </div>
          <dl className="flex min-w-0 flex-col gap-1.5 text-sm">
            {amounts.rows.map((row) => (
              <div
                key={row.label}
                className={cn(
                  'flex min-w-0 items-baseline justify-between gap-4',
                  row.emphasis && 'border-t pt-1.5 font-medium',
                )}
              >
                <dt className="shrink-0 text-muted-foreground">{row.label}</dt>
                <dd className="min-w-0 break-words text-end tabular-nums">
                  <Value row={row} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <div className="grid divide-y border-b sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {provider ? <Group section={provider} /> : null}
        {customer ? <Group section={customer} /> : null}
      </div>

      {service ? <Group section={service} /> : null}
      {ibsCbs ? <Group section={ibsCbs} className="border-t" /> : null}
    </article>
  )
}
