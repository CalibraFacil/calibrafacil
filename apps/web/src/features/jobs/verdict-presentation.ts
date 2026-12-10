import { HugeiconsIcon } from '@hugeicons/react'
import {
  CheckmarkBadge02Icon,
  Alert02Icon,
  Clock01Icon,
} from '@hugeicons/core-free-icons'
import {
  DecisionRuleIcon,
  EnvironmentalConditionsIcon,
  ExpandedUncertaintyIcon,
  InToleranceIcon,
  OutOfToleranceIcon,
  TraceabilityChainIcon,
} from '@calibra-facil/ui/metrology-icons'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  type JobVerdict,
  type JobVerdictLevel,
} from '@/features/jobs/detail-model'
import { type SignalTone } from '@calibra-facil/ui/instrument-panel'

type HugeIcon = Parameters<typeof HugeiconsIcon>[0]['icon']

export const VERDICT_PRESENTATION: Record<
  JobVerdictLevel,
  {
    label: string
    description: string
    tone: SignalTone
    icon: HugeIcon
  }
> = {
  conforme: {
    label: 'Conforme',
    description: 'Todos os critérios e pontos dentro da tolerância.',
    tone: 'ok',
    icon: CheckmarkBadge02Icon,
  },
  nao_conforme: {
    label: 'Não conforme',
    description: 'Há critérios reprovados ou pontos fora da tolerância.',
    tone: 'critical',
    icon: Alert02Icon,
  },
  atencao: {
    label: 'Conforme com ressalvas',
    description: 'Avisos ou condições ambientais exigem justificativa.',
    tone: 'warning',
    icon: Alert02Icon,
  },
  nao_avaliado: {
    label: 'Conformidade não avaliada',
    description:
      'Nenhum ponto com tolerância e nenhum critério de aceitação foram avaliados. Confira as leituras antes de aprovar.',
    tone: 'warning',
    icon: Alert02Icon,
  },
  incompleto: {
    label: 'Evidência incompleta',
    description: 'Faltam leituras ou resultados calculados.',
    tone: 'neutral',
    icon: Clock01Icon,
  },
}

/** The verdict's icon tile: the tone's tinted surface (status-tone tokens). */
export const VERDICT_EMBLEM_CLASS: Record<SignalTone, string> = {
  ok: STATUS_TONE.ok.surface,
  critical: STATUS_TONE.critical.surface,
  warning: STATUS_TONE.warning.surface,
  info: STATUS_TONE.info.surface,
  neutral: STATUS_TONE.neutral.surface,
}

/** The verdict's headline colour; a neutral verdict stays full-strength text. */
export const VERDICT_TEXT_CLASS: Record<SignalTone, string> = {
  ok: STATUS_TONE.ok.text,
  critical: STATUS_TONE.critical.text,
  warning: STATUS_TONE.warning.text,
  info: STATUS_TONE.info.text,
  neutral: 'text-foreground',
}

export type VerdictTile = {
  key: string
  icon: HugeIcon
  label: string
  value: string
  hint?: string
  tone: SignalTone
  /**
   * What the tone means, for a screen reader: the dot and the icon that
   * carry it on screen are decorative. Empty when the tile is neutral.
   */
  statusText: string
}

/** The tone's word when a tile carries no finding of its own. */
const TONE_STATUS_TEXT: Record<SignalTone, string> = {
  ok: 'dentro do esperado',
  critical: 'requer atenção',
  warning: 'atenção',
  info: '',
  neutral: '',
}

export function buildVerdictTiles(verdict: JobVerdict): VerdictTile[] {
  const tiles: Array<
    Omit<VerdictTile, 'statusText'> & { statusText?: string }
  > = [
    {
      key: 'points',
      icon:
        verdict.pointsOutOfTolerance > 0 ? OutOfToleranceIcon : InToleranceIcon,
      label: 'Pontos na tolerância',
      value:
        verdict.pointsTotal > 0
          ? `${verdict.pointsWithin}/${verdict.pointsTotal}`
          : '—',
      hint: verdict.pointsTotal > 0 ? 'pontos' : 'sem pontos',
      statusText:
        verdict.pointsOutOfTolerance > 0
          ? `${verdict.pointsOutOfTolerance} fora da tolerância`
          : undefined,
      tone:
        verdict.pointsTotal === 0
          ? 'neutral'
          : verdict.pointsOutOfTolerance > 0
            ? 'critical'
            : 'ok',
    },
    {
      key: 'criteria',
      icon: DecisionRuleIcon,
      label: 'Critérios atendidos',
      value:
        verdict.criteriaTotal > 0
          ? `${verdict.criteriaPassed}/${verdict.criteriaTotal}`
          : '—',
      hint: verdict.criteriaTotal > 0 ? 'critérios' : 'nenhum',
      statusText:
        verdict.criteriaFailed > 0
          ? `${verdict.criteriaFailed} reprovado${verdict.criteriaFailed === 1 ? '' : 's'}`
          : verdict.criteriaWarning > 0
            ? 'com avisos'
            : undefined,
      tone:
        verdict.criteriaTotal === 0
          ? 'neutral'
          : verdict.criteriaFailed > 0
            ? 'critical'
            : verdict.criteriaWarning > 0
              ? 'warning'
              : 'ok',
    },
    {
      key: 'environment',
      icon: EnvironmentalConditionsIcon,
      label: 'Ambiente',
      value:
        verdict.environment === 'within'
          ? 'Dentro'
          : verdict.environment === 'out'
            ? 'Fora'
            : '—',
      hint: 'condições',
      statusText:
        verdict.environment === 'out' ? 'fora dos limites' : undefined,
      tone:
        verdict.environment === 'within'
          ? 'ok'
          : verdict.environment === 'out'
            ? 'warning'
            : 'neutral',
    },
    {
      key: 'traceability',
      icon: TraceabilityChainIcon,
      label: 'Rastreabilidade',
      value: String(verdict.standardsCount),
      hint: 'padrões',
      statusText:
        verdict.standardsCount === 0 ? 'nenhum padrão rastreável' : undefined,
      tone: verdict.standardsCount > 0 ? 'info' : 'critical',
    },
  ]

  if (verdict.expandedUncertainty) {
    tiles.push({
      key: 'uncertainty',
      icon: ExpandedUncertaintyIcon,
      label: 'Incerteza U (máx.)',
      value: verdict.expandedUncertainty,
      hint: verdict.coverageFactor
        ? `expandida · ${verdict.coverageFactor}`
        : 'expandida',
      tone: 'neutral',
    })
  }

  return tiles.map((tile) => ({
    ...tile,
    statusText: tile.statusText ?? TONE_STATUS_TEXT[tile.tone],
  }))
}
