import { errorMessage } from "@calibra-facil/shared/telemetry";
import { and, asc, eq } from "drizzle-orm";
import { systemDb } from "@calibra-facil/db";
import { organizationSigningCertificate } from "@calibra-facil/db/schema";
import {
  credentialNeedsRewrap,
  openSigningCredential,
  sealSigningCredential,
  type SigningKeyring,
} from "@calibra-facil/signing";

import { writeComplianceAuditEvent } from "../../lib/compliance-audit";

type ReencryptOutcome = "rewrapped" | "unchanged" | "skipped" | "failed";

type ReencryptRowReport = {
  id: number;
  organizationId: string;
  unitId: number;
  serialNumber: string;
  outcome: ReencryptOutcome;
  from: string;
  to: string;
  error?: string;
};

export type ReencryptSummary = {
  dryRun: boolean;
  currentKekId: string;
  total: number;
  rewrapped: number;
  unchanged: number;
  skipped: number;
  failed: number;
  rows: ReencryptRowReport[];
};

export async function reencryptSigningCredentials(options: {
  keyring: SigningKeyring;
  dryRun?: boolean;
}): Promise<ReencryptSummary> {
  const { keyring } = options;
  const dryRun = options.dryRun ?? false;

  const rows = await systemDb
    .select()
    .from(organizationSigningCertificate)
    .orderBy(asc(organizationSigningCertificate.id));

  const reports: ReencryptRowReport[] = [];
  for (const row of rows) {
    const stored = {
      encryptedP12: row.encryptedP12,
      encryptedPassword: row.encryptedPassword,
      passwordIv: row.passwordIv,
      kekId: row.kekId,
      formatVersion: row.custodyFormatVersion,
    };
    const base = {
      id: row.id,
      organizationId: row.organizationId,
      unitId: row.unitId,
      serialNumber: row.serialNumber,
      from: row.kekId ?? "legacy",
      to: keyring.currentId,
    };

    if (!credentialNeedsRewrap(stored, keyring)) {
      reports.push({ ...base, outcome: "unchanged" });
      continue;
    }

    const binding = {
      organizationId: row.organizationId,
      unitId: row.unitId,
      serialNumber: row.serialNumber,
    };
    let sealed;
    try {
      const opened = openSigningCredential(stored, binding, keyring);
      sealed = sealSigningCredential(
        { p12: opened.p12, password: opened.password },
        binding,
        keyring,
      );
    } catch (error) {
      reports.push({
        ...base,
        outcome: "failed",
        error: errorMessage(error),
      });
      continue;
    }

    if (dryRun) {
      reports.push({ ...base, outcome: "rewrapped" });
      continue;
    }

    const written = await systemDb.transaction(async (tx) => {
      const updated = await tx
        .update(organizationSigningCertificate)
        .set({
          encryptedP12: sealed.encryptedP12,
          encryptedPassword: sealed.encryptedPassword,
          passwordIv: sealed.passwordIv,
          kekId: sealed.kekId,
          custodyFormatVersion: sealed.formatVersion,
        })
        .where(
          and(
            eq(organizationSigningCertificate.id, row.id),
            eq(
              organizationSigningCertificate.organizationId,
              row.organizationId,
            ),
            eq(organizationSigningCertificate.encryptedP12, row.encryptedP12),
            eq(
              organizationSigningCertificate.encryptedPassword,
              row.encryptedPassword,
            ),
          ),
        )
        .returning();
      if (updated.length === 0) return false;

      await writeComplianceAuditEvent(
        {
          organizationId: row.organizationId,
          unitId: row.unitId,
          action: "signing_credential.rewrapped",
          entityType: "organization_signing_certificate",
          entityId: String(row.id),
          changes: {
            before: {
              kekId: row.kekId,
              custodyFormatVersion: row.custodyFormatVersion,
            },
            after: {
              kekId: sealed.kekId,
              custodyFormatVersion: sealed.formatVersion,
            },
            serialNumber: row.serialNumber,
          },
          performedBy: null,
        },
        tx,
      );
      return true;
    });
    reports.push({ ...base, outcome: written ? "rewrapped" : "skipped" });
  }

  const count = (outcome: ReencryptOutcome) =>
    reports.filter((report) => report.outcome === outcome).length;
  return {
    dryRun,
    currentKekId: keyring.currentId,
    total: reports.length,
    rewrapped: count("rewrapped"),
    unchanged: count("unchanged"),
    skipped: count("skipped"),
    failed: count("failed"),
    rows: reports,
  };
}
