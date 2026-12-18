import { Client, type QueryResultRow } from "pg";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";
import {
  documentAssetSpecs,
  documentAssetTypeName,
  renderServiceOrderIntakeDocumentHtml,
  serviceOrderDocumentMessages,
  type ServiceOrderDocumentData,
} from "@calibra-facil/documents";
import type { DocumentLanguage } from "@calibra-facil/shared/document-language";
import { resolveDocumentLanguage } from "@calibra-facil/shared/document-language-resolution";
import QRCode from "qrcode";
import { formatSpecificationsForDisplay } from "@calibra-facil/shared";
import {
  summarizeMarkNumbers,
  type MarkNumberSummary,
} from "@calibra-facil/shared/country/marks";
import {
  getYearMonth,
  serviceOrderDocKey,
  type OrgRef,
} from "@calibra-facil/shared/storage-keys";
import { type Env } from "./runtime-types.js";
import { portalBaseUrl } from "./audit-pack-support.js";
import {
  bucketBinding,
  fetchOrgRefById,
  resolveOrganizationLogoDataUrl,
} from "./storage-helpers.js";
import {
  findOrganizationOnSystemPath,
  generatePdfFromHtml,
  withOrgDbClient,
} from "./pdf-render.js";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import {
  brazilianCnpjDisplay,
  foreignSchemeLabel,
  invoiceLabIdentifiers,
  normalizedDocumentCountry,
  postalAddressFromRecord,
  primaryIdentifierLabel,
  printsAsBrazil,
} from "@calibra-facil/certificate-data";
import {
  formatPostalAddressLines,
  resolvePaperSize,
  subdivisionShort,
} from "@calibra-facil/shared/country";
import { isRecord } from "@calibra-facil/shared/record";
import {
  PARTY_IDENTIFIER_QUERY,
  identifiersOwnedBy,
} from "./certificate/party-identifier-rows.js";

function formatAddress(parts: Record<string, unknown> | null | undefined) {
  if (!parts || typeof parts !== "object") return null;
  const subdivision =
    typeof parts.subdivision === "string" && parts.subdivision.trim()
      ? subdivisionShort(parts.subdivision)
      : null;
  return [
    parts.street,
    parts.number,
    parts.complement,
    parts.locality,
    parts.city,
    subdivision,
    parts.postalCode,
  ]
    .filter((value) => typeof value === "string" && value.trim())
    .join(", ");
}

function customerCountryOf(row: QueryResultRow): string | null {
  const address = isRecord(row.customer_address) ? row.customer_address : {};
  return (
    normalizedDocumentCountry(row.customer_country) ??
    normalizedDocumentCountry(
      typeof address.country === "string" ? address.country : null,
    ) ??
    (printsAsBrazil(row.lab_country)
      ? null
      : normalizedDocumentCountry(row.lab_country))
  );
}

function stringField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value : null;
}

function formatCustomerAddress(row: QueryResultRow): string | null {
  const country = customerCountryOf(row);
  if (printsAsBrazil(country) || !isRecord(row.customer_address)) {
    return formatAddress(row.customer_address);
  }
  const address = row.customer_address;
  const postal = postalAddressFromRecord(country, {
    street: stringField(address, "street"),
    number: stringField(address, "number"),
    unit: stringField(address, "unit"),
    complement: stringField(address, "complement"),
    locality: stringField(address, "locality"),
    city: stringField(address, "city"),
    cityCode: stringField(address, "cityCode"),
    subdivision: stringField(address, "subdivision"),
    postalCode: stringField(address, "postalCode"),
    addressLanguage: stringField(address, "addressLanguage"),
  });
  return formatPostalAddressLines(postal).join(", ");
}

type ServiceOrderDocumentRow = {
  row: QueryResultRow;
  identifierRows: QueryResultRow[];
  markNumbers: MarkNumberSummary;
};

function composePermissionariaAuthorization(
  authorizationNumber: string | null | undefined,
  region: string | null | undefined,
): string | null {
  const number = authorizationNumber?.trim();
  if (!number) return null;
  const uf = region?.trim() ? subdivisionShort(region) : null;
  return uf ? `${number}/${uf}` : number;
}

