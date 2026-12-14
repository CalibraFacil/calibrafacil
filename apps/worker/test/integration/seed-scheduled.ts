import { db } from "@calibra-facil/db";
import {
  user,
  member,
  organization,
  organizationUnit,
  personnelCompetence,
  referenceStandard,
  scheduledNotification,
  asset,
  assetType,
  customer,
} from "@calibra-facil/db/schema";
import type {
  AssetStatus,
  CompetenceStatus,
  MetrologyRegime,
  NotificationType,
  ScheduledNotificationEntityType,
} from "@calibra-facil/db/schema";
import { withStatusRepair } from "./state-fixtures";

const EPOCH = new Date("2026-01-01T00:00:00.000Z");

export function daysFromNow(days: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export type SeededScheduledOrg = {
  orgId: string;
  ownerUserId: string;
  unitId: number;
};

export async function seedScheduledOrg(params?: {
  orgId?: string;
  userId?: string;
}): Promise<SeededScheduledOrg> {
  const orgId = params?.orgId ?? "org-1";
  const ownerUserId = params?.userId ?? `user-${orgId}`;

  await db.insert(user).values({
    id: ownerUserId,
    name: `Owner ${ownerUserId}`,
    email: `${ownerUserId}@lab.test`,
  });

  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: orgId,
      name: `Lab ${orgId}`,
      slug: orgId,
      createdAt: EPOCH,
      type: "LAB",
      status: "ACTIVE",
    }),
  );

  const [unit] = await withStatusRepair((tx) =>
    tx
      .insert(organizationUnit)
      .values({
        organizationId: orgId,
        name: "Matriz",
        slug: "matriz",
        status: "ACTIVE",
        isDefault: true,
        createdBy: ownerUserId,
      })
      .returning(),
  );

  if (!unit) throw new Error("seedScheduledOrg: failed to create default unit");
  return { orgId, ownerUserId, unitId: unit.id };
}

export async function seedUser(params: {
  userId: string;
  name?: string;
}): Promise<{ userId: string }> {
  await db.insert(user).values({
    id: params.userId,
    name: params.name ?? `User ${params.userId}`,
    email: `${params.userId}@lab.test`,
  });
  return { userId: params.userId };
}

export async function seedMember(params: {
  memberId: string;
  organizationId: string;
  userId: string;
  role?: string;
}): Promise<{ memberId: string }> {
  await db.insert(member).values({
    id: params.memberId,
    organizationId: params.organizationId,
    userId: params.userId,
    role: params.role ?? "member",
    createdAt: EPOCH,
  });
  return { memberId: params.memberId };
}

export async function seedCompetence(params: {
  organizationId: string;
  userId: string;
  scopeDescription?: string;
  status?: CompetenceStatus;
  expiresAt?: Date | null;
  deletedAt?: Date | null;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(personnelCompetence)
      .values({
        organizationId: params.organizationId,
        userId: params.userId,
        scopeDescription: params.scopeDescription ?? "Calibração de massa",
        status: params.status ?? "ACTIVE",
        expiresAt:
          params.expiresAt === undefined ? daysFromNow(-3) : params.expiresAt,
        deletedAt: params.deletedAt ?? null,
        requestedBy: params.userId,
        createdBy: params.userId,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!row) throw new Error("seedCompetence: insert failed");
  return row.id;
}

export async function seedReferenceStandard(params: {
  organizationId: string;
  unitId: number;
  createdBy: string;
  name?: string;
  serialNumber?: string;
  certificateNumber?: string;
  nextCalibrationDate?: Date;
  status?: "ACTIVE" | "INACTIVE";
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(referenceStandard)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        name: params.name ?? "Conjunto de Pesos E2",
        serialNumber: params.serialNumber ?? "SN-STD-1",
        certificateNumber: params.certificateNumber ?? "CERT-STD-1",
        calibrationDate: daysFromNow(-400),
        nextCalibrationDate: params.nextCalibrationDate ?? daysFromNow(-5),
        status: params.status ?? "ACTIVE",
        createdBy: params.createdBy,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!row) throw new Error("seedReferenceStandard: insert failed");
  return row.id;
}

export type SeededScheduledAsset = {
  assetId: number;
  customerId: number;
  assetTypeId: number;
};

export async function seedScheduledAsset(params: {
  organizationId: string;
  unitId: number;
  tag: string;
  customerName?: string;
  name?: string;
  serialNumber?: string;
  status?: AssetStatus;
  metrologyRegime?: MetrologyRegime;
  nextLegalVerificationDate?: Date | null;
  nextCalibrationDate?: Date | null;
  regulatedInterval?: Record<string, unknown> | null;
}): Promise<SeededScheduledAsset> {
  const [cust] = await db
    .insert(customer)
    .values({
      name: params.customerName ?? `Cliente ${params.tag}`,
      authOrganizationId: params.organizationId,
      labOrganizationId: params.organizationId,
      createdAt: EPOCH,
    })
    .returning();
  if (!cust) throw new Error("seedScheduledAsset: customer insert failed");

  const [type] = await db
    .insert(assetType)
    .values({
      name: "Balança Digital",
      slug: `tipo-${params.tag.toLowerCase()}`,
      definition: [],
      createdAt: EPOCH,
    })
    .returning();
  if (!type) throw new Error("seedScheduledAsset: asset_type insert failed");

  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: cust.id,
        labOrganizationId: params.organizationId,
        assetTypeId: type.id,
        name: params.name ?? "Balança de Bancada",
        serialNumber: params.serialNumber ?? `SN-${params.tag}`,
        tag: params.tag,
        status: params.status ?? "ACTIVE",
        metrologyRegime: params.metrologyRegime ?? "INDUSTRIAL",
        nextLegalVerificationDate: params.nextLegalVerificationDate ?? null,
        nextCalibrationDate: params.nextCalibrationDate ?? null,
        regulatedInterval: params.regulatedInterval ?? null,
        createdAt: EPOCH,
      })
      .returning(),
  );
  if (!row) throw new Error("seedScheduledAsset: asset insert failed");

  return { assetId: row.id, customerId: cust.id, assetTypeId: type.id };
}

export async function seedScheduledNotification(params: {
  organizationId: string;
  type: NotificationType;
  entityType: ScheduledNotificationEntityType;
  entityId: number;
  leadTimeDays: number;
  scheduledFor?: Date;
  sentAt?: Date | null;
}): Promise<void> {
  await db.insert(scheduledNotification).values({
    organizationId: params.organizationId,
    type: params.type,
    entityType: params.entityType,
    entityId: params.entityId,
    leadTimeDays: params.leadTimeDays,
    scheduledFor: params.scheduledFor ?? daysFromNow(0),
    sentAt: params.sentAt === undefined ? new Date() : params.sentAt,
  });
}
