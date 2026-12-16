import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  accreditedScopeLine,
  organizationSigningCertificate,
} from "@calibra-facil/db/schema";
import { processScheduledNotifications } from "@calibra-facil/jobs-core/scheduled";
import { db, truncateAll } from "../test/integration/db";
import {
  daysFromNow,
  seedCompetence,
  seedMember,
  seedReferenceStandard,
  seedScheduledAsset,
  seedScheduledNotification,
  seedScheduledOrg,
  seedUser,
} from "../test/integration/seed-scheduled";

function buildEnv() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "[worker-int] scheduled spec ran before setup.ts set DATABASE_URL",
    );
  }
  return { DATABASE_URL: databaseUrl };
}

function toRows(result: unknown): unknown[] {
  return Array.isArray(result) ? result : [];
}

function field(row: unknown, key: string): unknown {
  return row && typeof row === "object" && key in row
    ? Reflect.get(row, key)
    : undefined;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value);
}

async function competenceStatus(competenceId: number): Promise<string> {
  const result = await db.execute(
    sql`SELECT status FROM personnel_competence WHERE id = ${competenceId}`,
  );
  const row = toRows(result)[0];
  return asString(field(row, "status"));
}

async function competenceExpireAuditRows(competenceId: number) {
  const result = await db.execute(
    sql`SELECT action, changes, performed_by
        FROM personnel_competence_audit_log
        WHERE competence_id = ${competenceId} AND action = 'expire'
        ORDER BY id`,
  );
  return toRows(result).map((row) => ({
    action: asString(field(row, "action")),
    changes: field(row, "changes"),
    performed_by: asString(field(row, "performed_by")),
  }));
}

async function scheduledNotificationRows(filters?: {
  type?: string;
  entityType?: string;
  entityId?: number;
}) {
  const result = await db.execute(
    sql`SELECT organization_id, type, entity_type, entity_id, lead_time_days, sent_at
        FROM scheduled_notification
        ORDER BY entity_type, entity_id, type`,
  );
  return toRows(result)
    .map((row) => ({
      organization_id: asString(field(row, "organization_id")),
      type: asString(field(row, "type")),
      entity_type: asString(field(row, "entity_type")),
      entity_id: asNumber(field(row, "entity_id")),
      lead_time_days: asNumber(field(row, "lead_time_days")),
      sent_at: field(row, "sent_at"),
    }))
    .filter((row) => {
      if (filters?.type && row.type !== filters.type) return false;
      if (filters?.entityType && row.entity_type !== filters.entityType)
        return false;
      if (filters?.entityId !== undefined && row.entity_id !== filters.entityId)
        return false;
      return true;
    });
}

async function legalVerificationContents(assetId: number): Promise<unknown[]> {
  const result = await db.execute(
    sql`SELECT content
        FROM notification
        WHERE type = 'ASSET_DUE_FOR_LEGAL_VERIFICATION'
          AND (related_entity->>'entityId')::int = ${assetId}
        ORDER BY id`,
  );
  return toRows(result).map((row) => field(row, "content"));
}

beforeEach(async () => {
  await truncateAll();
});

