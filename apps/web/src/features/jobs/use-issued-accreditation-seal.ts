import {
  accreditationUsesSeal,
  normalizeAccreditationNumber,
  resolveIssuedAccreditationSeal,
} from '@calibra-facil/shared'
import { useActiveOrganization } from '@calibra-facil/auth/client'

import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'

/**
 * Whether the issued certificate carries the accreditation seal: the decision
 * frozen at approval (the server reads it from the certificate input); only a
 * record approved before it was frozen falls back to the rule it was issued
 * under, from the laboratory's current fields at the approval date.
 */
export function useIssuedAccreditationSeal(job: ApprovedJobRecordData) {
  const { data: activeOrg } = useActiveOrganization()
  // Accreditation additional fields are not part of the inferred client type.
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
  const { accredited, withheldReason } = resolveIssuedAccreditationSeal({
    frozenSeal: job.accreditationSeal,
    legacy: {
      lab: {
        accreditationActive: orgAccreditation.accreditationActive,
        accreditationNumber,
        accreditationValidFrom: orgAccreditation.accreditationValidFrom,
        accreditationValidUntil: orgAccreditation.accreditationValidUntil,
      },
      methodAccreditedScope: job.methodSnapshot.accreditedScope ?? false,
      // An approval overridden past the CMC guard was downgraded to
      // non-accredited issuance.
      scopeOverrideJustification: job.scopeOverrideJustification,
      ...(approvedAtDate ? { atDate: approvedAtDate } : {}),
    },
  })
  // The body the certificate was frozen with: "cgcre" (or none, a record
  // frozen before the body existed) prints the seal; any other prints text.
  const usesSeal = accreditationUsesSeal(job.accreditationSeal?.bodyCode)
  return { accredited, withheldReason, accreditationNumber, usesSeal }
}
