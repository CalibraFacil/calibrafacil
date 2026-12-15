import { Client } from "pg";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { appendJobEvent } from "@calibra-facil/db/job-events";
import {
  renderLabelHtml,
  serviceOrderDocumentMessages,
  type LabelData,
} from "@calibra-facil/documents";
import { labelAccreditationMark } from "@calibra-facil/certificate-data";
import {
  certificateLanguageOrDefault,
  resolveCertificateLanguage,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import { documentLanguageOfCertificate } from "@calibra-facil/shared/document-language";
import QRCode from "qrcode";
import { getYear, jobLabelKey } from "@calibra-facil/shared/storage-keys";
import {
  certificateVerificationUrl,
  storedObjectUrl,
} from "@calibra-facil/shared/public-urls";
import {
  jobEventTransaction,
  jobOrganizationOf,
  workerJobActor,
} from "./job-events.js";
import { type Env } from "./runtime-types.js";
import {
  findJobOrganization,
  gotenbergHtmlToPdf,
  withDbClient,
  withOrgDbClient,
} from "./pdf-render.js";
import { bucketBinding, fetchOrgRefById } from "./storage-helpers.js";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { log } from "./log";

export function labelCertificateLanguage(row: {
  certificate_input_id?: unknown;
  frozen_language?: unknown;
  job_certificate_language?: unknown;
  customer_certificate_language?: unknown;
  lab_certificate_language?: unknown;
}): CertificateLanguage {
  if (
    row.certificate_input_id !== null &&
    row.certificate_input_id !== undefined
  ) {
    return certificateLanguageOrDefault(row.frozen_language);
  }
  return resolveCertificateLanguage({
    job: row.job_certificate_language,
    customer: row.customer_certificate_language,
    laboratory: row.lab_certificate_language,
  });
}

async function fetchLabelData(
  client: Client,
  jobId: number,
): Promise<{
  label: LabelData;
  certificateLanguage: CertificateLanguage;
  verificationToken: string;
  organizationId: string | null;
  approvedAt: Date | string | null;
} | null> {
  const result = await client.query(
    `
    SELECT
      cj.job_id,
      cj.performed_at,
      cj.approved_at,
      cj.organization_id,
      cj.verification_token,
      o.name as lab_name,
      a.tag as asset_tag,
      CASE
        WHEN ci.id IS NOT NULL THEN ci.input->'job'->'lab'->>'timeZone'
        ELSE o.time_zone
      END as lab_time_zone,
      ci.input as certificate_input,
      ci.id as certificate_input_id,
      ci.input->>'language' as frozen_language,
      cj.certificate_language as job_certificate_language,
      c.certificate_language as customer_certificate_language,
      o.certificate_language as lab_certificate_language
    FROM calibration_job cj
    LEFT JOIN organization o ON cj.organization_id = o.id
    LEFT JOIN customer c ON cj.customer_id = c.id
    LEFT JOIN asset a ON cj.asset_id = a.id
    LEFT JOIN certificate_input ci
      ON ci.job_id = cj.id AND ci.organization_id = cj.organization_id
    WHERE cj.id = $1
    `,
    [jobId],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  const certificateLanguage = labelCertificateLanguage(row);
  const fallback = serviceOrderDocumentMessages(
    documentLanguageOfCertificate(certificateLanguage),
  ).fallback;

  return {
    certificateLanguage,
    label: {
      jobId: row.job_id,
      labName: row.lab_name || fallback.laboratory,
      assetTag: row.asset_tag || "-",
      calibrationDate: row.performed_at,
      qrCodeDataUrl: "",
      timeZone: resolveLabTimeZone(row.lab_time_zone),
      accreditationMark: labelAccreditationMark(row.certificate_input),
    },
    verificationToken: row.verification_token,
    organizationId: row.organization_id,
    approvedAt: row.approved_at,
  };
}

async function updateJobWithLabel(
  client: Client,
  jobId: number,
  labelUrl: string,
  userId: string,
): Promise<void> {
  const now = new Date();

  const updated = await client.query<{ organization_id: string }>(
    `
    UPDATE calibration_job
    SET label_url = $2, updated_at = $3
    WHERE id = $1
    RETURNING organization_id
    `,
    [jobId, labelUrl, now],
  );

  await appendJobEvent(jobEventTransaction(client), {
    action: "label_generated",
    organizationId: jobOrganizationOf(updated.rows, jobId),
    jobId,
    actor: workerJobActor(userId),
    performedAt: now,
    changes: { labelUrl: { old: null, new: labelUrl } },
  });
}

async function generateLabelPdf(env: Env, html: string): Promise<Uint8Array> {
  return gotenbergHtmlToPdf(env, html, {
    paperWidth: "1.9685",
    paperHeight: "1.1811",
    printBackground: "true",
    preferCssPageSize: "true",
    marginTop: "0",
    marginBottom: "0",
    marginLeft: "0",
    marginRight: "0",
  });
}

export async function processLabelJob(
  env: Env,
  jobId: number,
  userId: string,
): Promise<{ success: boolean; labelUrl?: string; error?: string }> {
  const totalStart = performance.now();
  console.log(`[LABEL ${jobId}] Starting`);

  try {
    const dbFetchStart = performance.now();
    const jobOrganizationId = await findJobOrganization(env, jobId);
    const data = jobOrganizationId
      ? await withOrgDbClient(env, jobOrganizationId, (client) =>
          fetchLabelData(client, jobId),
        )
      : null;
    console.log(
      `[LABEL ${jobId}] fetchLabelData: ${Math.round(performance.now() - dbFetchStart)}ms`,
    );

    if (!data) {
      return { success: false, error: "Job not found" };
    }

    const qrStart = performance.now();
    const verificationUrl = certificateVerificationUrl(data.verificationToken);
    const qrSvg = await QRCode.toString(verificationUrl, {
      type: "svg",
      width: 200,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    });
    const qrCodeDataUrl = `data:image/svg+xml;base64,${btoa(qrSvg)}`;
    console.log(
      `[LABEL ${jobId}] QR generation: ${Math.round(performance.now() - qrStart)}ms`,
    );

    const renderStart = performance.now();
    const labelData: LabelData = {
      ...data.label,
      qrCodeDataUrl,
    };
    const html = renderLabelHtml(labelData, data.certificateLanguage);
    console.log(
      `[LABEL ${jobId}] renderToString: ${Math.round(performance.now() - renderStart)}ms`,
    );

    const pdfStart = performance.now();
    const pdfBuffer = await generateLabelPdf(env, html);
    console.log(
      `[LABEL ${jobId}] generatePdf: ${Math.round(performance.now() - pdfStart)}ms (${pdfBuffer.length} bytes)`,
    );

    const r2Start = performance.now();
    const orgId = data.organizationId;
    if (!orgId) {
      throw new Error("Missing organization_id for label generation");
    }
    const year = getYear(
      data.approvedAt ?? data.label.calibrationDate,
      "approvedAt/performedAt",
    );
    const org = await withDbClient(env, (client) =>
      fetchOrgRefById(client, orgId),
    );
    const { bucket, key } = jobLabelKey({
      org,
      jobId: data.label.jobId,
      year,
    });
    await bucketBinding(env, bucket).put(key, pdfBuffer, {
      contentType: "application/pdf",
    });
    console.log(
      `[LABEL ${jobId}] R2 upload: ${Math.round(performance.now() - r2Start)}ms`,
    );

    const labelUrl = storedObjectUrl(key);

    const dbUpdateStart = performance.now();
    await withOrgDbClient(env, orgId, (client) =>
      updateJobWithLabel(client, jobId, labelUrl, userId),
    );
    console.log(
      `[LABEL ${jobId}] updateDB: ${Math.round(performance.now() - dbUpdateStart)}ms`,
    );

    const totalMs = Math.round(performance.now() - totalStart);
    console.log(`[LABEL ${jobId}] DONE in ${totalMs}ms: ${labelUrl}`);

    return { success: true, labelUrl };
  } catch (error) {
    const errorMsg = errorMessage(error);
    log.error(`[LABEL ${jobId}] Error:`, { error });
    return { success: false, error: errorMsg };
  }
}
