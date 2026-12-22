import { t } from '@lingui/core/macro'
import { methodNotValidatedText } from '@/features/jobs/detail-model'
import { Trans } from '@lingui/react/macro'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import {
  accreditationBodyRules,
  type ScopeVerdict,
} from '@calibra-facil/shared'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { formatNumber } from '@calibra-facil/shared/format'
import { formatDecimalValue } from '@calibra-facil/shared/decimal'

export type ScopeAssessmentView = {
  verdict: ScopeVerdict
  status: string | null
  findings: ReadonlyArray<{
    kind: string
    reason?: string | null
    pointValue: number
    pointUnit: string
    reportedU: string | null
    cmcValue: string | null
    cmcUnit: string | null
    coveragePercent?: string | null
  }>
  pointsTotal: number
}

type Tone = 'success' | 'warning' | 'default'

function verdictTitle(verdict: ScopeVerdict): string {
  switch (verdict) {
    case 'inside':
      return t`Dentro do escopo da acreditação`
    case 'partly_outside':
      return t`Parte dos pontos fora do escopo da acreditação`
    case 'outside':
      return t`Fora do escopo da acreditação`
    case 'unverified':
      return t`Escopo da acreditação não verificado`
    case 'not_accredited':
      return t`Sem acreditação`
  }
}

function verdictTone(verdict: ScopeVerdict): Tone {
  if (verdict === 'inside') return 'success'
  if (verdict === 'not_accredited') return 'default'
  return 'warning'
}

function verdictOutcome(verdict: ScopeVerdict, marked: boolean): string {
  switch (verdict) {
    case 'inside':
      return t`Todos os pontos estão dentro do escopo: o certificado sai com a acreditação.`
    case 'partly_outside':
      return marked
        ? t`O certificado sai com a acreditação, e os pontos fora do escopo vêm marcados com * e identificados.`
        : t`O certificado sai sem o símbolo de acreditação e sem menção à acreditação para os resultados.`
    case 'outside':
      return t`O certificado sai sem o símbolo de acreditação e sem menção à acreditação.`
    case 'unverified':
      return t`Nem todos os pontos puderam ser comparados ao escopo: o certificado sai sem o símbolo de acreditação.`
    case 'not_accredited':
      return t`O laboratório não tem acreditação ativa: o certificado sai sem o símbolo e sem menção à acreditação.`
  }
}

function pointText(value: number, unit: string): string {
  return `${formatNumber(value)} ${unit}`
}

function findingText(finding: ScopeAssessmentView['findings'][number]): string {
  const point = pointText(finding.pointValue, finding.pointUnit)
  if (finding.kind === 'u_below_cmc' && finding.reportedU != null) {
    const reported = `${formatDecimalValue(finding.reportedU)} ${finding.cmcUnit ?? ''}`
    const cmc = `${formatDecimalValue(finding.cmcValue)} ${finding.cmcUnit ?? ''}`
    return t`Ponto ${point}: incerteza ${reported} menor que a CMC ${cmc}.`
  }
  if (finding.kind === 'out_of_scope') {
    return t`Ponto ${point}: nenhuma linha do escopo cobre este ponto, este tipo de instrumento e este método.`
  }
  if (finding.reason === 'coverage_probability') {
    const percent = finding.coveragePercent ?? '—'
    return t`Ponto ${point}: a incerteza foi declarada a aproximadamente ${percent} %, e a CMC a aproximadamente 95 %; as duas não se comparam sem converter a incerteza, o que só uma avaliação do laboratório pode fazer.`
  }
  return t`Ponto ${point}: não pôde ser comparado ao escopo (sem incerteza ou unidade incompatível com a CMC).`
}

export function scopeAssessmentReasons(
  assessment: ScopeAssessmentView,
): string[] {
  if (assessment.status === 'NO_SCOPE_LINES') {
    return [t`Esta unidade não tem linhas de escopo cadastradas.`]
  }
  if (assessment.status === 'METHOD_NOT_VALIDATED') {
    return [methodNotValidatedText()]
  }
  return assessment.findings.map(findingText)
}

export function ScopeAssessmentPanel({
  assessment,
  bodyCode,
}: {
  assessment: ScopeAssessmentView
  bodyCode: string | null
}) {
  const rules = accreditationBodyRules(bodyCode)
  const marked =
    assessment.verdict === 'partly_outside' &&
    rules.partlyOutside === 'mark_and_identify'
  const reasons = scopeAssessmentReasons(assessment)
  const note =
    assessment.verdict === 'partly_outside' && rules.reviewNote
      ? translateUiText(rules.reviewNote)
      : null
  return (
    <Alert
      variant={verdictTone(assessment.verdict)}
      data-scope-verdict={assessment.verdict}
    >
      <AlertTitle>{verdictTitle(assessment.verdict)}</AlertTitle>
      <AlertDescription>
        <p>{verdictOutcome(assessment.verdict, marked)}</p>
        {reasons.length > 0 ? (
          <>
            <p className="mt-2 font-medium">
              <Trans>Por quê</Trans>
            </p>
            <ul className="list-disc pl-5 tabular-nums">
              {reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </>
        ) : null}
        {note ? <p className="mt-2">{note}</p> : null}
      </AlertDescription>
    </Alert>
  )
}