export function findServiceOrderOrganization(
  env: Env,
  serviceOrderId: number,
): Promise<string | null> {
  return findOrganizationOnSystemPath(
    env,
    `service order ${serviceOrderId}`,
    "select organization_id from service_order where id = $1 limit 1",
    [serviceOrderId],
  );
}

async function readServiceOrderDocumentRow(
  client: Client,
  serviceOrderId: number,
): Promise<ServiceOrderDocumentRow | null> {
  const result = await client.query(
    `
    SELECT
      so.id,
      so.organization_id,
      so.customer_id,
      so.unit_id,
      so.service_order_number,
      so.currency,
      so.priority,
      so.intake_type,
      so.is_external_service,
      so.opened_at,
      so.service_started_at,
      so.claimed_defect,
      so.intake_condition,
      so.accessories,
      so.invoice_remittance_number,
      so.invoice_remittance_key,
      so.carrier_name,
      so.third_party_name,
      so.client_visible_notes,
      so.internal_notes,
      src.service_order_number as previous_so_number,
      tech.name as previous_technician_name,
      o.name as lab_name,
      o.time_zone as lab_time_zone,
      o.country as lab_country,
      o.certificate_language as lab_certificate_language,
      o.paper_size as lab_paper_size,
      o.phone as lab_phone,
      o.email as lab_email,
      o.logo as lab_logo,
      permissionaria.number as lab_permissionaria_number,
      permissionaria.region as lab_permissionaria_region,
      ou.name as unit_name,
      c.name as customer_name,
      c.phone as customer_phone,
      c.email as customer_email,
      c.address as customer_address,
      c.country as customer_country,
      c.certificate_language as customer_certificate_language,
      snap.asset_name,
      snap.asset_type,
      snap.manufacturer,
      snap.model,
      snap.serial_number,
      snap.patrimony_number,
      snap.observed_identification,
      snap.display_specs,
      snap.specifications,
      atype.definition as asset_type_definition,
      atype.slug as asset_type_slug,
      a.metrology_regime,
      settings.default_intake_terms
    FROM service_order so
    LEFT JOIN organization o ON so.organization_id = o.id
    LEFT JOIN organization_unit ou ON so.unit_id = ou.id
    LEFT JOIN customer c ON so.customer_id = c.id
    LEFT JOIN service_order_asset_snapshot snap ON snap.service_order_id = so.id
    LEFT JOIN asset a ON a.id = snap.asset_id
    LEFT JOIN asset_type atype ON atype.id = a.asset_type_id
    LEFT JOIN service_order_settings settings ON settings.organization_id = so.organization_id
    LEFT JOIN service_order src ON src.id = so.source_service_order_id
    LEFT JOIN "user" tech ON tech.id = src.responsible_technician_id
    LEFT JOIN LATERAL (
      SELECT lma.number, lma.region
      FROM legal_metrology_authorization lma
      WHERE lma.organization_id = so.organization_id
        AND lma.kind = 'BR_PERMISSIONARIA'
        AND lma.unit_id IS NULL
      ORDER BY lma.id
      LIMIT 1
    ) permissionaria ON true
    WHERE so.id = $1
    `,
    [serviceOrderId],
  );

  const row = result.rows[0];
  if (!row) return null;
  const identifiers = await client.query(PARTY_IDENTIFIER_QUERY, [
    row.organization_id,
    row.customer_id ?? null,
  ]);
  const marks = await client.query<{
    action: string;
    mark_type: string;
    number_text: string | null;
  }>(
    `
    SELECT action, mark_type, number_text
    FROM mark_entry
    WHERE organization_id = $1 AND service_order_id = $2 AND reverted_at IS NULL
    ORDER BY performed_at, id
    `,
    [row.organization_id, serviceOrderId],
  );
  return {
    row,
    identifierRows: identifiers.rows,
    markNumbers: summarizeMarkNumbers(
      marks.rows.map((mark) => ({
        action: mark.action,
        markType: mark.mark_type,
        numberText: mark.number_text,
      })),
    ),
  };
}

