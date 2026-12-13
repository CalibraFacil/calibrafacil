import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import {
  BadgeCheckIcon,
  ClockIcon,
  InfoIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { type JobVerdictLevel } from '@/features/jobs/detail-model'
import { type SignalTone } from '@calibra-facil/ui/instrument-panel'

type VerdictPresentation = {
  label: string
  description: string
  tone: SignalTone
  icon: LucideIcon
}

/** A presentation whose texts are read in the active language each time. */
function presentation(
  label: MessageDescriptor,
  description: MessageDescriptor,
  tone: SignalTone,
  icon: LucideIcon,
): VerdictPresentation {
  return {
    get label() {
      return i18n._(label)
    },
    get description() {
      return i18n._(description)
    },
    tone,
    icon,
  }
}

export const VERDICT_PRESENTATION: Record<
  JobVerdictLevel,
  VerdictPresentation
> = {
  conforme: presentation(
    msg`Conforme`,
    msg`Todos os critérios e pontos dentro da tolerância.`,
    'ok',
    BadgeCheckIcon,
  ),
  nao_conforme: presentation(
    msg`Não conforme`,
    msg`Há critérios reprovados ou pontos fora da tolerância.`,
    'critical',
    TriangleAlertIcon,
  ),
  atencao: presentation(
    msg`Conforme com ressalvas`,
    msg`Pontos com veredito condicional, avisos ou condições ambientais exigem atenção.`,
    'warning',
    TriangleAlertIcon,
  ),
  // The normal state of a method without a tolerance (simple acceptance),
  // not a warning: neutral, so the stage tabs and the rail stay the signals.
  nao_avaliado: presentation(
    msg`Conformidade não avaliada`,
    msg`Nenhum ponto com tolerância e nenhum critério de aceitação foram avaliados. Confira as leituras antes de aprovar.`,
    'neutral',
    InfoIcon,
  ),
  incompleto: presentation(
    msg`Evidência incompleta`,
    msg`Faltam leituras ou resultados calculados.`,
    'neutral',
    ClockIcon,
  ),
}
