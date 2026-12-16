import {
  afterTransactionCommit,
  db,
  isInTransactionScope,
} from "@calibra-facil/db";
import {
  forOrg,
  setTransactionOrganization,
  type OrgDb,
} from "@calibra-facil/db/for-org";
import {
  accreditedScopeLineAuditLog,
  assetAuditLog,
  assetOotAuditLog,
  authorizedSignatoryAuditLog,
  calibrationRequestAuditLog,
  controlChartAuditLog,
  correctiveActionAuditLog,
  customerAuditLog,
  financialAuditLog,
  methodAuditLog,
  nonConformanceAuditLog,
  personnelCompetenceAuditLog,
  proficiencyTestAuditLog,
  referenceStandardAuditLog,
  serviceAuditLog,
  trainingRecordAuditLog,
  visitAuditLog,
} from "@calibra-facil/db/schema";
import {
  notificationJob,
  type BackgroundJobMessage,
  type NotificationPayloads,
  type NotificationType,
} from "@calibra-facil/schemas";
import { stageBackgroundJob } from "./background-job-outbox";
import { enqueueBackgroundJob } from "./background-jobs";
import type { OrgRawTransaction } from "./org-transaction";
import { reportServerError } from "./observability";

export type OrgActor = {
  userId: string;
  ipAddress: string | null;
  userAgent?: string | null;
};

export const SYSTEM_ACTOR: OrgActor = { userId: "system", ipAddress: null };

export type AuditEntry = {
  action: string;
  changes?: unknown;
  reason?: string | null;
};

type AfterCommitTask = () => unknown;

export type OrgContext = {
  readonly org: string;
  readonly actor: OrgActor;
  readonly o: OrgDb;
  readonly tx: OrgRawTransaction;
  audit(
    entity: AuditedEntity,
    entityId: number,
    entry: AuditEntry,
  ): Promise<void>;
  emit(message: BackgroundJobMessage): Promise<void>;
  notify<T extends NotificationType>(
    type: T,
    payload: NotificationPayloads[T],
  ): Promise<void>;
  afterCommit(task: AfterCommitTask): void;
};

type AuditWriter = (
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  entityId: number,
  entry: AuditEntry,
) => Promise<unknown>;

function common(ctx: Pick<OrgContext, "org" | "actor">, entry: AuditEntry) {
  return {
    organizationId: ctx.org,
    action: entry.action,
    changes: entry.changes ?? null,
    performedBy: ctx.actor.userId,
    ipAddress: ctx.actor.ipAddress,
  };
}

