import { t } from '@lingui/core/macro'
import { type ReactNode } from 'react'
import type { MethodGovernance } from '@calibra-facil/client-runtime'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'

/**
 * Renders a template's metrology governance — the "informed, not trust-me"
 * surface a lab reviews before adopting: the measurand/model, the open
 * [VERIFICAR] items (promoted to the top, action-first), the situational
 * components, the cited sources, conformance notes, and a provenance-aware worked
 * example. Content is served verbatim from the catalog; nothing is invented here.
 */

type VerificarSeverity = MethodGovernance['verificarItems'][number]['severity']

/**
 * Visible treatment per severity. No "platform"/destructive branch — that item is
 * gone from the data (it never applied to the single-scalar platform templates),
 * so nothing here screams "do not use". `action` reads as a warning to act on;
 * everything else reads neutral.
 */
function severityMeta(severity: VerificarSeverity): {
  label: string
  tone: SignalTone
} {
  if (severity === 'action') {
    return { label: t`Verificar antes do uso`, tone: 'warning' }
  }
  return { label: t`Informativo`, tone: 'neutral' }
}

function appliesWhenLabel(condition: string): string {
  return t`— aplica-se quando: ${condition}`
}

function openPdfLabel(title: string): string {
  return t`Abrir ${title} em PDF`
}

export function TemplateGovernancePanel({
  governance,
}: {
  governance: MethodGovernance
}) {
  const modelLabel =
    governance.model === 'gum_measurement_model'
      ? t`Modelo GUM (motor)`
      : t`Fórmulas explícitas`

  // Promote action items to the top — they are the most actionable content.
  // Spread first so the original array is not mutated (no toSorted: the web
  // tsconfig lib target predates ES2023).
  const verificarItems = [...governance.verificarItems].sort(
    (a, b) =>
      (a.severity === 'action' ? 0 : 1) - (b.severity === 'action' ? 0 : 1),
  )

  return (
    <Panel className="divide-y divide-foreground/10">
      <section className="p-4 sm:p-5">
        <PanelHeader title={governance.measurand} />
        <p className="mt-2 text-pretty text-sm text-muted-foreground">
          {governance.summary}
        </p>
        <Badge variant="outline" className="mt-2">
          {modelLabel}
        </Badge>
      </section>

      <LabelledSection title={t`A verificar antes do uso`}>
        <ul className="space-y-2.5">
          {verificarItems.map((item, index) => {
            const sev = severityMeta(item.severity)
            return (
              <li
                key={`${item.ref ?? 'item'}-${index}`}
                className="rounded-lg border bg-muted/32 p-3"
              >
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <StatusBadge tone={sev.tone}>{sev.label}</StatusBadge>
                  {item.ref ? (
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {item.ref}
                    </span>
                  ) : null}
                </div>
                <p className="text-pretty text-sm">{item.item}</p>
              </li>
            )
          })}
        </ul>
      </LabelledSection>

      {governance.omittedComponents.length > 0 ? (
        <LabelledSection title={t`Componentes situacionais`}>
          <ul className="space-y-1.5">
            {governance.omittedComponents.map((omitted) => (
              <li key={omitted.ref} className="text-sm">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {omitted.ref}
                </span>{' '}
                <span className="text-pretty">{omitted.component}</span>
                {omitted.appliesWhen ? (
                  <span className="text-muted-foreground">
                    {' '}
                    {appliesWhenLabel(omitted.appliesWhen)}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-pretty text-sm text-muted-foreground">
            {t`Avalie se algum destes componentes se aplica ao seu processo antes de declarar o orçamento de incerteza.`}
          </p>
        </LabelledSection>
      ) : null}

      <LabelledSection title={t`Fontes`}>
        <ul className="space-y-1.5">
          {governance.sources.map((source) => (
            <li
              key={`${source.title}-${source.edition}`}
              className="flex items-baseline justify-between gap-3 text-sm"
            >
              <span className="min-w-0">
                <span className="font-medium">{source.title}</span>{' '}
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {source.edition}
                </span>
                {source.section ? (
                  <span className="text-muted-foreground">
                    {' '}
                    · {source.section}
                  </span>
                ) : null}
              </span>
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={openPdfLabel(source.title)}
                  className="shrink-0 font-mono text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {t`PDF ↗`}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </LabelledSection>

      {governance.conformanceNotes.length > 0 ? (
        <LabelledSection title={t`Notas de conformidade`}>
          <ul className="space-y-1.5">
            {governance.conformanceNotes.map((note) => (
              <li key={note.ref} className="text-sm">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {note.ref}
                </span>{' '}
                <span className="text-pretty text-muted-foreground">
                  {note.note}
                </span>
              </li>
            ))}
          </ul>
        </LabelledSection>
      ) : null}

      {governance.workedExample ? (
        <LabelledSection title={t`Exemplo verificado`}>
          <div className="flex flex-wrap items-center gap-2">
            {governance.workedExample.provenance === 'cited_guide_table' ? (
              <StatusBadge tone="ok">{t`Reproduz o guia`}</StatusBadge>
            ) : (
              <Badge variant="outline">{t`Verificação interna do motor`}</Badge>
            )}
            <span className="text-sm text-muted-foreground">
              {governance.workedExample.source}
            </span>
          </div>
          {governance.workedExample.provenance !== 'cited_guide_table' ? (
            <p className="mt-1 text-pretty text-xs text-muted-foreground">
              {t`Confere o cálculo do motor — não o processo de medição do seu laboratório.`}
            </p>
          ) : null}
        </LabelledSection>
      ) : null}
    </Panel>
  )
}

function LabelledSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}
