import { db, systemDb } from "@calibra-facil/db";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  organization,
  organizationEmailDomain,
} from "@calibra-facil/db/schema";
import { isLocalHostname, normalizeHostname } from "@calibra-facil/shared";
import { and, eq, ne } from "drizzle-orm";

export function sanitizeEmailHostname(input: string): string | null {
  const hostname = normalizeHostname(input);
  if (!hostname || isLocalHostname(hostname)) return null;
  return hostname;
}

const FROM_LOCAL_PART_PATTERN = /^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/i;

export function sanitizeFromLocalPart(input: string): string | null {
  const localPart = input.trim().toLowerCase();
  if (!FROM_LOCAL_PART_PATTERN.test(localPart) || localPart.includes("..")) {
    return null;
  }
  return localPart;
}

export function buildFromAddress(localPart: string, hostname: string): string {
  return `${localPart}@${hostname}`;
}

export async function getOrganizationEmailDomain(
  organizationId: string,
  executor: Pick<OrgExecutor, "select">,
) {
  const [record] = await executor
    .select()
    .from(organizationEmailDomain)
    .where(eq(organizationEmailDomain.organizationId, organizationId))
    .limit(1);
  return record;
}

export async function otherOrganizationHoldsHostname(
  hostname: string,
  organizationId: string,
) {
  const [holder] = await systemDb
    .select({ id: organizationEmailDomain.id })
    .from(organizationEmailDomain)
    .where(
      and(
        eq(organizationEmailDomain.hostname, hostname),
        ne(organizationEmailDomain.organizationId, organizationId),
      ),
    )
    .limit(1);
  return holder !== undefined;
}

export async function getOrganizationReplyToEmail(
  organizationId: string,
): Promise<string | null> {
  const [lab] = await db
    .select({ email: organization.email })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);

  const email = lab?.email?.trim();
  return email && email.includes("@") ? email : null;
}

type EmailDomainRecord = typeof organizationEmailDomain.$inferSelect;

export function serializeEmailDomain(record: EmailDomainRecord | null) {
  if (!record) return null;

  return {
    id: record.id,
    mode: record.mode,
    hostname: record.hostname,
    fromAddress: record.fromAddress,
    status: record.status,
    verifiedAt: record.verifiedAt,
    lastVerifiedAt: record.lastVerifiedAt,
    activatedAt: record.activatedAt,
    isActive: record.isActive,
    keyStatus: record.keyStatus,
    keyLastError: record.keyLastError,
    apiKeyMasked:
      record.mode === "byok" ? `••••${record.resendApiKeyLast4}` : "",
    dnsRecords: record.dnsRecords ?? [],
    createdAt: record.createdAt,
  };
}

export function buildEmailDomainStatusSummary(
  record: EmailDomainRecord | null,
) {
  const keyHealth = record
    ? { status: record.keyStatus, lastError: record.keyLastError }
    : { status: "ok" as const, lastError: null };

  if (!record) {
    return {
      status: "not_configured" as const,
      canActivate: false,
      message:
        "Nenhum domínio de envio configurado. Os e-mails saem do remetente padrão da plataforma.",
      keyHealth,
    };
  }

  if (record.isActive && record.verifiedAt) {
    return {
      status: "active" as const,
      canActivate: false,
      message: `E-mails para clientes são enviados de ${record.fromAddress}.`,
      keyHealth,
    };
  }

  if (record.verifiedAt) {
    return {
      status: "verified" as const,
      canActivate: true,
      message: "Domínio verificado no Resend e pronto para ativação.",
      keyHealth,
    };
  }

  return {
    status: "waiting_verification" as const,
    canActivate: false,
    message:
      "Publique os registros DNS exibidos nesta página e clique em Verificar novamente. A confirmação pode levar algumas horas.",
    keyHealth,
  };
}