describe("processScheduledNotifications (worker real-DB integration)", () => {
  it("REQ-WSN-001 competence auto-expire: ACTIVE+past-expiry -> EXPIRED + 'expire' audit row; 2nd run idempotent", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    await seedUser({ userId: "tech-1", name: "Técnico Um" });
    await seedUser({ userId: "tech-2", name: "Técnico Dois" });
    const competenceId = await seedCompetence({
      organizationId: org.orgId,
      userId: "tech-1",
      status: "ACTIVE",
      expiresAt: daysFromNow(-3),
    });

    const suspendedId = await seedCompetence({
      organizationId: org.orgId,
      userId: "tech-2",
      scopeDescription: "Calibração de pressão",
      status: "SUSPENDED",
      expiresAt: daysFromNow(-10),
    });

    const first = await processScheduledNotifications(buildEnv());
    expect(first.competencesExpiredProcessed).toBe(1);

    expect(await competenceStatus(competenceId)).toBe("EXPIRED");
    const audit = await competenceExpireAuditRows(competenceId);
    expect(audit).toHaveLength(1);
    expect(audit[0]?.performed_by).toBe("system");

    expect(await competenceStatus(suspendedId)).toBe("SUSPENDED");
    expect(await competenceExpireAuditRows(suspendedId)).toHaveLength(0);

    const second = await processScheduledNotifications(buildEnv());
    expect(second.competencesExpiredProcessed).toBe(0);
    expect(await competenceStatus(competenceId)).toBe("EXPIRED");
    expect(await competenceExpireAuditRows(competenceId)).toHaveLength(1);
  });

  it("REQ-WSN-002 dedupe: two sweeps yield exactly one scheduled_notification per (type, entity); pre-seeded sent_at suppresses", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });

    const expiredStdId = await seedReferenceStandard({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.ownerUserId,
      serialNumber: "SN-EXPIRED",
      certificateNumber: "CERT-EXPIRED",
      nextCalibrationDate: daysFromNow(-5),
    });

    const first = await processScheduledNotifications(buildEnv());
    expect(first.standardsExpiredProcessed).toBe(1);
    expect(
      await scheduledNotificationRows({
        type: "STANDARD_EXPIRED",
        entityType: "standard",
        entityId: expiredStdId,
      }),
    ).toHaveLength(1);

    const second = await processScheduledNotifications(buildEnv());
    expect(second.standardsExpiredProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "STANDARD_EXPIRED",
        entityType: "standard",
        entityId: expiredStdId,
      }),
    ).toHaveLength(1);

    const preNotifiedStdId = await seedReferenceStandard({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.ownerUserId,
      serialNumber: "SN-PRENOTIFIED",
      certificateNumber: "CERT-PRENOTIFIED",
      nextCalibrationDate: daysFromNow(-5),
    });
    await seedScheduledNotification({
      organizationId: org.orgId,
      type: "STANDARD_EXPIRED",
      entityType: "standard",
      entityId: preNotifiedStdId,
      leadTimeDays: 0,
      sentAt: new Date(),
    });

    const third = await processScheduledNotifications(buildEnv());
    expect(third.standardsExpiredProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "STANDARD_EXPIRED",
        entityType: "standard",
        entityId: preNotifiedStdId,
      }),
    ).toHaveLength(1);
  });

  it("REQ-WSN-003 multi-tenant: each scheduled_notification is tagged to its own organization_id", async () => {
    const orgA = await seedScheduledOrg({ orgId: "org-a", userId: "owner-a" });
    const orgB = await seedScheduledOrg({ orgId: "org-b", userId: "owner-b" });

    const stdA = await seedReferenceStandard({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      createdBy: orgA.ownerUserId,
      serialNumber: "SN-A",
      certificateNumber: "CERT-A",
      nextCalibrationDate: daysFromNow(-5),
    });
    const stdB = await seedReferenceStandard({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      createdBy: orgB.ownerUserId,
      serialNumber: "SN-B",
      certificateNumber: "CERT-B",
      nextCalibrationDate: daysFromNow(-5),
    });

    const result = await processScheduledNotifications(buildEnv());
    expect(result.standardsExpiredProcessed).toBe(2);

    const rowsA = await scheduledNotificationRows({
      entityType: "standard",
      entityId: stdA,
    });
    const rowsB = await scheduledNotificationRows({
      entityType: "standard",
      entityId: stdB,
    });
    expect(rowsA).toHaveLength(1);
    expect(rowsB).toHaveLength(1);
    expect(rowsA[0]?.organization_id).toBe(orgA.orgId);
    expect(rowsB[0]?.organization_id).toBe(orgB.orgId);
  });

  it("happy-path: a clean multi-entity sweep records the expected rows + processed counts", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    await seedUser({ userId: "tech-1", name: "Técnico Um" });

    const competenceId = await seedCompetence({
      organizationId: org.orgId,
      userId: "tech-1",
      status: "ACTIVE",
      expiresAt: daysFromNow(-2),
    });
    const expiredStdId = await seedReferenceStandard({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.ownerUserId,
      serialNumber: "SN-EXP",
      certificateNumber: "CERT-EXP",
      nextCalibrationDate: daysFromNow(-5),
    });
    const expiringStdId = await seedReferenceStandard({
      organizationId: org.orgId,
      unitId: org.unitId,
      createdBy: org.ownerUserId,
      serialNumber: "SN-SOON",
      certificateNumber: "CERT-SOON",
      nextCalibrationDate: daysFromNow(15),
    });

    const result = await processScheduledNotifications(buildEnv());

    expect(result.competencesExpiredProcessed).toBe(1);
    expect(result.standardsExpiredProcessed).toBe(1);
    expect(result.standardsProcessed).toBe(1);
    expect(result.assetsProcessed).toBe(0);
    expect(result.jobsProcessed).toBe(0);
    expect(result.visitsProcessed).toBe(0);

    expect(
      await scheduledNotificationRows({
        type: "COMPETENCE_EXPIRED",
        entityType: "competence",
        entityId: competenceId,
      }),
    ).toHaveLength(1);
    expect(
      await scheduledNotificationRows({
        type: "STANDARD_EXPIRED",
        entityType: "standard",
        entityId: expiredStdId,
      }),
    ).toHaveLength(1);
    expect(
      await scheduledNotificationRows({
        type: "STANDARD_EXPIRING",
        entityType: "standard",
        entityId: expiringStdId,
      }),
    ).toHaveLength(1);

    expect(await competenceStatus(competenceId)).toBe("EXPIRED");
  });
});

