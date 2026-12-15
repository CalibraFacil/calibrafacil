import type { OrgDb } from "@calibra-facil/db/for-org";
import { organizationComplianceAuditLog } from "@calibra-facil/db/schema";

type ComplianceAuditAction =
  | "signing_credential.created"
  | "signing_credential.default_replaced"
  | "signing_credential.deleted"
  | "signing_credential.rewrapped"
  | "signing_policy.unsigned_issuance_changed"
  | "signing_policy.require_signature_changed"
  | "signing_policy.profile_changed"
  | "accreditation.profile_changed"
  | "accreditation.list_changed";

export type ComplianceAuditEntry = {
  organizationId: string;
  unitId?: number | null;
  action: ComplianceAuditAction;
  entityType: string;
  entityId?: string | null;
  changes: Record<string, unknown>;
  performedBy?: string | null;
  ipAddress?: string | null;
};

const SECRET_KEY =
  /p12|pkcs|passw|passphrase|secret|private|encrypted|ciphertext|master|kek|dek|token|iv$/i;

export function assertNoSecrets(value: unknown, path = "changes"): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoSecrets(item, `${path}[${index}]`));
    return;
  }
  if (typeof value !== "object" || value === null) return;
  for (const [key, inner] of Object.entries(value)) {
    if (key !== "kekId" && SECRET_KEY.test(key)) {
      throw new Error(
        `compliance audit: ${path}.${key} looks like secret material and must not be audited`,
      );
    }
    assertNoSecrets(inner, `${path}.${key}`);
  }
}

export async function writeComplianceAuditEvent(
  entry: ComplianceAuditEntry,
  executor: Pick<OrgDb, "insert">,
): Promise<void> {
  assertNoSecrets(entry.changes);
  await executor.insert(organizationComplianceAuditLog).values({
    organizationId: entry.organizationId,
    unitId: entry.unitId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    changes: entry.changes,
    performedBy: entry.performedBy ?? null,
    ipAddress: entry.ipAddress ?? null,
  });
}
