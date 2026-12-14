import {
  certificateInputSha256,
  CERTIFICATE_INPUT_SCHEMA_VERSION,
  isCertificateInput,
  type CertificateInput,
  type CertificateJobData,
} from "@calibra-facil/certificate-data";

export type RowQuery = {
  query(
    text: string,
    values: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
};

type FrozenCertificateInput =
  | { status: "none" }
  | { status: "ok"; input: CertificateInput; sha256: string }
  | { status: "corrupt"; reason: string };

async function fetchFrozenCertificateInput(
  client: RowQuery,
  params: { jobId: number; organizationId: string },
): Promise<FrozenCertificateInput> {
  const approval = await client.query(
    `SELECT changes ->> 'certificateInputSha256' AS sha256
       FROM job_audit_log
      WHERE job_id = $1 AND organization_id = $2 AND action = 'approve'
      ORDER BY id DESC
      LIMIT 1`,
    [params.jobId, params.organizationId],
  );
  const recorded = approval.rows[0]?.sha256;
  const recordedSha256 = typeof recorded === "string" ? recorded : null;

  const result = await client.query(
    `SELECT schema_version, input, sha256
       FROM certificate_input
      WHERE job_id = $1 AND organization_id = $2`,
    [params.jobId, params.organizationId],
  );
  const row = result.rows[0];
  if (!row) {
    if (recordedSha256) {
      return {
        status: "corrupt",
        reason: `certificate_input missing for a post-0120 approval (it recorded sha256 ${recordedSha256})`,
      };
    }
    return { status: "none" };
  }

  if (row.schema_version !== CERTIFICATE_INPUT_SCHEMA_VERSION) {
    return {
      status: "corrupt",
      reason: `unsupported schema version ${String(row.schema_version)}`,
    };
  }
  const document: unknown = row.input;
  if (!isCertificateInput(document)) {
    return {
      status: "corrupt",
      reason: "the document has an unexpected shape",
    };
  }
  const sha256 = certificateInputSha256(document);
  if (sha256 !== row.sha256) {
    return {
      status: "corrupt",
      reason: `sha256 mismatch (stored ${String(row.sha256)}, computed ${sha256})`,
    };
  }
  if (recordedSha256 && recordedSha256 !== sha256) {
    return {
      status: "corrupt",
      reason: `sha256 differs from the one the approval recorded (recorded ${recordedSha256}, found ${sha256})`,
    };
  }
  return { status: "ok", input: document, sha256 };
}

export type CertificateRenderSource<L = CertificateJobData | null> =
  | { status: "ok"; input: CertificateInput; sha256: string }
  | { status: "corrupt"; reason: string }
  | { status: "legacy"; job: L };

export async function loadCertificateRenderSource<
  L = CertificateJobData | null,
>(
  client: RowQuery,
  params: { jobId: number; organizationId: string | null },
  loadLegacy: () => Promise<L>,
): Promise<CertificateRenderSource<L>> {
  if (params.organizationId) {
    const frozen = await fetchFrozenCertificateInput(client, {
      jobId: params.jobId,
      organizationId: params.organizationId,
    });
    if (frozen.status !== "none") return frozen;
  }
  return { status: "legacy", job: await loadLegacy() };
}