describe("processScheduledNotifications — one transaction per sweep page (REQ-WSN-004)", () => {
  async function scalar(query: ReturnType<typeof sql>) {
    const rows = toRows(await db.execute(query));
    return asNumber(field(rows[0], "n"));
  }

  it("REQ-WSN-004: 101 assets due in two pages are recorded in two transactions (one per page), with their notifications, and a rerun adds nothing", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    await seedMember({
      memberId: "member-owner-1",
      organizationId: org.orgId,
      userId: org.ownerUserId,
      role: "owner",
    });
    for (let index = 0; index < 101; index += 1) {
      await seedScheduledAsset({
        organizationId: org.orgId,
        unitId: org.unitId,
        tag: `TAG-${String(index).padStart(3, "0")}`,
        nextCalibrationDate: daysFromNow(3),
      });
    }

    const first = await processScheduledNotifications(buildEnv());
    expect(first.assetsProcessed).toBe(101);
    expect(
      await scheduledNotificationRows({ type: "ASSET_DUE_FOR_RECALIBRATION" }),
    ).toHaveLength(101);
    expect(
      await scalar(
        sql`SELECT count(DISTINCT sent_at)::int AS n FROM scheduled_notification WHERE type = 'ASSET_DUE_FOR_RECALIBRATION'`,
      ),
    ).toBe(2);
    const notifications = toRows(
      await db.execute(
        sql`SELECT count(*)::int AS total, count(DISTINCT created_at)::int AS n
              FROM notification
             WHERE type = 'ASSET_DUE_FOR_RECALIBRATION' AND recipient_user_id = ${org.ownerUserId}`,
      ),
    )[0];
    expect(asNumber(field(notifications, "total"))).toBe(101);
    expect(asNumber(field(notifications, "n"))).toBe(2);

    const second = await processScheduledNotifications(buildEnv());
    expect(second.assetsProcessed).toBe(0);
    expect(
      await scalar(
        sql`SELECT count(*)::int AS n FROM notification WHERE type = 'ASSET_DUE_FOR_RECALIBRATION'`,
      ),
    ).toBe(101);
  }, 240_000);
});

