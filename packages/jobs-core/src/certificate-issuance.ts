import { Client } from "pg";
import {
  calendarDateKey,
  resolveLabTimeZone,
} from "@calibra-facil/shared/calendar-date";
import { appendCertificateStatusEvent } from "@calibra-facil/db/certificate-status-events";
import {
  appendJobEvent,
  type SignatureAudit,
} from "@calibra-facil/db/job-events";
import { deriveCertificateLifecycle } from "@calibra-facil/schemas/certificate-lifecycle";
import {
  requireTargetOf,
  targetOf,
} from "@calibra-facil/schemas/job-transitions";
import {
  signAndTimestampPdf,
  signPades,
  verifyPdf,
  openSigningCredential,
  signingKeyringFromEnv,
  trustAnchorsFor,
  trustListAnchorsFor,
  createHttpTimestampTransport,
  createLiveRevocationSource,
  checkTimestampAuthorityUrl,
  type StoredSigningCredential,
  type SignatureMetadata,
  type VerifyPdfResult,
  createCrlFetcher,
} from "@calibra-facil/signing";
import type { FrozenSigning } from "@calibra-facil/certificate-data";
import {
  resolveSigningProfile,
  SIGNING_PROFILE_TRAITS,
  type SigningProfile,
} from "@calibra-facil/shared/signing-profile";
import { resolveTsaConfig } from "./tsa-config.js";
import {
  resolveSigningPolicy,
  SigningPolicyError,
  type CertificateLapse,
} from "./signing-policy.js";
import { signingFailureCause } from "./certificate/render-failure.js";
import { notify } from "@calibra-facil/notifications";
import {
  jobEventTransaction,
  jobOrganizationOf,
  workerJobActor,
} from "./job-events.js";
import { type Env } from "./runtime-types.js";
import { withOrgDbClient } from "./pdf-render.js";
import { toRecord } from "@calibra-facil/shared/record";
import { isSubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

type StoredSignatureVerdict = VerifyPdfResult & { computedAt: string };

export function parseSignatureMetadata(
  value: unknown,
): SignatureMetadata | undefined {
  if (value == null) return undefined;

  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parseSignatureMetadata(parsed);
    } catch {
      return undefined;
    }
  }

  const metadata = toRecord(value);
  const signedAt = metadata.signedAt;
  const signerCertificateSerial = metadata.signerCertificateSerial;
  const signerName = metadata.signerName;
  const recordedIdentifier = metadata.subjectIdentifier;
  const subjectIdentifier = isSubjectIdentifier(recordedIdentifier)
    ? recordedIdentifier
    : null;
  const pdfHash = metadata.pdfHash;
  const ltvEnabled = metadata.ltvEnabled;
  if (
    typeof signedAt !== "string" ||
    typeof signerCertificateSerial !== "string" ||
    typeof signerName !== "string" ||
    (recordedIdentifier !== null && subjectIdentifier === null) ||
    typeof pdfHash !== "string" ||
    typeof ltvEnabled !== "boolean"
  ) {
    return undefined;
  }

  return {
    signedAt,
    signerCertificateSerial,
    signerName,
    subjectIdentifier,
    pdfHash,
    ltvEnabled,
  };
}

interface SigningCertificateData extends StoredSigningCredential {
  organizationId: string;
  unitId: number;
  serialNumber: string;
  subjectCn: string;
}

async function fetchUnitSigningPolicy(
  client: Client,
  organizationId: string,
  unitId: number,
): Promise<{
  requireSignature: boolean;
  unsignedIssuanceReason: string | null;
}> {
  const result = await client.query(
    `
        SELECT require_signature, unsigned_issuance_reason
        FROM organization_unit
        WHERE id = $1 AND organization_id = $2
        LIMIT 1
        `,
    [unitId, organizationId],
  );
  const reason: unknown = result.rows[0]?.unsigned_issuance_reason;
  return {
    requireSignature: result.rows[0]?.require_signature === true,
    unsignedIssuanceReason:
      typeof reason === "string" && reason.trim() ? reason : null,
  };
}

