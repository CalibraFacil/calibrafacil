import { slugify } from "./text";

export type StorageBucket = "documents" | "media";

export interface StorageObject {
  bucket: StorageBucket;
  key: string;
}

export type StorageCategory =
  | "ISSUED_CERTIFICATE"
  | "SERVICE_ORDER_DOC"
  | "JOB_LABEL"
  | "STANDARD_DOC"
  | "CUSTOMER_TAX_DOC"
  | "SYNC_ATTACHMENT"
  | "PORTAL_EXPORT"
  | "OOT_NOTIFICATION"
  | "NFSE_DOCUMENT"
  | "MARK_EVIDENCE"
  | "ORG_LOGO"
  | "SIGNATURE"
  | "AVATAR"
  | "BRANDING_LOGO";

export function bucketFor(category: StorageCategory): StorageBucket {
  switch (category) {
    case "ORG_LOGO":
    case "SIGNATURE":
    case "AVATAR":
    case "BRANDING_LOGO":
      return "media";
    case "ISSUED_CERTIFICATE":
    case "SERVICE_ORDER_DOC":
    case "JOB_LABEL":
    case "STANDARD_DOC":
    case "CUSTOMER_TAX_DOC":
    case "SYNC_ATTACHMENT":
    case "PORTAL_EXPORT":
    case "OOT_NOTIFICATION":
    case "NFSE_DOCUMENT":
    case "MARK_EVIDENCE":
      return "documents";
  }
}

export function encodeKeyPart(label: string, value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`R2 key part "${label}" is empty`);
  }
  return encodeURIComponent(trimmed);
}

function trimDashes(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) === 45) start += 1;
  while (end > start && value.charCodeAt(end - 1) === 45) end -= 1;
  return value.slice(start, end);
}

export function safeR2Segment(value: string): string {
  return trimDashes(value.replace(/[^a-zA-Z0-9._-]+/g, "-")) || "local";
}

const KEY_SLUG_MAX = 40;

type Dateish = Date | string | null | undefined;

function coerceUtcDate(value: Dateish, label: string): Date {
  if (!value) {
    throw new Error(`Missing ${label} for R2 key date`);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new Error(`Invalid ${label} for R2 key date`);
    }
    return value;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Invalid ${label} for R2 key date`);
  }
  const normalized = trimmed.replace(/^(\d{4}-\d{2}-\d{2})\s+/, "$1T");
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid ${label} for R2 key date`);
  }
  return parsed;
}

export function getYear(value: Dateish, label: string): number {
  return coerceUtcDate(value, label).getUTCFullYear();
}

export function getYearMonth(
  value: Dateish,
  label: string,
): { year: number; month: string } {
  const date = coerceUtcDate(value, label);
  return {
    year: date.getUTCFullYear(),
    month: String(date.getUTCMonth() + 1).padStart(2, "0"),
  };
}

export interface OrgRef {
  id: string;
  slug: string;
}

export function orgPartition(org: OrgRef): string {
  const id = encodeKeyPart("orgId", org.id);
  const slug = slugify(org.slug, KEY_SLUG_MAX);
  return slug ? `${slug}-${id}` : id;
}

interface CertificateDescriptor {
  certNumber: string;
  year: number;
  companyName?: string | null;
  assetTag?: string | null;
  brand?: string | null;
}

function descriptiveCertificateFilename(
  descriptor: CertificateDescriptor,
  extension: "pdf" | "xlsx" | "html",
): string {
  const segments = [
    slugify(descriptor.certNumber, KEY_SLUG_MAX),
    String(descriptor.year),
    descriptor.companyName
      ? slugify(descriptor.companyName, KEY_SLUG_MAX)
      : null,
    descriptor.assetTag ? slugify(descriptor.assetTag, KEY_SLUG_MAX) : null,
    descriptor.brand ? slugify(descriptor.brand, KEY_SLUG_MAX) : null,
  ].filter((part): part is string => Boolean(part));
  const base = segments.join("-") || "certificado";
  return `${base}.${extension}`;
}

export interface IssuedCertificateKeyParams extends CertificateDescriptor {
  org: OrgRef;
  jobId: string;
  issuedId: string;
}

function issuedCertificateKey(
  params: IssuedCertificateKeyParams,
  extension: "pdf" | "xlsx" | "html",
): StorageObject {
  const part = orgPartition(params.org);
  const jobId = encodeKeyPart("jobId", params.jobId);
  const issuedId = encodeKeyPart("issuedId", params.issuedId);
  const filename = descriptiveCertificateFilename(params, extension);
  return {
    bucket: bucketFor("ISSUED_CERTIFICATE"),
    key: `org/${part}/${params.year}/jobs/${jobId}/issued/${issuedId}/${filename}`,
  };
}

