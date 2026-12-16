import {
  accreditationUsesSeal,
  normalizeAccreditationNumber,
  resolveIssuedAccreditationSeal,
} from '@calibra-facil/shared'

import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'
import { useLabPrimaryAccreditation } from '@/features/settings/lab-accreditation'

export function useIssuedAccreditationSeal(job: ApprovedJobRecordData) {
  const labAccreditation = useLabPrimaryAccreditation()
  const accreditationNumber = normalizeAccreditationNumber(
    labAccreditation?.number ?? '',
  )
  const approvedAtDate = job.approvedAt ? new Date(job.approvedAt) : undefined
  const { accredited, withheldReason, verdict } =
    resolveIssuedAccreditationSeal({
      frozenSeal: job.accreditationSeal,
      legacy: {
        lab: {
          accreditationActive: labAccreditation?.active,
          accreditationNumber,
          accreditationValidFrom: labAccreditation?.validFrom,
          accreditationValidUntil: labAccreditation?.validUntil,
        },
        methodAccreditedScope: job.methodSnapshot.accreditedScope ?? false,
        scopeOverrideJustification: job.scopeOverrideJustification,
        ...(approvedAtDate ? { atDate: approvedAtDate } : {}),
      },
    })
  const usesSeal = accreditationUsesSeal(job.accreditationSeal?.bodyCode)
  return { accredited, withheldReason, verdict, accreditationNumber, usesSeal }
}
