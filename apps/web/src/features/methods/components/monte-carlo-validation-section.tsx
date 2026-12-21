import { t } from '@lingui/core/macro'

import { formatCalibrationValue } from '@calibra-facil/shared'
import { formatInstant } from '@calibra-facil/shared/format'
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
  type MonteCarloRunView,
  type MonteCarloValidationView,
} from '@/features/methods/monte-carlo-model'

function intervalText(interval: { low: string; high: string } | null) {
  if (interval === null) return null
  const low = formatCalibrationValue(interval.low)
  const high = formatCalibrationValue(interval.high)
  return `[${low}; ${high}]`
}

function runVerdictBadge(run: MonteCarloRunView) {
  if (run.verdict === null) {
    return <StatusBadge tone="warning">{t`Sem resultado`}</StatusBadge>
  }
  const { tone, label } = monteCarloVerdictPresentation(run.verdict)
  return <StatusBadge tone={tone}>{label}</StatusBadge>
}

function pointText(run: MonteCarloRunView) {
  if (run.row === null) return run.model
  const point = run.row + 1
  return t`${run.model}, ponto ${point}`
}

function differenceText(run: MonteCarloRunView) {
  if (run.dLow === null || run.dHigh === null || run.delta === null) return null
  const low = formatCalibrationValue(run.dLow)
  const high = formatCalibrationValue(run.dHigh)
  const delta = formatCalibrationValue(run.delta)
  return t`${low} e ${high} (δ = ${delta})`
}

export function MonteCarloValidationSection({
  validation,
  stale,
  required,
  canRun,
  disabledReason,
  pending,
  onRun,
}: {
  validation: MonteCarloValidationView | null
  stale: boolean
  required: boolean
  canRun: boolean
  disabledReason?: string
  pending: boolean
  onRun: () => void
}) {
  const presentation =
    validation && !stale
      ? monteCarloVerdictPresentation(validation.verdict)
      : null
  return (
    <RecordSection
      title={t`Validação por Monte Carlo`}
      description={
        required
          ? t`Os diagnósticos da prévia põem em dúvida o intervalo de primeira ordem (não linearidade significativa ou uma contribuição não normal dominante). A aprovação pede esta validação: a propagação de distribuições da JCGM 101 compara o intervalo y ± U de cada ponto com o de Monte Carlo.`
          : t`Compara o intervalo y ± U de cada ponto dos cenários da prévia com o da propagação de distribuições da JCGM 101. Os diagnósticos deste método não a exigem para aprovar.`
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
              <p className="text-muted-foreground text-sm">
                {t`Feita em ${formatInstant(validation.ranAt, 'date-time')}, com o motor ${validation.engineVersion}, à tolerância de ${validation.significantDigits} algarismos significativos de u(y).`}
              </p>
            </div>
          ) : null}
          <TableFrame label={t`Pontos validados`} headerTint pinFirstColumn>
            <TableHeader>
              <TableRow>
                <TableHead>{t`Cenário e ponto`}</TableHead>
                <TableHead numeric>{t`y ± U`}</TableHead>
                <TableHead numeric>{t`Monte Carlo`}</TableHead>
                <TableHead numeric>{t`Diferença dos extremos`}</TableHead>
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
                    {intervalText(run.gum)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {intervalText(run.monteCarlo)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {differenceText(run)}
                  </TableCell>
                  <TableCell numeric className="font-mono">
                    {run.trials === null
                      ? null
                      : formatCalibrationValue(run.trials)}
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-col gap-1">
                      {runVerdictBadge(run)}
                      {run.problem ? (
                        <span className="text-muted-foreground text-xs">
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
