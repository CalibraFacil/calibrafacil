import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'
import type { ReferenceStandard } from '@/features/standards/components/columns'
import { describeStandardValidity } from '@/features/standards/validity'

/**
 * The next command of a standard (spec §4): an out-of-tolerance one asks for
 * its impact and recall review (`standard.update`), a certificate inside the
 * renewal window for its renewal (`standard.renew`). Both run on the
 * standard's page; a role without the permission reads why instead.
 */
export function standardNextStep(
  standard: Pick<ReferenceStandard, 'status' | 'daysUntilExpiry' | 'isExpired'>,
  can: PeekCan,
): PeekStepModel | undefined {
  if (standard.status === 'OUT_OF_TOLERANCE') {
    return gatePeekStep(
      {
        sentence:
          'Próximo: avaliar o impacto nos certificados emitidos com este padrão.',
        actionLabel: 'Avaliar impacto e recall',
      },
      can({ standard: ['update'] }),
      'Seu papel não permite avaliar o impacto de um padrão.',
    )
  }
  const validity = describeStandardValidity(
    standard.daysUntilExpiry,
    standard.isExpired,
  )
  if (standard.status === 'ACTIVE' && validity.needsAttention) {
    return gatePeekStep(
      {
        sentence: `Certificado ${validity.label.toLowerCase()}: renove-o para seguir usando o padrão.`,
        actionLabel: 'Renovar certificado',
      },
      can({ standard: ['renew'] }),
      'Seu papel não permite renovar padrões.',
    )
  }
  return undefined
}
