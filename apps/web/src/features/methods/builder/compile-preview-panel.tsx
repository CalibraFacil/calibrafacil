import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { Label } from '@calibra-facil/ui/label'
import { Textarea } from '@calibra-facil/ui/textarea'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Field } from '@calibra-facil/ui/field'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { describeDiagnostic } from './diagnostics'
import { FormulaExpression } from '@/features/methods/components/formula-expression'
import {
  variableDisplayName,
  type MethodVariableGlossary,
} from '@/features/methods/variable-glossary'
import type {
  MethodCompileResult,
  MethodDiagnostic,
  MethodPreviewResult,
} from './types'

export const COMPILE_PANEL_ID = 'mb-compilacao'

const EYEBROW = 'font-medium text-muted-foreground text-xs'

const SEVERITY: Record<string, { tone: SignalTone; label: MessageDescriptor }> =
  {
    error: { tone: 'critical', label: msg`Erro` },
    warning: { tone: 'warning', label: msg`Aviso` },
    info: { tone: 'info', label: msg`Informação` },
  }

function severityOf(severity: string): { tone: SignalTone; label: string } {
  const known = SEVERITY[severity]
  return known
    ? { tone: known.tone, label: i18n._(known.label) }
    : { tone: 'neutral', label: severity }
}

export function CompilePreviewPanel({
  glossary,
  compileResult,
  compileFailed = false,
  diagnostics,
  previewResult,
  sampleDataText,
  onSampleDataTextChange,
}: {
  glossary: MethodVariableGlossary
  compileResult: MethodCompileResult | null
  compileFailed?: boolean
  diagnostics: Array<MethodDiagnostic>
  previewResult: MethodPreviewResult | null
  sampleDataText: string
  onSampleDataTextChange: (value: string) => void
}) {
  return (
    <aside
      id={COMPILE_PANEL_ID}
      tabIndex={-1}
      aria-label={t`Compilação e preview`}
      className="flex min-w-0 scroll-mt-16 flex-col gap-4 outline-none xl:sticky xl:top-4 xl:max-h-[calc(100svh-9rem)] xl:overflow-y-auto"
    >
      <Panel className="p-4">
        <PanelHeader
          title={t`Compilação`}
          description={t`Fingerprint, fórmulas normalizadas e diagnósticos.`}
        />
        <div className="mt-4 space-y-4">
          <ResultLine
            label={t`Fingerprint`}
            value={compileResult?.fingerprint}
            emptyText={
              compileResult === null
                ? t`Aguardando compilação`
                : compileFailed
                  ? t`Não gerado: a compilação não foi concluída`
                  : t`Não gerado: corrija os erros e compile de novo`
            }
          />
          <DiagnosticsList diagnostics={diagnostics} />
          <div className="space-y-2">
            <Label className={EYEBROW}>{t`Fórmulas normalizadas`}</Label>
            {compileResult?.normalizedFormulas.length ? (
              <div className="space-y-2">
                {compileResult.normalizedFormulas.map((formula) => (
                  <div key={formula.outputKey} className="text-xs">
                    <div className="font-semibold">
                      {variableDisplayName(formula.outputKey, glossary)}
                    </div>
                    <FormulaExpression
                      className="mt-0.5"
                      expression={formula.normalizedExpression}
                      glossary={glossary}
                      legend={false}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                {t`Nenhuma fórmula normalizada ainda.`}
              </p>
            )}
          </div>
        </div>
      </Panel>

      <Panel className="p-4">
        <PanelHeader
          title={t`Preview`}
          description={t`Dados de exemplo enviados ao endpoint de preview.`}
        />
        <div className="mt-4 space-y-4">
          <Field label={t`Dados de exemplo`}>
            <Textarea
              value={sampleDataText}
              onChange={(event) => onSampleDataTextChange(event.target.value)}
              rows={8}
              className="font-mono text-xs"
            />
          </Field>
          <JsonBlock label={t`Resultados`} value={previewResult?.results} />
          {previewResult?.normalizedData && (
            <JsonBlock
              label={t`Dados normalizados`}
              value={previewResult.normalizedData}
            />
          )}
        </div>
      </Panel>
    </aside>
  )
}

function DiagnosticsList({
  diagnostics,
}: {
  diagnostics: Array<MethodDiagnostic>
}) {
  if (diagnostics.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t`Nenhum diagnóstico retornado.`}
      </p>
    )
  }

  return (
    <ul className="space-y-2" aria-label={t`Diagnósticos`}>
      {diagnostics.map((diagnostic, index) => {
        const { tone, label } = severityOf(diagnostic.severity)
        const view = describeDiagnostic(diagnostic)
        return (
          <li
            key={`${diagnostic.message}-${index}`}
            className={cn(
              'rounded-lg border p-3 text-sm',
              STATUS_TONE[tone].alert,
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={tone}>{label}</StatusBadge>
              {diagnostic.code && (
                <span className="font-mono text-muted-foreground text-xs">
                  {diagnostic.code}
                </span>
              )}
            </div>
            <p className="mt-2 text-pretty">{view.message}</p>
            {view.detail ? (
              <Collapsible className="mt-2">
                <CollapsibleTrigger className="text-muted-foreground text-xs underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {t`Detalhe técnico`}
                </CollapsibleTrigger>
                <CollapsiblePanel>
                  <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md border bg-background/60 p-2 font-mono text-xs">
                    {view.detail}
                  </pre>
                </CollapsiblePanel>
              </Collapsible>
            ) : null}
            {diagnostic.path && diagnostic.path !== 'draft' && (
              <p className="mt-1 break-all font-mono text-muted-foreground text-xs">
                {diagnostic.path}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ResultLine({
  label,
  value,
  emptyText,
}: {
  label: string
  value?: string
  emptyText: string
}) {
  return (
    <div className="space-y-1.5">
      <Label className={EYEBROW}>{label}</Label>
      <div className="min-h-9 break-all rounded-lg border bg-muted/48 px-3 py-2 font-mono text-xs">
        {value || (
          <span className="break-normal font-sans text-muted-foreground text-sm">
            {emptyText}
          </span>
        )}
      </div>
    </div>
  )
}

function JsonBlock({
  label,
  value,
}: {
  label: string
  value?: Record<string, unknown>
}) {
  return (
    <div className="space-y-1.5">
      <Label className={EYEBROW}>{label}</Label>
      <pre className="max-h-60 overflow-auto rounded-lg border bg-muted/48 p-3 text-xs">
        {JSON.stringify(value ?? {}, null, 2)}
      </pre>
    </div>
  )
}