const AUDIT_WRITERS = {
  customer: (ctx, id, entry) =>
    ctx.o.insert(customerAuditLog).values({
      ...common(ctx, entry),
      customerId: id,
      reason: entry.reason ?? null,
    }),
  asset: (ctx, id, entry) =>
    ctx.o.insert(assetAuditLog).values({
      ...common(ctx, entry),
      assetId: id,
      reason: entry.reason ?? null,
    }),
  assetOotEvent: (ctx, id, entry) =>
    ctx.o.insert(assetOotAuditLog).values({
      ...common(ctx, entry),
      eventId: id,
      userAgent: ctx.actor.userAgent ?? null,
    }),
  method: (ctx, id, entry) =>
    ctx.o.insert(methodAuditLog).values({
      ...common(ctx, entry),
      methodId: id,
      reason: entry.reason ?? null,
    }),
  service: (ctx, id, entry) =>
    ctx.o.insert(serviceAuditLog).values({
      ...common(ctx, entry),
      serviceId: id,
      reason: entry.reason ?? null,
    }),
  referenceStandard: (ctx, id, entry) =>
    ctx.o.insert(referenceStandardAuditLog).values({
      ...common(ctx, entry),
      standardId: id,
      reason: entry.reason ?? null,
    }),
  calibrationRequest: (ctx, id, entry) =>
    ctx.o.insert(calibrationRequestAuditLog).values({
      ...common(ctx, entry),
      requestId: id,
      reason: entry.reason ?? null,
    }),
  correctiveAction: (ctx, id, entry) =>
    ctx.o.insert(correctiveActionAuditLog).values({
      ...common(ctx, entry),
      capaId: id,
      reason: entry.reason ?? null,
    }),
  nonConformance: (ctx, id, entry) =>
    ctx.o.insert(nonConformanceAuditLog).values({
      ...common(ctx, entry),
      ncId: id,
      reason: entry.reason ?? null,
    }),
  proficiencyTest: (ctx, id, entry) =>
    ctx.o.insert(proficiencyTestAuditLog).values({
      ...common(ctx, entry),
      proficiencyTestId: id,
      reason: entry.reason ?? null,
    }),
  controlChart: (ctx, id, entry) =>
    ctx.o.insert(controlChartAuditLog).values({
      ...common(ctx, entry),
      controlChartId: id,
      reason: entry.reason ?? null,
    }),
  competence: (ctx, id, entry) =>
    ctx.o.insert(personnelCompetenceAuditLog).values({
      ...common(ctx, entry),
      competenceId: id,
      reason: entry.reason ?? null,
    }),
  trainingRecord: (ctx, id, entry) =>
    ctx.o.insert(trainingRecordAuditLog).values({
      ...common(ctx, entry),
      trainingRecordId: id,
      reason: entry.reason ?? null,
    }),
  authorizedSignatory: (ctx, id, entry) =>
    ctx.o.insert(authorizedSignatoryAuditLog).values({
      ...common(ctx, entry),
      signatoryId: id,
      reason: entry.reason ?? null,
    }),
  visit: (ctx, id, entry) =>
    ctx.o.insert(visitAuditLog).values({
      ...common(ctx, entry),
      visitId: id,
      userAgent: ctx.actor.userAgent ?? null,
      reason: entry.reason ?? null,
    }),
  accreditedScopeLine: (ctx, id, entry) =>
    ctx.o
      .insert(accreditedScopeLineAuditLog)
      .values({ ...common(ctx, entry), scopeLineId: id }),
  financialDocument: (ctx, id, entry) =>
    ctx.o.insert(financialAuditLog).values({
      organizationId: ctx.org,
      entityType: "document",
      entityId: String(id),
      action: entry.action,
      changes: entry.changes ?? null,
      performedBy: ctx.actor.userId,
      reason: entry.reason ?? null,
    }),
  financialCreditNote: (ctx, id, entry) =>
    ctx.o.insert(financialAuditLog).values({
      organizationId: ctx.org,
      entityType: "credit_note",
      entityId: String(id),
      action: entry.action,
      changes: entry.changes ?? null,
      performedBy: ctx.actor.userId,
      reason: entry.reason ?? null,
    }),
  financialReceipt: (ctx, id, entry) =>
    ctx.o.insert(financialAuditLog).values({
      organizationId: ctx.org,
      entityType: "receipt",
      entityId: String(id),
      action: entry.action,
      changes: entry.changes ?? null,
      performedBy: ctx.actor.userId,
      reason: entry.reason ?? null,
    }),
} satisfies Record<string, AuditWriter>;

export type AuditedEntity = keyof typeof AUDIT_WRITERS;

function auditOn(
  base: Pick<OrgContext, "o" | "org" | "actor">,
): OrgContext["audit"] {
  return async (entity, entityId, entry) => {
    await AUDIT_WRITERS[entity](base, entityId, entry);
  };
}

export async function withOrg<R>(
  org: string,
  actor: OrgActor,
  run: (ctx: OrgContext) => Promise<R>,
): Promise<R> {
  const deferred: AfterCommitTask[] = [];

  const result = await db.transaction(async (tx) => {
    await setTransactionOrganization(tx, org);
    const o = forOrg(tx, org);
    const emit = async (message: BackgroundJobMessage) => {
      if (await stageBackgroundJob(tx, message)) return;
      deferred.push(() => enqueueBackgroundJob(message));
    };
    const ctx: OrgContext = {
      org,
      actor,
      o,
      tx,
      audit: auditOn({ o, org, actor }),
      emit,
      notify: (type, payload) => emit(notificationJob(type, payload)),
      afterCommit: (task) => {
        deferred.push(task);
      },
    };
    return run(ctx);
  });

  for (const task of deferred) {
    if (isInTransactionScope()) afterTransactionCommit(() => runLogged(task));
    else await runLogged(task);
  }
  return result;
}

async function runLogged(task: AfterCommitTask): Promise<void> {
  try {
    await task();
  } catch (error) {
    reportServerError(error, {
      surface: "with-org",
      tags: { step: "after-commit" },
    });
  }
}