describe("processScheduledNotifications — legal-verification recall (REQ-LVRECALL)", () => {
  const fixedInterval = {
    kind: "fixed_months",
    valueMonths: 12,
    anchor: "last_verification",
    regulationReference: "Portaria Inmetro nº 157/2022",
    operationalizedByDelegate: false,
  };

  it("REQ-LVRECALL-001/002 LEGAL asset within the 30-day window → 1 reminder + exactly one deduped scheduled_notification (lead_time_days=30)", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    const { assetId } = await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "BAL-LEGAL-1",
      metrologyRegime: "LEGAL",
      nextLegalVerificationDate: daysFromNow(20),
      regulatedInterval: fixedInterval,
    });

    const result = await processScheduledNotifications(buildEnv());
    expect(result.legalVerificationsProcessed).toBe(1);

    const rows = await scheduledNotificationRows({
      type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
      entityType: "asset",
      entityId: assetId,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.lead_time_days).toBe(30);
    expect(rows[0]?.organization_id).toBe(org.orgId);
    expect(rows[0]?.sent_at).not.toBeNull();
  });

  it("REQ-LVRECALL-003 non-LEGAL regime OR null next_legal_verification_date → NO legal-verification reminder", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "IND-1",
      metrologyRegime: "INDUSTRIAL",
      nextLegalVerificationDate: daysFromNow(10),
    });
    await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "LEG-NULL",
      metrologyRegime: "LEGAL",
      nextLegalVerificationDate: null,
    });
    await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "UNK-1",
      metrologyRegime: "UNKNOWN",
      nextLegalVerificationDate: daysFromNow(10),
    });

    const result = await processScheduledNotifications(buildEnv());
    expect(result.legalVerificationsProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
      }),
    ).toHaveLength(0);
  });

  it("REQ-LVRECALL-004 LEGAL asset also due for recalibration → BOTH distinct reminders, neither suppresses the other", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    const { assetId } = await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "DUAL-1",
      metrologyRegime: "LEGAL",
      nextCalibrationDate: daysFromNow(5),
      nextLegalVerificationDate: daysFromNow(20),
      regulatedInterval: fixedInterval,
    });

    const result = await processScheduledNotifications(buildEnv());
    expect(result.assetsProcessed).toBe(1);
    expect(result.legalVerificationsProcessed).toBe(1);

    const recal = await scheduledNotificationRows({
      type: "ASSET_DUE_FOR_RECALIBRATION",
      entityType: "asset",
      entityId: assetId,
    });
    const legal = await scheduledNotificationRows({
      type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
      entityType: "asset",
      entityId: assetId,
    });
    expect(recal).toHaveLength(1);
    expect(legal).toHaveLength(1);
    expect(recal[0]?.lead_time_days).toBe(7);
    expect(legal[0]?.lead_time_days).toBe(30);
    expect(recal[0]?.type).toBe("ASSET_DUE_FOR_RECALIBRATION");
    expect(legal[0]?.type).toBe("ASSET_DUE_FOR_LEGAL_VERIFICATION");
    expect(recal[0]?.type).not.toBe(legal[0]?.type);
  });

  it("REQ-LVRECALL-005 second sweep within the dedup window with no state change → no duplicate (idempotent)", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    const { assetId } = await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "IDEMPOTENT-1",
      metrologyRegime: "LEGAL",
      nextLegalVerificationDate: daysFromNow(20),
      regulatedInterval: fixedInterval,
    });

    const first = await processScheduledNotifications(buildEnv());
    expect(first.legalVerificationsProcessed).toBe(1);
    expect(
      await scheduledNotificationRows({
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        entityType: "asset",
        entityId: assetId,
      }),
    ).toHaveLength(1);

    const second = await processScheduledNotifications(buildEnv());
    expect(second.legalVerificationsProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "ASSET_DUE_FOR_LEGAL_VERIFICATION",
        entityType: "asset",
        entityId: assetId,
      }),
    ).toHaveLength(1);
  });

  it("REQ-LVRECALL-006 operationalizedByDelegate=true → in-app reminder copy is indicative (Ipem), not a hard deadline", async () => {
    const org = await seedScheduledOrg({ orgId: "org-1", userId: "owner-1" });
    await seedMember({
      memberId: "m-admin-1",
      organizationId: org.orgId,
      userId: org.ownerUserId,
      role: "admin",
    });
    const { assetId } = await seedScheduledAsset({
      organizationId: org.orgId,
      unitId: org.unitId,
      tag: "DELEG-1",
      metrologyRegime: "LEGAL",
      nextLegalVerificationDate: daysFromNow(20),
      regulatedInterval: {
        kind: "fixed_months",
        valueMonths: 12,
        anchor: "calendar_year",
        regulationReference: "Portaria Inmetro nº 157/2022",
        operationalizedByDelegate: true,
      },
    });

    const result = await processScheduledNotifications(buildEnv());
    expect(result.legalVerificationsProcessed).toBe(1);

    const contents = await legalVerificationContents(assetId);
    expect(contents).toHaveLength(1);
    expect(contents[0]).toMatchObject({
      key: "asset.legal_verification_due",
      operationalizedByDelegate: true,
      regulationReference: "Portaria Inmetro nº 157/2022",
    });
  });
});

