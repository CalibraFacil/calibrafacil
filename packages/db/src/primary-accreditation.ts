import { asc, desc, eq } from "drizzle-orm";
import type { OrgExecutor } from "./for-org";
import { laboratoryAccreditation } from "./schema";

export type LabAccreditationProfile = {
  accreditationNumber: string | null;
  accreditationBodyCode: string | null;
  accreditationBody: string | null;
  accreditationActive: boolean;
  accreditationValidFrom: Date | null;
  accreditationValidUntil: Date | null;
};

export const NO_LAB_ACCREDITATION: LabAccreditationProfile = {
  accreditationNumber: null,
  accreditationBodyCode: null,
  accreditationBody: null,
  accreditationActive: false,
  accreditationValidFrom: null,
  accreditationValidUntil: null,
};

export async function readPrimaryAccreditation(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
): Promise<LabAccreditationProfile> {
  const [row] = await executor
    .select({
      accreditationNumber: laboratoryAccreditation.number,
      accreditationBodyCode: laboratoryAccreditation.bodyCode,
      accreditationBody: laboratoryAccreditation.bodyName,
      accreditationActive: laboratoryAccreditation.active,
      accreditationValidFrom: laboratoryAccreditation.validFrom,
      accreditationValidUntil: laboratoryAccreditation.validUntil,
    })
    .from(laboratoryAccreditation)
    .where(eq(laboratoryAccreditation.organizationId, organizationId))
    .orderBy(
      desc(laboratoryAccreditation.active),
      asc(laboratoryAccreditation.position),
      asc(laboratoryAccreditation.id),
    )
    .limit(1);
  if (!row) return NO_LAB_ACCREDITATION;
  return { ...row, accreditationNumber: row.accreditationNumber || null };
}