export function serviceOrderDocumentLanguage(row: QueryResultRow): {
  language: DocumentLanguage;
  labCountry: string | null;
} {
  const labCountry =
    typeof row.lab_country === "string" ? row.lab_country : null;
  return {
    language: resolveDocumentLanguage({
      customerCertificateLanguage: row.customer_certificate_language,
      labCertificateLanguage: row.lab_certificate_language,
      labCountry,
    }),
    labCountry,
  };
}

async function buildServiceOrderDocumentData(
  env: Env,
  { row, identifierRows, markNumbers }: ServiceOrderDocumentRow,
  serviceOrderId: number,
  language: DocumentLanguage,
): Promise<ServiceOrderDocumentData> {
  const fallback = serviceOrderDocumentMessages(language).fallback;
  const brazilianLab = printsAsBrazil(row.lab_country);
  const labIdentifiers = identifiersOwnedBy(identifierRows, "organization");
  const customerIdentifiers = identifiersOwnedBy(identifierRows, "customer");
  const customerTaxIdLabel = brazilianLab
    ? foreignSchemeLabel(customerIdentifiers)
    : primaryIdentifierLabel(customerIdentifiers);
  const qrSvg = await QRCode.toString(
    `${portalBaseUrl()}/service-orders/${row.id}`,
    {
      type: "svg",
      width: 200,
      margin: 1,
      errorCorrectionLevel: "M",
    },
  );

  const labLogoUrl = await resolveOrganizationLogoDataUrl(
    env,
    row.lab_logo,
    serviceOrderId,
  );

  const assetSpecs =
    Array.isArray(row.display_specs) && row.display_specs.length > 0
      ? row.display_specs
      : formatSpecificationsForDisplay(
          row.asset_type_definition,
          row.specifications,
        );

  return {
    marks: markNumbers,
    serviceOrderNumber: row.service_order_number,
    paper: resolvePaperSize({
      paperSize: row.lab_paper_size,
      country: row.lab_country,
    }),
    currency: row.currency,
    openedAt: row.opened_at,
    timeZone: resolveLabTimeZone(row.lab_time_zone),
    intakeType: row.intake_type,
    isExternalService: row.is_external_service ?? false,
    serviceStartedAt: row.service_started_at,
    requestedServices:
      row.priority === "warranty"
        ? ["warranty"]
        : ["quote", "corrective_maintenance"],
    previousServiceOrderNumber: row.previous_so_number,
    previousTechnicianName: row.previous_technician_name,
    lab: {
      name: row.lab_name ?? fallback.laboratory,
      cnpj: brazilianCnpjDisplay(labIdentifiers),
      ...(brazilianLab
        ? {}
        : {
            identifiers: invoiceLabIdentifiers(row.lab_country, labIdentifiers),
          }),
      phone: row.lab_phone,
      email: row.lab_email,
      address: null,
      logoUrl: labLogoUrl,
      authorizationNumber: composePermissionariaAuthorization(
        row.lab_permissionaria_number,
        row.lab_permissionaria_region,
      ),
    },
    unit: { name: row.unit_name },
    customer: {
      name: row.customer_name ?? fallback.customer,
      taxId: customerIdentifiers[0]?.display ?? null,
      ...(customerTaxIdLabel ? { taxIdLabel: customerTaxIdLabel } : {}),
      phone: row.customer_phone,
      email: row.customer_email,
      address: formatCustomerAddress(row),
    },
    asset: {
      name: row.asset_name ?? fallback.instrument,
      type: documentAssetTypeName(
        language,
        row.asset_type_slug,
        row.asset_type,
      ),
      manufacturer: row.manufacturer,
      model: row.model,
      serialNumber: row.serial_number,
      patrimonyNumber: row.patrimony_number,
      observedIdentification: row.observed_identification,
      specs: documentAssetSpecs(language, row.asset_type_slug, assetSpecs),
      metrologyRegime: row.metrology_regime ?? "INDUSTRIAL",
    },
    intake: {
      claimedDefect: row.claimed_defect,
      intakeCondition: row.intake_condition,
      accessories: row.accessories,
      invoiceRemittanceNumber: row.invoice_remittance_number,
      invoiceRemittanceKey: row.invoice_remittance_key,
      carrierName: row.carrier_name,
      thirdPartyName: row.third_party_name,
      clientVisibleNotes: row.client_visible_notes,
      internalNotes: row.internal_notes,
      terms: row.default_intake_terms,
    },
    qrCodeDataUrl: `data:image/svg+xml;base64,${btoa(qrSvg)}`,
    publicUrl: `${portalBaseUrl()}/service-orders/${row.id}`,
  };
}

