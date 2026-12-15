import {
  isFrozenSigning,
  type FrozenSigning,
} from "@calibra-facil/certificate-data";
import type { IssuedSigningResponse } from "@calibra-facil/contracts/portal-client";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { certificateInput } from "@calibra-facil/db/schema";
import { isSigningProfile } from "@calibra-facil/shared/signing-profile";
import { isRecord } from "@calibra-facil/shared/record";
import { and, eq, sql } from "drizzle-orm";

export type IssuedSigningSource = {
  frozen: FrozenSigning | null;
  signatoryName: string | null;
  signatoryRole: string | null;
  approverName: string | null;
};

export async function loadIssuedSigning(
  executor: Pick<OrgExecutor, "select">,
  job: { id: number; organizationId: string },
): Promise<IssuedSigningSource> {
  const [row] = await executor
    .select({
      signing: sql<unknown>`${certificateInput.input} -> 'signing'`,
      signatoryName: sql<
        string | null
      >`${certificateInput.input} #>> '{job,signatory,name}'`,
      signatoryRole: sql<
        string | null
      >`${certificateInput.input} #>> '{job,signatory,title}'`,
      approverName: sql<
        string | null
      >`${certificateInput.input} #>> '{job,approverName}'`,
    })
    .from(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, job.id),
        eq(certificateInput.organizationId, job.organizationId),
      ),
    )
    .limit(1);
  const signing: unknown = row?.signing;
  return {
    frozen: isFrozenSigning(signing) ? signing : null,
    signatoryName: row?.signatoryName ?? null,
    signatoryRole: row?.signatoryRole ?? null,
    approverName: row?.approverName ?? null,
  };
}

function levelOf(metadata: unknown): IssuedSigningResponse["level"] {
  if (!isRecord(metadata)) return null;
  const level = metadata.level;
  return level === "B-B" || level === "B-T" || level === "B-LT" ? level : null;
}

export function publicSigningOf(
  source: IssuedSigningSource,
  signatureMetadata: unknown,
): IssuedSigningResponse {
  const metadataProfile = isRecord(signatureMetadata)
    ? signatureMetadata.profile
    : undefined;
  const profile =
    source.frozen?.profile ??
    (isSigningProfile(metadataProfile) ? metadataProfile : null) ??
    (isRecord(signatureMetadata) ? "icp_brasil" : null);

  const releasedName = source.signatoryName ?? source.approverName;
  const releasedBy =
    profile === "named_release" && releasedName
      ? { name: releasedName, role: source.signatoryRole }
      : null;

  const record = source.frozen?.electronicSignature;
  const electronicSignature =
    profile === "esign_simple" && record
      ? { signerName: record.signerName, signedAt: record.signedAt }
      : null;

  return {
    profile,
    level: levelOf(signatureMetadata),
    releasedBy,
    electronicSignature,
  };
}
