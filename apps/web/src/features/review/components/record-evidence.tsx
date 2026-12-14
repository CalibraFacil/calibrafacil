import { ChevronRightIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import type { ReactElement, ReactNode } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'

import {
  CAPA_CATEGORY_LABELS,
  CAPA_SEVERITY_LABELS,
  CAPA_SOURCE_LABELS,
  NC_TYPE_LABELS,
  labelOf,
} from '@/features/quality/labels'

import type { ReviewItem, ReviewItemRef } from '../review-model'

type RecordRef = Exclude<ReviewItemRef, { kind: 'job' }>

type RecordSummary = {
  kind: string
  /** The heading, when the row's title is a long text shown as the body. */
  heading?: string
  facts: Array<{ label: string; value: ReactNode; mono?: boolean }>
  body?: string | null
  /** What the record page decides, in one sentence. */
  decision: string
  /** The button that opens the record page that runs the command. */
  link: ReactElement
  linkLabel: string
}

function methodRevision(version: string | number) {
  return t`Rev. ${version}`
}

function ncHeading(typeName: string) {
  return t`Não conformidade de ${typeName}`
}

function summaryOf(ref: RecordRef): RecordSummary {
  switch (ref.kind) {
    case 'method': {
      const { method } = ref
      const reviewed = method.status === 'TECHNICAL_REVIEWED'
      return {
        kind: t`Método`,
        facts: [
          {
            label: t({ message: 'Revisão', context: 'revision number' }),
            value: methodRevision(method.version),
            mono: true,
          },
          { label: t`Tipo de instrumento`, value: method.assetTypeName ?? '—' },
          {
            label: t`Escopo acreditado`,
            value: method.accreditedScope ? t`Sim` : t`Não`,
          },
          {
            label: t`Compilado em`,
            value: formatInstant(method.methodCompiledAt ?? null, 'date-time', {
              empty: t`Não compilado`,
            }),
          },
        ],
        body: method.description,
        decision: reviewed
          ? t`A revisão técnica foi feita: falta a aprovação da qualidade e a publicação, por quem não revisou.`
          : t`Aguarda a revisão técnica: conferir fórmulas, incertezas e validações compiladas.`,
        link: (
          <Link
            to="/dashboard/methods/$id"
            params={{ id: String(method.id) }}
          />
        ),
        linkLabel: reviewed
          ? t`Publicar na página do método`
          : t`Revisar na página do método`,
      }
    }
    case 'nc': {
      const { nc } = ref
      const type = labelOf(NC_TYPE_LABELS, nc.type)
      return {
        kind: t`Não conformidade`,
        heading: type ? ncHeading(type.toLowerCase()) : t`Não conformidade`,
        facts: [
          { label: t`Tipo`, value: type ?? '—' },
          { label: t`Detectada por`, value: nc.detectedByName ?? '—' },
          {
            label: t`Detectada em`,
            value: formatInstant(nc.detectedAt, 'date'),
          },
        ],
        body: nc.description,
        decision: t`Sem disposição: definir o que fazer com o trabalho afetado, com justificativa. Aprovar uma disposição é do gestor.`,
        link: <Link to="/dashboard/nc/$id" params={{ id: String(nc.id) }} />,
        linkLabel: t`Definir disposição na página da NC`,
      }
    }
    case 'capa': {
      const { capa } = ref
      return {
        kind: t`CAPA`,
        facts: [
          { label: t`Origem`, value: labelOf(CAPA_SOURCE_LABELS, capa.source) },
          {
            label: t`Severidade`,
            value: labelOf(CAPA_SEVERITY_LABELS, capa.severity),
          },
          {
            label: t`Categoria`,
            value: labelOf(CAPA_CATEGORY_LABELS, capa.category),
          },
          { label: t`Responsável`, value: capa.responsibleName ?? '—' },
          {
            label: t`Implementada em`,
            value: formatInstant(capa.implementedAt, 'date', {
              empty: t`Não informada`,
            }),
          },
          {
            label: t`Prazo`,
            value: formatCalendarDate(capa.dueDate, 'date', {
              empty: t`Sem prazo`,
            }),
          },
        ],
        body: capa.description,
        decision: t`Implementada: verificar a eficácia da ação e registrar a evidência antes de encerrar.`,
        link: (
          <Link to="/dashboard/capa/$id" params={{ id: String(capa.id) }} />
        ),
        linkLabel: t`Verificar na página da CAPA`,
      }
    }
    case 'competence': {
      const { competence } = ref
      return {
        kind: t`Competência`,
        facts: [
          { label: t`Pessoa`, value: competence.userName },
          {
            label: t`Tipo de instrumento`,
            value: competence.assetTypeName ?? '—',
          },
          {
            label: t`Solicitada em`,
            value: formatInstant(competence.createdAt, 'date'),
          },
        ],
        body: [competence.scopeDescription, competence.notes]
          .filter(Boolean)
          .join('\n\n'),
        decision: t`Treinamento concluído: avaliar a competência e registrar o resultado, que habilita ou não a pessoa.`,
        link: (
          <Link
            to="/dashboard/personnel/$id"
            params={{ id: String(competence.id) }}
          />
        ),
        linkLabel: t`Avaliar na página da competência`,
      }
    }
  }
}

/**
 * Methods, NC, CAPA and competences: the evidence summary from the list row,
 * and the decision on the record page that already runs it (their regulated
 * flows, with their own confirmations and reasons, are never rebuilt here).
 */
export function RecordEvidence({ item }: { item: ReviewItem }) {
  if (item.ref.kind === 'job') return null
  const summary = summaryOf(item.ref)
  return (
    <div className="@container relative flex min-w-0 flex-col gap-6 px-(--page-gutter) py-5">
      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground text-sm">{summary.kind}</span>
          <span className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
            {item.code}
          </span>
          <StatusBadge tone={item.status.tone}>{item.status.label}</StatusBadge>
        </div>
        <h2 className="text-balance font-semibold text-xl leading-tight">
          {summary.heading ?? item.title}
        </h2>
      </header>
      <Card className="p-4 sm:p-5">
        <dl className="grid gap-x-6 gap-y-3 @md:grid-cols-2 @3xl:grid-cols-3">
          {summary.facts.map((fact) => (
            <div key={fact.label} className="min-w-0">
              <dt className="text-muted-foreground text-xs">{fact.label}</dt>
              <dd
                className={cn(
                  'mt-0.5 break-words text-sm',
                  fact.mono && 'font-mono text-[0.8125rem] tabular-nums',
                )}
              >
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
        {summary.body ? (
          <p className="mt-4 whitespace-pre-line text-pretty border-t pt-4 text-sm">
            {summary.body}
          </p>
        ) : null}
      </Card>
    </div>
  )
}

/** The decision panel of a non-calibration item: what is decided and where. */
export function RecordDecision({ item }: { item: ReviewItem }) {
  if (item.ref.kind === 'job') return null
  const summary = summaryOf(item.ref)
  return (
    <div className="relative flex min-w-0 flex-col gap-4 p-4">
      <section aria-label={t`Decisão`} className="flex flex-col gap-3">
        <h2 className="font-medium text-muted-foreground text-sm">
          <Trans>A decidir</Trans>
        </h2>
        <p className="text-pretty text-sm">{summary.decision}</p>
        <Button className="w-full" render={summary.link}>
          {summary.linkLabel}
          <ChevronRightIcon aria-hidden />
        </Button>
      </section>
      <p className="text-pretty text-muted-foreground text-xs">
        <Trans>
          A decisão roda na página do registro, com a confirmação e o motivo que
          ela exige. Ao voltar, a fila mostra o estado confirmado pelo servidor.
        </Trans>
      </p>
    </div>
  )
}
