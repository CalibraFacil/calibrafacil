import {
  accreditationUsesSeal,
  normalizeAccreditationNumber,
  resolveIssuedAccreditationSeal,
} from '@calibra-facil/shared'
import { useActiveOrganization } from '@calibra-facil/auth/client'

import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'

export function useIssuedAccreditationSeal(job: ApprovedJobRecordData) {
  const { data: activeOrg } = useActiveOrganization()
  const orgAccreditation: {
    accreditationActive?: boolean | null
    accreditationNumber?: string | null
    accreditationValidFrom?: Date | string | null
    accreditationValidUntil?: Date | string | null
  } = activeOrg ?? {}
  const accreditationNumber = normalizeAccreditationNumber(
    orgAccreditation.accreditationNumber ?? '',
  )
  const approvedAtDate = job.approvedAt ? new Date(job.approvedAt) : undefined
  const { accredited, withheldReason, verdict } =
    resolveIssuedAccreditationSeal({
      frozenSeal: job.accreditationSeal,
      legacy: {
        lab: {
          accreditationActive: orgAccreditation.accreditationActive,
          accreditationNumber,
          accreditationValidFrom: orgAccreditation.accreditationValidFrom,
          accreditationValidUntil: orgAccreditation.accreditationValidUntil,
        },
        methodAccreditedScope: job.methodSnapshot.accreditedScope ?? false,
        scopeOverrideJustification: job.scopeOverrideJustification,
        ...(approvedAtDate ? { atDate: approvedAtDate } : {}),
      },
    })
  const usesSeal = accreditationUsesSeal(job.accreditationSeal?.bodyCode)
  return { accredited, withheldReason, verdict, accreditationNumber, usesSeal }
}