export function issuedCertificatePdfKey(
  params: IssuedCertificateKeyParams,
): StorageObject {
  return issuedCertificateKey(params, "pdf");
}

export interface JobLabelKeyParams {
  org: OrgRef;
  jobId: string;
  year: number;
}

export function jobLabelKey(params: JobLabelKeyParams): StorageObject {
  const part = orgPartition(params.org);
  const jobId = encodeKeyPart("jobId", params.jobId);
  return {
    bucket: bucketFor("JOB_LABEL"),
    key: `org/${part}/${params.year}/jobs/${jobId}/label.pdf`,
  };
}

export interface ServiceOrderDocKeyParams {
  org: OrgRef;
  serviceOrderNumber: string;
  year: number;
  month: string;
  type: "INTAKE" | "TAG" | "QUOTE" | "QUOTE_APPROVED" | "DELIVERY";
  version?: number;
  tagNumber?: string;
  quoteNumber?: string;
}

export function serviceOrderDocKey(
  params: ServiceOrderDocKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  const number = encodeKeyPart("serviceOrderNumber", params.serviceOrderNumber);
  const base = `org/${part}/${params.year}/${params.month}/service-orders/${number}`;
  const version = params.version ?? 1;
  let suffix: string;
  if (params.type === "INTAKE") {
    suffix = `intake-v${version}.pdf`;
  } else if (params.type === "DELIVERY") {
    suffix = `delivery-v${version}.pdf`;
  } else if (params.type === "TAG") {
    const tag = encodeKeyPart("tagNumber", params.tagNumber ?? "tag");
    suffix = `tag-${tag}.pdf`;
  } else {
    const quote = encodeKeyPart("quoteNumber", params.quoteNumber ?? "quote");
    suffix =
      params.type === "QUOTE_APPROVED"
        ? `quotes/${quote}-v${version}-aprovado.pdf`
        : `quotes/${quote}-v${version}.pdf`;
  }
  return { bucket: bucketFor("SERVICE_ORDER_DOC"), key: `${base}/${suffix}` };
}

export interface PortalAuditPackKeyParams {
  org: OrgRef;
  exportId: number;
  generatedAt: Date;
}

export function portalAuditPackKey(
  params: PortalAuditPackKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  const date = params.generatedAt.toISOString().slice(0, 10);
  return {
    bucket: bucketFor("PORTAL_EXPORT"),
    key: `org/${part}/portal-exports/${params.exportId}/pacote-auditoria-${date}.zip`,
  };
}

export interface OotNotificationKeyParams {
  org: OrgRef;
  notificationId: number;
  ncNumber: string;
  year: number;
}

export function ootNotificationKey(
  params: OotNotificationKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("OOT_NOTIFICATION"),
    key: `org/${part}/${params.year}/oot-notifications/${params.notificationId}/notificacao-7-10-${slugify(params.ncNumber, KEY_SLUG_MAX)}.pdf`,
  };
}

export interface NfseDocumentKeyParams {
  org: OrgRef;
  accessKey: string;
  kind: "xml" | "pdf" | "cancel-event";
}

export function nfseDocumentKey(params: NfseDocumentKeyParams): StorageObject {
  const part = orgPartition(params.org);
  const accessKey = encodeKeyPart("accessKey", params.accessKey);
  const file =
    params.kind === "xml"
      ? `nfse-${accessKey}.xml`
      : params.kind === "pdf"
        ? `danfse-${accessKey}.pdf`
        : `evento-cancelamento-${accessKey}.xml`;
  return {
    bucket: bucketFor("NFSE_DOCUMENT"),
    key: `org/${part}/nfse/${accessKey}/${file}`,
  };
}

export interface StandardCertificateKeyParams {
  org: OrgRef;
  standardId: number;
  documentId: number;
  fileName: string;
}

export function standardCertificateKey(
  params: StandardCertificateKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("STANDARD_DOC"),
    key: `org/${part}/standards/${params.standardId}/certificates/${params.documentId}-${params.fileName}`,
  };
}

export interface CustomerTaxExemptionKeyParams {
  org: OrgRef;
  customerId: number;
  exemptionId: number;
  fileName: string;
}

export function customerTaxExemptionKey(
  params: CustomerTaxExemptionKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("CUSTOMER_TAX_DOC"),
    key: `org/${part}/customers/${params.customerId}/tax-exemptions/${params.exemptionId}-${safeR2Segment(params.fileName)}`,
  };
}

export const PENDING_OBJECT_KEY_PREFIX = "pending/";

export function pendingStandardCertificateKey(
  standardId: number,
  uniqueId: string,
): string {
  return `${PENDING_OBJECT_KEY_PREFIX}standards/${standardId}/${uniqueId}.pdf`;
}