async function fetchSigningCertificateHistory(
  client: Client,
  organizationId: string,
  unitId: number,
): Promise<{ hadCertificate: boolean; lapse: CertificateLapse | undefined }> {
  const result = await client.query<{
    valid_until: Date;
    is_active: boolean;
    is_default: boolean;
    revoked_at: Date | null;
    expired: boolean;
    lab_time_zone: string | null;
  }>(
    `
        SELECT valid_until, is_active, is_default, revoked_at,
               valid_until <= NOW() AS expired,
               (SELECT o.time_zone FROM organization o WHERE o.id = organization_id) AS lab_time_zone
        FROM organization_signing_certificate
        WHERE organization_id = $1
          AND unit_id = $2
        ORDER BY valid_until DESC, id DESC
        LIMIT 1
        `,
    [organizationId, unitId],
  );
  const latest = result.rows[0];
  if (!latest) return { hadCertificate: false, lapse: undefined };
  if (latest.revoked_at || !latest.is_active) {
    return {
      hadCertificate: true,
      lapse: { kind: "certificate_revoked", expiredOn: null },
    };
  }
  if (latest.expired) {
    return {
      hadCertificate: true,
      lapse: {
        kind: "certificate_expired",
        expiredOn: calendarDateKey(
          latest.valid_until,
          resolveLabTimeZone(latest.lab_time_zone),
        ),
      },
    };
  }
  return {
    hadCertificate: true,
    lapse: { kind: "no_default_certificate", expiredOn: null },
  };
}

async function fetchLabSigning(
  client: Client,
  organizationId: string,
): Promise<{
  profile: SigningProfile;
  tsaUrl: string | null;
  country: string | null;
}> {
  const result = await client.query<{
    country: string | null;
    signing_profile: string | null;
    signing_tsa_url: string | null;
  }>(
    `SELECT country, signing_profile, signing_tsa_url FROM organization WHERE id = $1 LIMIT 1`,
    [organizationId],
  );
  const row = result.rows[0];
  return {
    profile: resolveSigningProfile({
      country: row?.country ?? null,
      signingProfile: row?.signing_profile ?? null,
    }),
    tsaUrl: row?.signing_tsa_url?.trim() || null,
    country: row?.country ?? null,
  };
}

async function fetchSigningCertificate(
  client: Client,
  organizationId: string,
  unitId: number,
  profile: SigningProfile,
): Promise<SigningCertificateData | null> {
  const result = await client.query(
    `
        SELECT organization_id, unit_id, serial_number, kek_id,
               custody_format_version,
               encrypted_p12, encrypted_password, password_iv, subject_cn
        FROM organization_signing_certificate
        WHERE organization_id = $1
          AND unit_id = $2
          AND is_active = true
          AND is_default = true
          AND valid_until > NOW()
          AND (signing_profile = $3 OR (signing_profile IS NULL AND $3 = 'icp_brasil'))
        LIMIT 1
        `,
    [organizationId, unitId, profile],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    organizationId: row.organization_id,
    unitId: row.unit_id,
    serialNumber: row.serial_number,
    kekId: row.kek_id ?? null,
    formatVersion: row.custody_format_version,
    encryptedP12: row.encrypted_p12,
    encryptedPassword: row.encrypted_password,
    passwordIv: row.password_iv,
    subjectCn: row.subject_cn,
  };
}

export type CertificateTransitionResult =
  | {
      outcome: "issued";
      supersession?: { originalJobId: number; reason: string | null };
    }
  | { outcome: "watermarked" }
  | { outcome: "skipped"; currentStatus: string | null };

export class CertificateIssuanceSkipped extends Error {
  constructor(readonly currentStatus: string | null) {
    super(`Certificate issuance skipped: job status is ${currentStatus}`);
    this.name = "CertificateIssuanceSkipped";
  }
}

export async function lockJobStatus(
  client: Client,
  jobId: number,
): Promise<string | null> {
  const result = await client.query<{ status: string }>(
    `SELECT status FROM calibration_job WHERE id = $1 FOR UPDATE`,
    [jobId],
  );
  return result.rows[0]?.status ?? null;
}

