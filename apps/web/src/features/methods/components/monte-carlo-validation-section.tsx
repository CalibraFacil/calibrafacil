import { t } from '@lingui/core/macro'

import { formatInstant } from '@calibra-facil/shared/format'
import { formatGroupedUpToDecimalPlaces } from '@calibra-facil/shared/decimal'
import { Button } from '@calibra-facil/ui/button'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'

import { RecordSection } from '@/components/record/record-section'
import {
  monteCarloVerdictPresentation,
  runFigure,
  shareOfExpandedUncertainty,
  type MonteCarloEndpointView,
  type MonteCarloRunView,
  type MonteCarloValidationView,
} from '@/features/methods/monte-carlo-model'

function withUnit(value: string, unit: string | null) {
  return unit ? `${value} ${unit}` : value
}

function intervalText(
  run: MonteCarloRunView,
  interval: { low: string; high: string } | null,
) {
  if (interval === null) return null
  const low = runFigure(run, interval.low)
  const high = runFigure(run, interval.high)
  return `[${low}; ${high}]`
}

function runOutcomeBadge(run: MonteCarloRunView, required: boolean) {
  if (run.outcome === null) {
    return <StatusBadge tone="warning">{t`Sem resultado`}</StatusBadge>
  }
  const { tone, label } = monteCarloVerdictPresentation(run.outcome, required)
  return <StatusBadge tone={tone}>{label}</StatusBadge>
}

function pointText(run: MonteCarloRunView) {
  if (run.row === null) return run.model
  const point = run.row + 1
  return t`${run.model}, ponto ${point}`
}

function directionText(run: MonteCarloRunView, end: MonteCarloEndpointView) {
  const amount = withUnit(runFigure(run, end.difference), run.unit)
  const share = shareOfExpandedUncertainty(run, end.difference)
  switch (end.direction) {
    case 'equal':
      return t`Iguais`
    case 'unresolved':
      return t`${amount}, sentido não legível`
    case 'wider':
      return share === null
        ? t`${amount} mais largo`
        : t`${amount} mais largo (${share} % de U)`
    case 'shorter':
      return share === null
        ? t`${amount} mais curto`
        : t`${amount} mais curto (${share} % de U)`
  }
}

function stateText(state: MonteCarloEndpointView['state']) {
  switch (state) {
    case 'within':
      return t`dentro de δ`
    case 'undecided':
      return t`não decidido pelo sorteio`
    case 'beyond':
      return t`além de δ`
    case null:
      return t`sem tolerância: medido, não julgado`
  }
}

function EndpointCell({
  run,
  end,
}: {
  run: MonteCarloRunView
  end: MonteCarloEndpointView | null
}) {
  if (end === null) return null
  return (
    <span className="flex flex-col items-end">
      <span>{directionText(run, end)}</span>
      <span className="text-muted-foreground font-sans text-xs">
        {stateText(end.state)}
      </span>
    </span>
  )
}

function toleranceText(run: MonteCarloRunView) {
  if (run.delta === null) return null
  const delta = withUnit(runFigure(run, run.delta), run.unit)
  const share = shareOfExpandedUncertainty(run, run.delta)
  return share === null ? delta : t`${delta} (${share} % de U)`
}