export function isPendingObjectKey(key: string): boolean {
  return key.startsWith(PENDING_OBJECT_KEY_PREFIX);
}

export interface SyncAttachmentKeyParams {
  org: OrgRef;
  entityType: string;
  entityId: string;
  fileIdentity: string;
  extension: string;
}

export function syncAttachmentKey(
  params: SyncAttachmentKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("SYNC_ATTACHMENT"),
    key: [
      "org",
      part,
      "sync-attachments",
      safeR2Segment(params.entityType),
      safeR2Segment(params.entityId),
      `${params.fileIdentity}${params.extension}`,
    ].join("/"),
  };
}

export interface OrganizationLogoKeyParams {
  org: OrgRef;
  timestamp: number;
  uniqueId: string;
}

export function organizationLogoKey(
  params: OrganizationLogoKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("ORG_LOGO"),
    key: `${ORGANIZATION_LOGO_KEY_PREFIX}${part}/${params.timestamp}-${params.uniqueId}`,
  };
}

export interface MemberSignatureKeyParams {
  org: OrgRef;
  memberId: string;
}

export function memberSignatureKey(
  params: MemberSignatureKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  const memberId = encodeKeyPart("memberId", params.memberId);
  return {
    bucket: bucketFor("SIGNATURE"),
    key: `signatures/${part}/${memberId}.png`,
  };
}

export function avatarKey(userId: string): StorageObject {
  return {
    bucket: bucketFor("AVATAR"),
    key: `avatars/${encodeKeyPart("userId", userId)}`,
  };
}

const ORGANIZATION_LOGO_KEY_PREFIX = "organization-logos/";
const ORGANIZATION_LOGO_URL_MARKER = "/api/organization-media/logo/";

export function encodeLogoAssetKey(key: string): string {
  return Buffer.from(key, "utf8").toString("base64url");
}

export function decodeLogoAssetKey(encoded: string): string | null {
  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    return decoded.startsWith(ORGANIZATION_LOGO_KEY_PREFIX) ? decoded : null;
  } catch {
    return null;
  }
}

export function buildOrganizationLogoUrl(key: string, origin: string): string {
  return `${origin}${ORGANIZATION_LOGO_URL_MARKER}${encodeLogoAssetKey(key)}`;
}

export function getLogoKeyFromUrl(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const markerIndex = url.pathname.indexOf(ORGANIZATION_LOGO_URL_MARKER);
    if (markerIndex === -1) return null;
    const encodedKey = url.pathname.slice(
      markerIndex + ORGANIZATION_LOGO_URL_MARKER.length,
    );
    return decodeLogoAssetKey(encodedKey);
  } catch {
    return null;
  }
}

export interface AccreditationMarkKeyParams {
  org: OrgRef;
  accreditationId: number;
  slot: "mark" | "combined";
  timestamp: number;
  uniqueId: string;
}

const ACCREDITATION_MARK_KEY_PREFIX = "accreditation-marks/";
const ACCREDITATION_MARK_URL_MARKER =
  "/api/organization-media/accreditation-mark/";

export function accreditationMarkKey(
  params: AccreditationMarkKeyParams,
): StorageObject {
  const part = orgPartition(params.org);
  return {
    bucket: bucketFor("ORG_LOGO"),
    key: `${ACCREDITATION_MARK_KEY_PREFIX}${part}/${params.accreditationId}/${params.slot}-${params.timestamp}-${params.uniqueId}`,
  };
}

export function decodeAccreditationMarkAssetKey(
  encoded: string,
): string | null {
  try {
    const decoded = Buffer.from(encoded, "base64url").toString("utf8");
    return decoded.startsWith(ACCREDITATION_MARK_KEY_PREFIX) ? decoded : null;
  } catch {
    return null;
  }
}

export function buildAccreditationMarkUrl(key: string, origin: string): string {
  return `${origin}${ACCREDITATION_MARK_URL_MARKER}${Buffer.from(key, "utf8").toString("base64url")}`;
}

export const MARK_EVIDENCE_KEY_PREFIX = "mark-evidence/";

export function markEvidenceKey(params: {
  org: OrgRef;
  uniqueId: string;
  extension: string;
}): StorageObject {
  const part = orgPartition(params.org);
  const unique = encodeKeyPart("uniqueId", params.uniqueId);
  const extension = params.extension.replace(/[^a-z0-9]/gi, "").slice(0, 8);
  return {
    bucket: bucketFor("MARK_EVIDENCE"),
    key: `${MARK_EVIDENCE_KEY_PREFIX}${part}/${unique}${extension ? `.${extension}` : ""}`,
  };
}

export function markEvidenceKeyBelongsTo(key: string, org: OrgRef): boolean {
  return key.startsWith(`${MARK_EVIDENCE_KEY_PREFIX}${orgPartition(org)}/`);
}
