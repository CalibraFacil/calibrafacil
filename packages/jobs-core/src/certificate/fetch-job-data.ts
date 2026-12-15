import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared/calendar-date";
import {
  assembleCertificateJobData,
  postalAddressOf,
  type CertificateJobData,
} from "@calibra-facil/certificate-data";
import type { Client, QueryResultRow } from "pg";
import {
  MARK_TYPE_IDS,
  MARK_TYPE_REGISTRY,
} from "@calibra-facil/shared/country/marks";
import { log } from "../log";
import {
  PARTY_IDENTIFIER_QUERY,
  identifiersOwnedBy,
} from "./party-identifier-rows";

export type FetchJobDataDeps = {
  resolveLogoDataUrl: (logo: string | null) => Promise<string | null>;
  resolveSignatureDataUrl: (
    r2Key: string,
    contentType: string,
  ) => Promise<string | null>;
};

const REPAIR_MARK_TYPES_SQL = MARK_TYPE_IDS.filter(
  (id) => MARK_TYPE_REGISTRY[id].role === "repair",
)
  .map((id) => `'${id}'`)
  .join(", ");

const JOB_QUERY = `
  SELECT
    cj.job_id,
    cj.certificate_name,
    cj.unit_id,
    cj.performed_at,
    cj.approved_at,
    cj.method_snapshot,
    cj.asset_snapshot,
    cj.standards_snapshot,
    cj.environmental_snapshot,
    cj.calibration_location_snapshot,
    cj.calibration_phase_snapshot,
    cj.results,
    cj.data,
    cj.organization_id,
    cj.customer_id,
    cj.approved_by,
    cj.verification_token,
    -- §7.8.4.1 amendment chain
    cj.supersedes_id,
    cj.superseded_by_id,
    cj.amendment_number,
    cj.amendment_reason,
    -- non-null downgrades the issuance to non-accredited
    cj.scope_override_justification,
    -- §7.8.2.1(n)
    cj.method_deviations,
    o.name as lab_name,
    o.cnpj as lab_cnpj,
    o.accreditation_number as lab_accreditation_number,
    o.accreditation_body as lab_accreditation_body,
    o.accreditation_active as lab_accreditation_active,
    o.accreditation_valid_from as lab_accreditation_valid_from,
    o.accreditation_valid_until as lab_accreditation_valid_until,
    o.street as lab_street,
    o.number as lab_number,
    o.complement as lab_complement,
    o.neighbourhood as lab_neighbourhood,
    o.city as lab_city,
    o.state as lab_state,
    o.cep as lab_cep,
    o.country as lab_country,
    o.postal_code as lab_postal_code,
    o.subdivision as lab_subdivision,
    o.locality as lab_locality,
    o.city_code as lab_city_code,
    o.unit_detail as lab_unit_detail,
    o.phone as lab_phone,
    o.email as lab_email,
    o.website as lab_website,
    o.logo as lab_logo,
    o.slug as organization_slug,
    o.technical_manager_name as lab_technical_manager_name,
    o.technical_manager_title as lab_technical_manager_title,
    c.name as customer_name,
    c.tax_id as customer_tax_id,
    c.phone as customer_phone,
    c.email as customer_email,
    c.address as customer_address,
    c.country as customer_country,
    a.name as asset_name,
    a.serial_number,
    a.tag,
    a.model,
    a.manufacturer,
    u.name as approver_name,
    original.job_id as original_job_id,
    original.approved_at as original_approved_at,
    service_order_link.repair_mark_numbers,
    service_order_link.received_at as service_order_received_at,
    service_order_link.intake_condition as service_order_intake_condition,
    service_order_link.accessories as service_order_accessories,
    snapshot_method.accredited_scope as method_accredited_scope_current
  FROM calibration_job cj
  LEFT JOIN organization o ON cj.organization_id = o.id
  LEFT JOIN calibration_method snapshot_method
    ON snapshot_method.id = NULLIF(cj.method_snapshot->>'methodId', '')::int
    AND snapshot_method.organization_id = cj.organization_id
  LEFT JOIN customer c ON cj.customer_id = c.id
  LEFT JOIN asset a ON cj.asset_id = a.id
  LEFT JOIN "user" u ON cj.approved_by = u.id
  LEFT JOIN calibration_job original ON cj.supersedes_id = original.id
  LEFT JOIN LATERAL (
    SELECT
      (
        SELECT string_agg(e.number_text, ', ' ORDER BY e.performed_at, e.id)
        FROM mark_entry e
        WHERE e.organization_id = so.organization_id
          AND e.service_order_id = so.id
          AND e.reverted_at IS NULL
          AND e.action = 'applied'
          AND e.number_text IS NOT NULL
          AND e.mark_type IN (${REPAIR_MARK_TYPES_SQL})
      ) AS repair_mark_numbers,
      -- The OS is opened when the item comes in over the counter, so
      -- opened_at IS the §7.8.2.1(h) date of receipt. There is no separate
      -- received_at column, and inventing one would only let the two drift.
      so.opened_at as received_at,
      so.intake_condition,
      so.accessories
    FROM service_order_certificate_link socl
    INNER JOIN service_order so ON so.id = socl.service_order_id
    WHERE socl.certificate_job_id = cj.id
    ORDER BY socl.linked_at DESC
    LIMIT 1
  ) service_order_link ON true
  WHERE cj.id = $1
`;

const SIGNATURE_QUERY = `
  SELECT mvs.r2_key, mvs.content_type
  FROM member_visual_signature mvs
  INNER JOIN member m ON mvs.member_id = m.id
  WHERE m.user_id = $1 AND mvs.organization_id = $2
`;

