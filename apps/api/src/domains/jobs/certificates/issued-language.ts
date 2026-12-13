import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { certificateInput } from "@calibra-facil/db/schema";
import {
  certificateLanguageOrDefault,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import { and, eq } from "drizzle-orm";

export async function loadIssuedCertificateLanguage(
  executor: Pick<OrgExecutor, "select">,
  job: { id: number; organizationId: string },
): Promise<CertificateLanguage> {
  const [row] = await executor
    .select({ language: certificateInput.language })
    .from(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, job.id),
        eq(certificateInput.organizationId, job.organizationId),
      ),
    )
    .limit(1);
  return certificateLanguageOrDefault(row?.language);
}
