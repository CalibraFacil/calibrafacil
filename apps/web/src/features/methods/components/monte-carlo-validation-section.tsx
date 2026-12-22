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
  deltaBasisText,
  monteCarloJobStatusText,
  monteCarloVerdictPresentation,
  runFigure,
  shareOfExpandedUncertainty,
  typeAExplanation,
  type MonteCarloEndpointView,
  type MonteCarloJobView,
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

function trialsText(trials: string) {
  const count = formatGroupedUpToDecimalPlaces(trials, 0) ?? trials
  return t`${count} ensaios`
}

function pointText(run: MonteCarloRunView) {
  if (run.row === null) return run.model
  const point = run.row + 1
  return t`${run.model}, ponto ${point}`
}

function directionText(run: MonteCarloRunView, end: MonteCarloEndpointView) {
  const amount = runFigure(run, end.difference)
  const share = shareOfExpandedUncertainty(run, end.difference)
  switch (end.direction) {
    case 'equal':
      return t`Iguais`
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
  }
}

function toleranceText(run: MonteCarloRunView) {
  if (run.delta === null) return null
  const delta = withUnit(runFigure(run, run.delta), run.unit)
  const share = shareOfExpandedUncertainty(run, run.delta)
  const figure = share === null ? delta : t`${delta} (${share} % de U)`
  return run.deltaBasis === null
    ? figure
    : `${figure}, ${deltaBasisText(run.deltaBasis)}`
}

function EndpointLine({
  lower,
  run,
  end,
}: {
  lower: boolean
  run: MonteCarloRunView
  end: MonteCarloEndpointView | null
}) {
  if (end === null) return null
  const text = directionText(run, end)
  return (
    <span className="flex flex-col items-end">
      <span className="tabular-nums">
        {lower ? t`Inferior: ${text}` : t`Superior: ${text}`}
      </span>
      <span className="text-muted-foreground text-xs">
        {stateText(end.state)}
      </span>
    </span>
  )
}

function EndpointsCell({ run }: { run: MonteCarloRunView }) {
  const tolerance = toleranceText(run)
  if (run.low === null && run.high === null && tolerance === null) return null
  return (
    <span className="flex flex-col items-end gap-1.5 whitespace-nowrap">
      <EndpointLine lower run={run} end={run.low} />
      <EndpointLine lower={false} run={run} end={run.high} />
      {tolerance === null ? null : (
        <span className="text-muted-foreground tabular-nums text-xs">
          {t`δ = ${tolerance}`}
        </span>
      )}
    </span>
  )
}

function IntervalsCell({ run }: { run: MonteCarloRunView }) {
  const gum = intervalText(run, run.gum)
  const monteCarlo = intervalText(run, run.monteCarlo)
  return (
    <span className="flex flex-col items-end gap-1 whitespace-nowrap">
      {gum === null ? null : (
        <span className="tabular-nums">{t`y ± U: ${gum}`}</span>
      )}
      {monteCarlo === null ? null : (
        <span className="tabular-nums">{t`Monte Carlo: ${monteCarlo}`}</span>
      )}
    </span>
  )
}

export function MonteCarloValidationSection({
  validation,
  stale,
  required,
  correlatedModels,
  canRun,
  disabledReason,
  pending,
  job,
  onRun,
  canCancel,
  cancelPending,
  onCancel,
}: {
  validation: MonteCarloValidationView | null
  stale: boolean
  required: boolean
  correlatedModels: readonly {
    label: string
    quantities: readonly string[]
  }[]
  canRun: boolean
  disabledReason?: string
  pending: boolean
  job: MonteCarloJobView | null
  onRun: () => void
  canCancel: boolean
  cancelPending: boolean
  onCancel: () => void
}) {
  const jobStatus = monteCarloJobStatusText(job)
  const presentation =
    validation && !stale
      ? monteCarloVerdictPresentation(validation.verdict, required)
      : null
  return (
    <RecordSection
      title={t`Validação por Monte Carlo`}
      description={
        required
          ? t`Os diagnósticos da prévia põem em dúvida o intervalo de primeira ordem (não linearidade significativa, uma contribuição não normal dominante, ou uma incerteza combinada nula onde a de segunda ordem não é nula). A aprovação pede esta validação: a propagação de distribuições da JCGM 101 compara o intervalo y ± U de cada ponto com o de Monte Carlo, e recusa um intervalo y ± U mais curto que o de Monte Carlo.`
          : t`Compara o intervalo y ± U de cada ponto dos cenários da prévia com o da propagação de distribuições da JCGM 101. Os diagnósticos deste método não a exigem para aprovar, e o resultado não recusa a aprovação; um resultado otimista registrado é confirmado por quem aprova.`
      }
      action={
        canCancel ? (
          <Button
            variant="outline"
            size="sm"
            loading={cancelPending}
            disabled={disabledReason !== undefined}
            title={disabledReason}
            onClick={onCancel}
          >
            {t`Cancelar a validação`}
          </Button>
        ) : canRun ? (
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
      {correlatedModels.map(({ label, quantities }) => {
        const quantityList = quantities.map((name) => `“${name}”`).join(', ')
        return (
          <p key={label} className="max-w-3xl text-pretty text-sm leading-6">
            {t`“${label}” declara correlações entre grandezas, e ${quantityList} têm outra distribuição declarada (retangular, triangular, Student t…). O motor avalia os termos de segunda ordem e a contribuição dominante com as correlações, mas toma essas grandezas como normais, e a simulação também as sorteia como normais: nem os diagnósticos nem o Monte Carlo reproduzem a forma declarada delas. Quem revisa julga o fator de abrangência pelo orçamento.`}
          </p>
        )
      })}
      {jobStatus ? (
        <div className="flex flex-col gap-1.5">
          <StatusBadge tone={jobStatus.tone} className="w-fit">
            {t`Última validação pedida`}
          </StatusBadge>
          <p className="max-w-3xl text-pretty text-sm leading-6">
            {jobStatus.text}
          </p>
        </div>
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
                {t`Feita em ${formatInstant(validation.ranAt, 'date-time')}, com o motor ${validation.engineVersion}. A tolerância δ é meia unidade no último de ${validation.significantDigits} algarismos significativos da incerteza-padrão do resultado comparado, tantos quantos o certificado imprime para U; a tabela a mostra na unidade da grandeza e como fração de U, diz de qual incerteza foi formada, e diz em cada extremo para que lado y ± U difere e se o sorteio decide a diferença.`}
              </p>
            </div>
          ) : null}
          <TableFrame label={t`Pontos validados`} headerTint pinFirstColumn>
            <TableHeader>
              <TableRow>
                <TableHead>{t`Cenário e ponto`}</TableHead>
                <TableHead numeric>{t`Intervalos`}</TableHead>
                <TableHead numeric>{t`Extremos de y ± U`}</TableHead>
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
                  <TableCell numeric>
                    <IntervalsCell run={run} />
                  </TableCell>
                  <TableCell numeric>
                    <EndpointsCell run={run} />
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col gap-1">
                      {runOutcomeBadge(run, required)}
                      {run.trials === null ? null : (
                        <span className="text-muted-foreground tabular-nums text-xs">
                          {trialsText(run.trials)}
                        </span>
                      )}
                      {run.typeA !== null && run.typeA.length > 0 ? (
                        <span className="text-muted-foreground max-w-xs text-pretty text-xs">
                          {typeAExplanation(run.typeA)}
                        </span>
                      ) : null}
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