export type CertificateJobRows = {
  row: QueryResultRow;
  signatureRow: QueryResultRow | undefined;
  identifierRows?: QueryResultRow[];
};

export async function readCertificateJobRows(
  client: Client,
  jobId: number,
): Promise<CertificateJobRows | null> {
  const result = await client.query(JOB_QUERY, [jobId]);
  const row = result.rows[0];
  if (!row) return null;

  let signatureRow: QueryResultRow | undefined;
  if (row.approved_by && row.organization_id) {
    const signatureResult = await client.query(SIGNATURE_QUERY, [
      row.approved_by,
      row.organization_id,
    ]);
    signatureRow = signatureResult.rows[0];
  }
  const identifierRows = row.organization_id
    ? (
        await client.query(PARTY_IDENTIFIER_QUERY, [
          row.organization_id,
          row.customer_id ?? null,
        ])
      ).rows
    : [];
  return { row, signatureRow, identifierRows };
}

export async function fetchCertificateJobData(
  client: Client,
  jobId: number,
  deps: FetchJobDataDeps,
): Promise<CertificateJobData | null> {
  const rows = await readCertificateJobRows(client, jobId);
  if (!rows) return null;
  return resolveCertificateJobData(rows, jobId, deps);
}

export async function resolveCertificateJobData(
  { row, signatureRow, identifierRows }: CertificateJobRows,
  jobId: number,
  deps: FetchJobDataDeps,
): Promise<CertificateJobData> {
  const labLogoUrl = await deps.resolveLogoDataUrl(row.lab_logo ?? null);

  let approverSignatureUrl: string | null = null;
  if (row.approved_by && row.organization_id) {
    if (signatureRow) {
      try {
        approverSignatureUrl = await deps.resolveSignatureDataUrl(
          signatureRow.r2_key,
          signatureRow.content_type,
        );
      } catch (error) {
        log.warn(`[JOB ${jobId}] Failed to fetch approver signature:`, {
          error,
        });
      }
    }
  }

  return assembleCertificateJobData({
    jobId: row.job_id,
    verificationToken: row.verification_token,
    certificateName: row.certificate_name,
    organizationId: row.organization_id,
    organizationSlug: row.organization_slug,
    unitId: row.unit_id,
    performedAt: row.performed_at,
    approvedAt: row.approved_at,
    methodSnapshot: row.method_snapshot,
    methodAccreditedScopeCurrent: row.method_accredited_scope_current,
    assetSnapshot: row.asset_snapshot,
    standardsSnapshot: row.standards_snapshot,
    environmentalSnapshot: row.environmental_snapshot,
    calibrationLocationSnapshot: row.calibration_location_snapshot,
    calibrationPhaseSnapshot: row.calibration_phase_snapshot,
    data: row.data,
    results: row.results,
    scopeOverrideJustification: row.scope_override_justification,
    methodDeviations: row.method_deviations,
    supersedesId: row.supersedes_id,
    supersededById: row.superseded_by_id,
    amendmentNumber: row.amendment_number,
    amendmentReason: row.amendment_reason,
    lab: {
      name: row.lab_name,
      cnpj: row.lab_cnpj,
      accreditationNumber: row.lab_accreditation_number,
      accreditationBody: row.lab_accreditation_body,
      accreditationActive: row.lab_accreditation_active,
      accreditationValidFrom: row.lab_accreditation_valid_from,
      accreditationValidUntil: row.lab_accreditation_valid_until,
      street: row.lab_street,
      number: row.lab_number,
      complement: row.lab_complement,
      neighbourhood: row.lab_neighbourhood,
      city: row.lab_city,
      state: row.lab_state,
      cep: row.lab_cep,
      phone: row.lab_phone,
      email: row.lab_email,
      website: row.lab_website,
      logo: labLogoUrl,
      technicalManagerName: row.lab_technical_manager_name,
      technicalManagerTitle: row.lab_technical_manager_title,
      timeZone: DEFAULT_LAB_TIME_ZONE,
      country: row.lab_country ?? null,
      address: postalAddressOf(row.lab_country, {
        street: row.lab_street,
        number: row.lab_number,
        unitDetail: row.lab_unit_detail,
        complement: row.lab_complement,
        locality: row.lab_locality,
        neighbourhood: row.lab_neighbourhood,
        city: row.lab_city,
        cityCode: row.lab_city_code,
        subdivision: row.lab_subdivision,
        postalCode: row.lab_postal_code,
        cep: row.lab_cep,
      }),
      identifiers: identifiersOwnedBy(identifierRows, "organization"),
    },
    customer: {
      name: row.customer_name,
      taxId: row.customer_tax_id,
      phone: row.customer_phone,
      email: row.customer_email,
      address: row.customer_address,
      country: row.customer_country ?? null,
      identifiers: identifiersOwnedBy(identifierRows, "customer"),
    },
    asset: {
      name: row.asset_name,
      serialNumber: row.serial_number,
      tag: row.tag,
      model: row.model,
      manufacturer: row.manufacturer,
    },
    approver: {
      name: row.approver_name,
      signatureDataUrl: approverSignatureUrl,
    },
    original: row.original_job_id
      ? { jobId: row.original_job_id, approvedAt: row.original_approved_at }
      : null,
    serviceOrder: {
      inmetroRepairMarkNumber: row.repair_mark_numbers ?? null,
      receivedAt: row.service_order_received_at,
      intakeCondition: row.service_order_intake_condition,
      accessories: row.service_order_accessories,
    },
  });
}