export async function updateJobWithCertificate(
  client: Client,
  jobId: number,
  certificateUrl: string,
  userId: string,
  signatureMetadata?: SignatureMetadata,
  signatureVerdict?: StoredSignatureVerdict,
  options: {
    preserveSignatureMetadata?: boolean;
    unsignedByPolicy?: string;
  } = {},
): Promise<CertificateTransitionResult> {
  const now = new Date();

  const statusResult = await client.query<{
    status: string;
    signature_metadata: unknown;
  }>(
    `SELECT status, signature_metadata FROM calibration_job WHERE id = $1 FOR UPDATE`,
    [jobId],
  );
  const currentStatus = statusResult.rows[0]?.status ?? null;
  const renderedStatus = targetOf(currentStatus, "complete_render");
  if (renderedStatus === null) {
    return { outcome: "skipped", currentStatus };
  }
  const isSuperseded = currentStatus === "SUPERSEDED";
  const shouldPreserveSignatureMetadata =
    options.preserveSignatureMetadata === true &&
    signatureMetadata === undefined;
  const auditSignatureMetadata =
    signatureMetadata ??
    (shouldPreserveSignatureMetadata
      ? parseSignatureMetadata(statusResult.rows[0]?.signature_metadata)
      : undefined);

  const writeSignatureVerdict = signatureVerdict !== undefined;

  const updated = await client.query<{
    id: number;
    organization_id: string;
    job_id: string;
    supersedes_id: number | null;
    amendment_reason: string | null;
  }>(
    `
    UPDATE calibration_job
    SET
      status = $8,
      certificate_url = $2,
      signature_metadata = CASE WHEN $5 THEN signature_metadata ELSE $3::jsonb END,
      signature_verdict = CASE WHEN $6 THEN $7::jsonb ELSE signature_verdict END,
      updated_at = $4
    WHERE id = $1 AND status = $9
    RETURNING id, organization_id, job_id, supersedes_id, amendment_reason
    `,
    [
      jobId,
      certificateUrl,
      signatureMetadata ? JSON.stringify(signatureMetadata) : null,
      now,
      shouldPreserveSignatureMetadata,
      writeSignatureVerdict,
      signatureVerdict ? JSON.stringify(signatureVerdict) : null,
      renderedStatus,
      currentStatus,
    ],
  );
  if (updated.rows.length === 0) {
    return { outcome: "skipped", currentStatus };
  }

  const signatureAudit: SignatureAudit = auditSignatureMetadata
    ? { signed: true, signerName: auditSignatureMetadata.signerName }
    : options.unsignedByPolicy
      ? { signed: false, unsignedByPolicy: options.unsignedByPolicy }
      : { signed: false };
  const organizationId = jobOrganizationOf(updated.rows, jobId);
  const actor = workerJobActor(userId);

  const replaced = updated.rows[0];
  let supersession: { originalJobId: number; reason: string | null } | null =
    null;
  if (!isSuperseded && replaced?.supersedes_id) {
    await supersedeOriginalOnIssuance(client, {
      organizationId,
      originalJobId: replaced.supersedes_id,
      replacementJobId: jobId,
      replacementNumber: replaced.job_id,
      reason: replaced.amendment_reason,
      userId,
      now,
    });
    supersession = {
      originalJobId: replaced.supersedes_id,
      reason: replaced.amendment_reason,
    };
  }

  await appendJobEvent(
    jobEventTransaction(client),
    isSuperseded
      ? {
          action: "certificate_watermarked",
          organizationId,
          jobId,
          actor,
          performedAt: now,
          changes: {
            status: "SUPERSEDED (watermark added)",
            certificateUrl: { old: null, new: certificateUrl },
            signatureMetadata: signatureAudit,
          },
        }
      : {
          action: "certificate_generated",
          organizationId,
          jobId,
          actor,
          performedAt: now,
          changes: {
            status: { old: currentStatus, new: renderedStatus },
            certificateUrl: { old: null, new: certificateUrl },
            signatureMetadata: signatureAudit,
          },
        },
  );

  if (isSuperseded) return { outcome: "watermarked" };
  return supersession
    ? { outcome: "issued", supersession }
    : { outcome: "issued" };
}

export async function recordCertificateIssued(
  client: Client,
  params: { organizationId: string; jobId: number; userId: string; at: Date },
): Promise<void> {
  const snapshot = await client.query<{ id: number }>(
    `SELECT id FROM issued_certificate_snapshot WHERE job_id = $1 LIMIT 1`,
    [params.jobId],
  );
  const certificateId = snapshot.rows[0]?.id;
  if (certificateId === undefined) return;
  const existing = await client.query(
    `SELECT 1 FROM issued_certificate_status_event
      WHERE certificate_id = $1 AND event = 'ISSUED' LIMIT 1`,
    [certificateId],
  );
  if (existing.rows.length > 0) return;
  await appendCertificateStatusEvent(jobEventTransaction(client), {
    organizationId: params.organizationId,
    certificateId,
    jobId: params.jobId,
    event: "ISSUED",
    source: "worker",
    actorUserId: params.userId,
    occurredAt: params.at,
  });
}

