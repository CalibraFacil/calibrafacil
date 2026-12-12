import {
  BadgeCheckIcon,
  ClockIcon,
  InfoIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { type JobVerdictLevel } from '@/features/jobs/detail-model'
import { type SignalTone } from '@calibra-facil/ui/instrument-panel'

export const VERDICT_PRESENTATION: Record<
  JobVerdictLevel,
  {
    label: string
    description: string
    tone: SignalTone
    icon: LucideIcon
  }
> = {
  conforme: {
    label: 'Conforme',
    description: 'Todos os critérios e pontos dentro da tolerância.',
    tone: 'ok',
    icon: BadgeCheckIcon,
  },
  nao_conforme: {
    label: 'Não conforme',
    description: 'Há critérios reprovados ou pontos fora da tolerância.',
    tone: 'critical',
    icon: TriangleAlertIcon,
  },
  atencao: {
    label: 'Conforme com ressalvas',
    description:
      'Pontos com veredito condicional, avisos ou condições ambientais exigem atenção.',
    tone: 'warning',
    icon: TriangleAlertIcon,
  },
  nao_avaliado: {
    label: 'Conformidade não avaliada',
    description:
      'Nenhum ponto com tolerância e nenhum critério de aceitação foram avaliados. Confira as leituras antes de aprovar.',
    // The normal state of a method without a tolerance (simple acceptance),
    // not a warning: neutral, so the stage tabs and the rail stay the signals.
    tone: 'neutral',
    icon: InfoIcon,
  },
  incompleto: {
    label: 'Evidência incompleta',
    description: 'Faltam leituras ou resultados calculados.',
    tone: 'neutral',
    icon: ClockIcon,
  },
}