describe("processScheduledNotifications — accredited-scope line expiry (REQ-CMC-020..022)", () => {
  async function seedScopeLine(params: {
    organizationId: string;
    unitId: number;
    validUntil: Date | null;
  }): Promise<number> {
    const [row] = await db
      .insert(accreditedScopeLine)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        quantityKind: "mass",
        rangeMin: 0,
        rangeMax: 500,
        rangeUnit: "g",
        cmcType: "fixed",
        cmcA: 0.01,
        cmcUnit: "g",
        validUntil: params.validUntil,
      })
      .returning();
    if (!row) throw new Error("seedScopeLine: insert failed");
    return row.id;
  }

  it("REQ-CMC-020: line expiring in 20 days → one ACCREDITED_SCOPE_LINE_EXPIRING row (lead 30); 2nd sweep idempotent", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-cmc-exp",
      userId: "owner-cmc-exp",
    });
    const lineId = await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      validUntil: daysFromNow(20),
    });

    const first = await processScheduledNotifications(buildEnv());
    expect(first.scopeLinesProcessed).toBe(1);

    const rows = await scheduledNotificationRows({
      type: "ACCREDITED_SCOPE_LINE_EXPIRING",
      entityType: "accredited_scope_line",
      entityId: lineId,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      organization_id: org.orgId,
      lead_time_days: 30,
    });

    const second = await processScheduledNotifications(buildEnv());
    expect(second.scopeLinesProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "ACCREDITED_SCOPE_LINE_EXPIRING",
        entityType: "accredited_scope_line",
        entityId: lineId,
      }),
    ).toHaveLength(1);
  });

  it("REQ-CMC-021: null valid_until or expiry beyond 30 days → no reminder", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-cmc-quiet",
      userId: "owner-cmc-quiet",
    });
    await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      validUntil: null,
    });
    await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      validUntil: daysFromNow(90),
    });

    const counts = await processScheduledNotifications(buildEnv());
    expect(counts.scopeLinesProcessed).toBe(0);
    expect(
      await scheduledNotificationRows({
        type: "ACCREDITED_SCOPE_LINE_EXPIRING",
      }),
    ).toHaveLength(0);
  });

  it("REQ-CMC-022: with an admin member, the in-app alert names the line and links the scope settings", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-cmc-copy",
      userId: "owner-cmc-copy",
    });
    await seedMember({
      memberId: "member-cmc-copy",
      organizationId: org.orgId,
      userId: org.ownerUserId,
      role: "admin",
    });
    await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      validUntil: daysFromNow(5),
    });

    await processScheduledNotifications(buildEnv());

    const result = await db.execute(
      sql`SELECT content, action_url, priority
          FROM notification
          WHERE type = 'ACCREDITED_SCOPE_LINE_EXPIRING'`,
    );
    const rows = toRows(result);
    expect(rows).toHaveLength(1);
    expect(field(rows[0], "content")).toMatchObject({
      key: "accredited_scope_line.expiring",
      quantityKind: "mass",
      rangeMin: 0,
      rangeMax: 500,
      rangeUnit: "g",
    });
    expect(asString(field(rows[0], "action_url"))).toBe(
      "/dashboard/settings/accredited-scope",
    );
    expect(asString(field(rows[0], "priority"))).toBe("HIGH");
  });

  it("REQ-CMC-023: renewing the vigência in place re-arms the reminder windows", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-cmc-renew",
      userId: "owner-cmc-renew",
    });
    const lineId = await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      validUntil: daysFromNow(20),
    });

    const first = await processScheduledNotifications(buildEnv());
    expect(first.scopeLinesProcessed).toBe(1);

    await db
      .update(accreditedScopeLine)
      .set({ validUntil: daysFromNow(10) })
      .where(eq(accreditedScopeLine.id, lineId));

    const second = await processScheduledNotifications(buildEnv());
    expect(second.scopeLinesProcessed).toBe(1);
    const rows = await scheduledNotificationRows({
      type: "ACCREDITED_SCOPE_LINE_EXPIRING",
      entityType: "accredited_scope_line",
      entityId: lineId,
    });
    expect(rows.map((row) => row.lead_time_days).sort((a, b) => a - b)).toEqual(
      [15, 30],
    );
  });
});