async function supersedeOriginalOnIssuance(
  client: Client,
  params: {
    organizationId: string;
    originalJobId: number;
    replacementJobId: number;
    replacementNumber: string;
    reason: string | null;
    userId: string;
    now: Date;
  },
): Promise<void> {
  const original = await client.query<{
    status: string;
    superseded_by_id: number | null;
  }>(
    `SELECT status, superseded_by_id FROM calibration_job
      WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
    [params.originalJobId, params.organizationId],
  );
  const row = original.rows[0];
  if (!row) {
    throw new Error(
      `Amendment ${params.replacementJobId}: the original job ${params.originalJobId} was not found`,
    );
  }
  const supersededStatus = requireTargetOf("APPROVED", "amend");

  if (row.status === "APPROVED" && row.superseded_by_id === null) {
    const updated = await client.query(
      `UPDATE calibration_job
          SET status = $3,
              superseded_by_id = $4,
              superseded_at = $5,
              amendment_reason = $6
        WHERE id = $1 AND organization_id = $2
          AND status = 'APPROVED' AND superseded_by_id IS NULL`,
      [
        params.originalJobId,
        params.organizationId,
        supersededStatus,
        params.replacementJobId,
        params.now,
        params.reason,
      ],
    );
    if (updated.rowCount !== 1) {
      throw new Error(
        `Amendment ${params.replacementJobId}: the original job ${params.originalJobId} changed under the issuance`,
      );
    }
    await appendJobEvent(jobEventTransaction(client), {
      action: "supersede",
      organizationId: params.organizationId,
      jobId: params.originalJobId,
      actor: workerJobActor(params.userId),
      performedAt: params.now,
      changes: {
        status: { old: row.status, new: supersededStatus },
        supersededById: params.replacementJobId,
        supersededByJobCode: params.replacementNumber,
      },
      reason: params.reason,
    });
  } else if (
    !(
      row.status === supersededStatus &&
      row.superseded_by_id === params.replacementJobId
    )
  ) {
    throw new Error(
      `Amendment ${params.replacementJobId}: the original job ${params.originalJobId} is ${row.status} (superseded by ${row.superseded_by_id ?? "nobody"}) and cannot be superseded by it`,
    );
  }

  const certificate = await client.query<{ id: number }>(
    `SELECT id FROM issued_certificate_snapshot
      WHERE job_id = $1 AND organization_id = $2 LIMIT 1`,
    [params.originalJobId, params.organizationId],
  );
  const certificateId = certificate.rows[0]?.id;
  if (certificateId === undefined) return;
  const events = await client.query<{
    id: number;
    event: "ISSUED" | "SUPERSEDED" | "WITHDRAWN" | "REINSTATED";
    reason: string | null;
    occurred_at: Date;
  }>(
    `SELECT id, event, reason, occurred_at FROM issued_certificate_status_event
      WHERE certificate_id = $1 ORDER BY id`,
    [certificateId],
  );
  const lifecycle = deriveCertificateLifecycle(
    events.rows.map((event) => ({
      id: event.id,
      event: event.event,
      reason: event.reason,
      occurredAt: event.occurred_at,
    })),
    null,
  );
  if (lifecycle.status === "WITHDRAWN" || lifecycle.status === "SUPERSEDED") {
    return;
  }
  await appendCertificateStatusEvent(jobEventTransaction(client), {
    organizationId: params.organizationId,
    certificateId,
    jobId: params.originalJobId,
    event: "SUPERSEDED",
    supersededByJobId: params.replacementJobId,
    reason: params.reason,
    source: "worker",
    actorUserId: params.userId,
    occurredAt: params.now,
  });
}

export async function notifyCertificateSuperseded(
  originalJobId: number,
  replacementJobId: number,
  reason: string | null,
): Promise<void> {
  try {
    await notify("CERTIFICATE_AMENDED", {
      originalJobId,
      amendedJobId: replacementJobId,
      reason,
    });
  } catch (error) {
    log.error(
      `[JOB ${replacementJobId}] Failed to send the amendment notification for ${originalJobId}:`,
      { error },
    );
  }
}

export async function notifyCertificateIssued(jobId: number): Promise<void> {
  try {
    await notify("CERTIFICATE_READY", { jobId });
    await notify("CERTIFICATE_ISSUED", { jobId });
  } catch (error) {
    log.error(`[JOB ${jobId}] Failed to send certificate ready notification:`, {
      error,
    });
  }
}

export const NAMED_RELEASE_UNSIGNED_REASON =
  "Liberação nominal sem assinatura digital: o certificado nomeia a pessoa que o liberou e a sua função (perfil de assinatura do laboratório)";

export function electronicSignatureUnsignedReason(
  signing: FrozenSigning | null | undefined,
): string {
  const record = signing?.electronicSignature;
  return record
    ? `Assinatura eletrônica (ESIGN) registrada na aprovação por ${record.signerName} em ${record.signedAt}`
    : "Assinatura eletrônica (ESIGN) registrada na aprovação";
}

function timestampAuthorityFor(
  env: Env,
  labTsaUrl: string | null,
): { url: string; headers?: Record<string, string> } | null {
  if (labTsaUrl) {
    const check = checkTimestampAuthorityUrl(labTsaUrl);
    if (!check.ok) {
      throw new SigningPolicyError(
        { code: "timestamp_authority_refused" },
        `The laboratory's timestamp authority URL is refused: ${check.reason}`,
      );
    }
    return { url: labTsaUrl };
  }
  const server = resolveTsaConfig(env);
  if (!server) return null;
  return {
    url: server.tsaUrl,
    ...(server.headers ? { headers: server.headers } : {}),
  };
}