export async function loadServiceOrderDocumentBase(
  env: Env,
  organizationId: string,
  serviceOrderId: number,
): Promise<{
  data: ServiceOrderDocumentData;
  org: OrgRef;
  language: DocumentLanguage;
  labCountry: string | null;
} | null> {
  const read = await withOrgDbClient(env, organizationId, async (client) => {
    const document = await readServiceOrderDocumentRow(client, serviceOrderId);
    if (!document) return null;
    return { document, org: await fetchOrgRefById(client, organizationId) };
  });
  if (!read) return null;
  const { language, labCountry } = serviceOrderDocumentLanguage(
    read.document.row,
  );
  return {
    data: await buildServiceOrderDocumentData(
      env,
      read.document,
      serviceOrderId,
      language,
    ),
    org: read.org,
    language,
    labCountry,
  };
}

async function intakeDocumentVersion(
  client: Client,
  documentId: number,
): Promise<number> {
  const result = await client.query<{ version: number | null }>(
    `SELECT version FROM service_order_intake_document WHERE id = $1`,
    [documentId],
  );
  return result.rows[0]?.version ?? 1;
}

export async function processServiceOrderIntakeDocument(
  env: Env,
  serviceOrderId: number,
  documentId: number | undefined,
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const organizationId = await findServiceOrderOrganization(
      env,
      serviceOrderId,
    );
    const base = organizationId
      ? await loadServiceOrderDocumentBase(env, organizationId, serviceOrderId)
      : null;
    if (!organizationId || !base) {
      return { success: false, error: "Service order not found" };
    }
    const { data, org, language, labCountry } = base;
    const version = documentId
      ? await withOrgDbClient(env, organizationId, (client) =>
          intakeDocumentVersion(client, documentId),
        )
      : 1;
    const html = renderServiceOrderIntakeDocumentHtml(data, {
      language,
      labCountry,
    });
    const pdfBuffer = await generatePdfFromHtml(env, html, {
      paper: data.paper,
    });
    const { year, month } = getYearMonth(data.openedAt, "openedAt");
    const { bucket, key } = serviceOrderDocKey({
      org,
      serviceOrderNumber: data.serviceOrderNumber,
      year,
      month,
      type: "INTAKE",
      version,
    });
    await bucketBinding(env, bucket).put(key, pdfBuffer, {
      contentType: "application/pdf",
    });
    await withOrgDbClient(env, organizationId, async (client) => {
      if (documentId) {
        await client.query(
          `UPDATE service_order_intake_document SET pdf_r2_key = $2, issued_at = COALESCE(issued_at, now()), issued_by_user_id = COALESCE(issued_by_user_id, $3) WHERE id = $1`,
          [documentId, key, userId],
        );
      } else {
        await client.query(
          `INSERT INTO service_order_intake_document (organization_id, service_order_id, document_number, version, type, pdf_r2_key, issued_at, issued_by_user_id)
           SELECT so.organization_id, so.id, $2::text, 1, 'combined', $3::text, now(), $4::text
             FROM service_order so WHERE so.id = $1
           ON CONFLICT DO NOTHING`,
          [serviceOrderId, `${data.serviceOrderNumber}/REC`, key, userId],
        );
      }
    });
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(error),
    };
  }
}