export function MonteCarloValidationSection({
  validation,
  stale,
  required,
  correlatedModels,
  canRun,
  disabledReason,
  pending,
  onRun,
}: {
  validation: MonteCarloValidationView | null
  stale: boolean
  required: boolean
  correlatedModels: readonly string[]
  canRun: boolean
  disabledReason?: string
  pending: boolean
  onRun: () => void
}) {
  const presentation =
    validation && !stale
      ? monteCarloVerdictPresentation(validation.verdict, required)
      : null
  const correlated = correlatedModels.map((label) => `“${label}”`).join(', ')
  return (
    <RecordSection
      title={t`Validação por Monte Carlo`}
      description={
        required
          ? t`Os diagnósticos da prévia põem em dúvida o intervalo de primeira ordem (não linearidade significativa, uma contribuição não normal dominante, ou uma incerteza combinada nula onde a de segunda ordem não é nula). A aprovação pede esta validação: a propagação de distribuições da JCGM 101 compara o intervalo y ± U de cada ponto com o de Monte Carlo, e recusa um intervalo y ± U mais curto que o de Monte Carlo.`
          : t`Compara o intervalo y ± U de cada ponto dos cenários da prévia com o da propagação de distribuições da JCGM 101. Os diagnósticos deste método não a exigem para aprovar, e o resultado não recusa a aprovação.`
      }
      action={
        canRun ? (
          <Button
            variant="outline"
            size="sm"
            loading={pending}
            disabled={disabledReason !== undefined}
            title={disabledReason}
            onClick={onRun}
          >
            {pending
              ? t`Validando…`
              : validation
                ? t`Validar de novo`
                : t`Validar por Monte Carlo`}
          </Button>
        ) : undefined
      }
    >
      {correlatedModels.length > 0 ? (
        <p className="max-w-3xl text-pretty text-sm leading-6">
          {t`${correlated} declara correlações. Com elas, o motor não verifica a contribuição dominante nem os termos de segunda ordem, e a simulação sorteia as grandezas correlacionadas como normais: a ausência de dúvida nos diagnósticos não mostra que o intervalo de primeira ordem vale para este modelo. Quem revisa julga o fator de abrangência pelo orçamento.`}
        </p>
      ) : null}
      {pending ? (
        <p className="text-muted-foreground text-sm">
          {t`A simulação roda no servidor, fora da tela; pode levar alguns segundos por ponto.`}
        </p>
      ) : null}
      {validation === null ? (
        <p className="text-muted-foreground text-sm">
          {required ? t`Ainda não validado.` : t`Nenhuma validação registrada.`}
        </p>
      ) : stale ? (
        <p className="text-sm">
          {t`A validação registrada é de outra versão deste método. Valide de novo.`}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {presentation ? (
            <div className="flex flex-col gap-1.5">
              <StatusBadge tone={presentation.tone} className="w-fit">
                {presentation.label}
              </StatusBadge>
              <p className="max-w-3xl text-pretty text-sm leading-6">
                {presentation.meaning}
              </p>
              <p className="text-muted-foreground max-w-3xl text-pretty text-sm">
                {t`Feita em ${formatInstant(validation.ranAt, 'date-time')}, com o motor ${validation.engineVersion}. A tolerância δ é meia unidade no último de ${validation.significantDigits} algarismos significativos de u(y), tantos quantos o certificado imprime para U; a tabela a mostra na unidade da grandeza e como fração de U, e diz em cada extremo para que lado y ± U difere.`}
              </p>
            </div>
          ) : null}
          <TableFrame label={t`Pontos validados`} headerTint pinFirstColumn>
            <TableHeader>
              <TableRow>
                <TableHead>{t`Cenário e ponto`}</TableHead>
                <TableHead numeric>{t`y ± U`}</TableHead>
                <TableHead numeric>{t`Monte Carlo`}</TableHead>
                <TableHead numeric>{t`Extremo inferior de y ± U`}</TableHead>
                <TableHead numeric>{t`Extremo superior de y ± U`}</TableHead>
                <TableHead numeric>{t`Tolerância δ`}</TableHead>
                <TableHead numeric>{t`Ensaios`}</TableHead>
                <TableHead>{t`Resultado`}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {validation.runs.map((run) => (
                <TableRow key={run.key}>
                  <TableCell>
                    <span className="flex flex-col">
                      <span>{pointText(run)}</span>
                      <span className="text-muted-foreground text-xs">
                        {run.scenario}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {intervalText(run, run.gum)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {intervalText(run, run.monteCarlo)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    <EndpointCell run={run} end={run.low} />
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    <EndpointCell run={run} end={run.high} />
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {toleranceText(run)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {run.trials === null
                      ? null
                      : formatGroupedUpToDecimalPlaces(run.trials, 0)}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col gap-1">
                      {runOutcomeBadge(run, required)}
                      {run.problem ? (
                        <span className="text-muted-foreground max-w-xs text-pretty text-xs">
                          {run.problem}
                        </span>
                      ) : null}
                      {run.stabilized === false ? (
                        <span className="text-muted-foreground text-xs">
                          {t`A simulação parou no limite de ensaios antes de estabilizar.`}
                        </span>
                      ) : null}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableFrame>
        </div>
      )}
    </RecordSection>
  )
}