export async function signPdfWithUnitCertificate(
  env: Env,
  jobId: number,
  organizationId: string | null | undefined,
  unitId: number | null | undefined,
  pdfBuffer: Buffer,
  options: { signing?: FrozenSigning | null } = {},
): Promise<{
  pdfBuffer: Buffer;
  signatureMetadata?: SignatureMetadata;
  signatureVerdict?: StoredSignatureVerdict;
  unsignedByPolicy?: string;
}> {
  const signStart = performance.now();
  if (!organizationId) {
    log.warn(`[JOB ${jobId}] Missing organization_id for signing`);
  }
  if (!unitId) {
    log.warn(`[JOB ${jobId}] Missing unit_id for signing`);
  }

  const labSigning = organizationId
    ? await withOrgDbClient(env, organizationId, (client) =>
        fetchLabSigning(client, organizationId),
      )
    : null;
  const profile: SigningProfile =
    options.signing?.profile ?? labSigning?.profile ?? "icp_brasil";
  if (profile === "named_release") {
    log.warn(
      `[JOB ${jobId}] Named release: emitting without a digital signature`,
    );
    return { pdfBuffer, unsignedByPolicy: NAMED_RELEASE_UNSIGNED_REASON };
  }
  if (profile === "esign_simple") {
    log.warn(`[JOB ${jobId}] ESIGN record: emitting without a PAdES signature`);
    return {
      pdfBuffer,
      unsignedByPolicy: electronicSignatureUnsignedReason(options.signing),
    };
  }

  const { requireSignature, unsignedIssuanceReason } =
    organizationId && unitId
      ? await withOrgDbClient(env, organizationId, (client) =>
          fetchUnitSigningPolicy(client, organizationId, unitId),
        )
      : { requireSignature: false, unsignedIssuanceReason: null };

  const signingCert =
    env.SIGNING_MASTER_KEY && organizationId && unitId
      ? await withOrgDbClient(env, organizationId, (client) =>
          fetchSigningCertificate(client, organizationId, unitId, profile),
        )
      : null;

  const history =
    signingCert === null && organizationId && unitId
      ? await withOrgDbClient(env, organizationId, (client) =>
          fetchSigningCertificateHistory(client, organizationId, unitId),
        )
      : { hadCertificate: false, lapse: undefined };

  const policy = resolveSigningPolicy({
    hasMasterKey: Boolean(env.SIGNING_MASTER_KEY),
    hasCertificate: signingCert !== null,
    hadCertificate: history.hadCertificate,
    ...(history.lapse ? { lapse: history.lapse } : {}),
    unsignedIssuanceReason,
    requireSignature,
    profile,
  });
  if (policy.action === "FAIL") {
    const detail = `Signing policy refused the issuance: ${JSON.stringify(policy.failure)}`;
    if (policy.code === "SIGNING_CERTIFICATE_LAPSED") {
      log.error(`[JOB ${jobId}] ${detail}`);
      try {
        await notify("SIGNING_CERTIFICATE_LAPSED", {
          jobId,
          lapse: policy.lapse,
        });
      } catch (notifyError) {
        log.error(
          `[JOB ${jobId}] Failed to notify the lab about the lapsed signing certificate:`,
          { error: notifyError },
        );
      }
    }
    throw new SigningPolicyError(policy.failure, detail);
  }
  if (policy.action === "EMIT_UNSIGNED" || !signingCert) {
    log.warn(
      `[JOB ${jobId}] ${policy.action === "EMIT_UNSIGNED" ? policy.warning : "No signing certificate available"}`,
    );
    return {
      pdfBuffer,
      ...(policy.action === "EMIT_UNSIGNED" && policy.unsignedByPolicy
        ? { unsignedByPolicy: policy.unsignedByPolicy }
        : {}),
    };
  }

  try {
    const keyring = signingKeyringFromEnv(env);
    if (!keyring) {
      throw new SigningPolicyError(
        { code: "signing_custody_key_missing" },
        "Signing custody keyring is not configured on the server",
        { permanent: false },
      );
    }
    const { p12: p12Buffer, password } = openSigningCredential(
      signingCert,
      {
        organizationId: signingCert.organizationId,
        unitId: signingCert.unitId,
        serialNumber: signingCert.serialNumber,
      },
      keyring,
    );
    const traits = SIGNING_PROFILE_TRAITS[profile];
    const trustScope = { country: labSigning?.country ?? null };
    let result: { signedPdf: Uint8Array; metadata: SignatureMetadata };
    if (profile === "icp_brasil") {
      result = await signAndTimestampPdf(pdfBuffer, {
        p12Buffer,
        password,
        reason: "Certificado de Calibração - CalibraFacil",
        location: "Brasil",
        enableLtv: false,
        timestamp: resolveTsaConfig(env),
      });
    } else {
      const authority = timestampAuthorityFor(env, labSigning?.tsaUrl ?? null);
      if (!authority) {
        throw new SigningPolicyError(
          { code: "timestamp_authority_missing" },
          "The laboratory's signing profile needs a timestamp authority and none is configured",
        );
      }
      result = await signPades(pdfBuffer, {
        p12Buffer,
        password,
        profile,
        level: traits.level === "B-LT" ? "B-LT" : "B-T",
        timestamp: authority,
        timestampTransport: createHttpTimestampTransport(),
        ...(traits.level === "B-LT"
          ? {
              revocation: createLiveRevocationSource(),
              knownIssuers: trustAnchorsFor("eu_trusted_list", env, trustScope),
            }
          : {}),
        reason: "Calibration certificate",
      });
    }

    console.log(
      `[JOB ${jobId}] signPdf: ${Math.round(performance.now() - signStart)}ms (signed by ${signingCert.subjectCn})`,
    );

    let signatureVerdict: StoredSignatureVerdict | undefined;
    try {
      const verdict = await verifyPdf(result.signedPdf, {
        expectedSha256: result.metadata.pdfHash,
        trustAnchors: trustAnchorsFor(
          traits.trustFramework ?? "icp_brasil",
          env,
          trustScope,
        ),
        trustListAnchors: trustListAnchorsFor(
          traits.trustFramework ?? "icp_brasil",
          trustScope,
        ),
        fetchCrl: createCrlFetcher(),
        checkDate: new Date(result.metadata.signedAt),
      });
      signatureVerdict = { ...verdict, computedAt: result.metadata.signedAt };
      console.log(`[JOB ${jobId}] verifyPdf: overall=${verdict.overall}`);
    } catch (verifyError) {
      log.error(`[JOB ${jobId}] verifyPdf failed:`, { error: verifyError });
    }

    return {
      pdfBuffer: Buffer.from(result.signedPdf),
      signatureMetadata: result.metadata,
      signatureVerdict,
    };
  } catch (signError) {
    log.error(`[JOB ${jobId}] PDF signing failed:`, { error: signError });
    if (signError instanceof SigningPolicyError) {
      throw signError;
    }
    throw new SigningPolicyError(
      { code: "signing_failed", cause: signingFailureCause(signError) },
      `PDF signing failed: ${errorMessage(signError)}`,
      { permanent: false, cause: signError },
    );
  }
}