describe("processScheduledNotifications — signing-certificate expiry", () => {
  async function seedCertificate(params: {
    organizationId: string;
    unitId: number;
    userId: string;
    validUntil: Date;
  }): Promise<number> {
    const [row] = await db
      .insert(organizationSigningCertificate)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        name: "A1 da unidade",
        serialNumber: "SERIAL-1",
        issuerCn: "AC Teste",
        subjectCn: "Lab Teste",
        validFrom: daysFromNow(-300),
        validUntil: params.validUntil,
        encryptedP12: "enc",
        encryptedPassword: "enc",
        passwordIv: "iv",
        kekId: "k1",
        isActive: true,
        isDefault: true,
        createdBy: params.userId,
      })
      .returning();
    if (!row) throw new Error("seedCertificate: insert failed");
    return row.id;
  }

  async function adminAlerts(): Promise<number> {
    const result = await db.execute(
      sql`SELECT count(*)::int AS n FROM notification
          WHERE type = 'SIGNING_CERTIFICATE_EXPIRING'`,
    );
    return asNumber(field(toRows(result)[0], "n"));
  }

  async function leadDays(certificateId: number): Promise<number[]> {
    const rows = await scheduledNotificationRows({
      type: "SIGNING_CERTIFICATE_EXPIRING",
      entityType: "signing_certificate",
      entityId: certificateId,
    });
    return rows.map((row) => row.lead_time_days).sort((a, b) => b - a);
  }

  it("REQ-P08-010 [HIGH RISK]: the lab's admins are alerted once per threshold (30, 14, 7) and a re-run never repeats one", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-sign-exp",
      userId: "owner-sign-exp",
    });
    await seedMember({
      memberId: "member-sign-exp",
      organizationId: org.orgId,
      userId: org.ownerUserId,
      role: "admin",
    });
    const certificateId = await seedCertificate({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.ownerUserId,
      validUntil: daysFromNow(25),
    });
    const setValidity = (days: number) =>
      db
        .update(organizationSigningCertificate)
        .set({ validUntil: daysFromNow(days) })
        .where(eq(organizationSigningCertificate.id, certificateId));

    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(1);
    expect(await leadDays(certificateId)).toEqual([30]);
    expect(await adminAlerts()).toBe(1);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(0);
    expect(await adminAlerts()).toBe(1);

    await setValidity(15);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(0);
    expect(await leadDays(certificateId)).toEqual([30]);

    await setValidity(14);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(1);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(0);
    expect(await leadDays(certificateId)).toEqual([30, 14]);
    expect(await adminAlerts()).toBe(2);

    await setValidity(7);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(1);
    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(0);
    expect(await leadDays(certificateId)).toEqual([30, 14, 7]);
    expect(await adminAlerts()).toBe(3);
  });

  it("REQ-P08-011: a certificate more than 30 days from expiry, or already expired, raises no warning", async () => {
    const org = await seedScheduledOrg({
      orgId: "org-sign-far",
      userId: "owner-sign-far",
    });
    const far = await seedCertificate({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.ownerUserId,
      validUntil: daysFromNow(90),
    });
    const expired = await seedCertificate({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.ownerUserId,
      validUntil: daysFromNow(-3),
    });

    expect(
      (await processScheduledNotifications(buildEnv())).signingCertsProcessed,
    ).toBe(0);
    expect(await leadDays(far)).toEqual([]);
    expect(await leadDays(expired)).toEqual([]);
  });
});
