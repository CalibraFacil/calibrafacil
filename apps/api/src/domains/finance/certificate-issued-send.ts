import { systemDb } from "@calibra-facil/db";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  automaticSendAuditLog,
  automaticSendOpenOrder,
  automaticSendRule,
  calibrationJob,
  issuedCertificateStatusEvent,
  serviceOrder,
  serviceOrderCertificateLink,
} from "@calibra-facil/db/schema";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import {
  AUTOMATIC_SEND_NON_FINAL_OUTCOMES,
  type AutomaticSendMilestone,
  type AutomaticSendOutcome,
  SERVICE_ORDER_BILLABLE_STATUSES,
  SERVICE_ORDER_NON_BILLABLE_CLOSING_REASONS,
} from "@calibra-facil/shared";
import {
  CERTIFICATE_ISSUED_JOB_STATUSES,
  type JobStatus,
} from "@calibra-facil/schemas";
import {
  and,
  asc,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lte,
  ne,
  notExists,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { alias, type AnyPgColumn } from "drizzle-orm/pg-core";
import { isTransientDatabaseError } from "../../lib/db-errors";
import { orgDb } from "../../lib/org-db";
import { reportServerError } from "../../lib/observability";
import { log } from "../../lib/logger";
import {
  persistAudit,
  triggerAutomaticSendForMilestone,
} from "./automatic-send";
import {
  automaticSendInputFingerprint,
  closeAutomaticSendOpenOrder,
  loadOpenPairJobIds,
  recordAutomaticSendEvaluation,
  settleOpenAutomaticSends,
  touchAutomaticSendOpenOrder,
} from "./automatic-send-open-order";
import {
  sendServiceOrdersToFinance,
  type SendServiceOrderResult,
} from "./finance";
import type { IntegrationsEnv } from "./integrations/integrations-env";
import { loadServiceOrdersOfJob } from "./job-billing-ownership";

const MILESTONE: AutomaticSendMilestone = "certificate_approved";

export type IssuedCertificateOrderSend = (params: {
  organizationId: string;
  serviceOrderId: number;
  unitId: number;
  actorUserId: string;
}) => Promise<SendServiceOrderResult>;

export function issuedCertificateFinanceSend(
  env: IntegrationsEnv,
): IssuedCertificateOrderSend {
  return async (params) => {
    const [result] = await sendServiceOrdersToFinance({
      organizationId: params.organizationId,
      serviceOrderIds: [params.serviceOrderId],
      actorUserId: params.actorUserId,
      scope: {
        selectedUnitScope: "unit",
        activeUnitId: params.unitId,
        accessibleUnitIds: [params.unitId],
      },
      env,
      automatic: true,
    });
    return (
      result ?? {
        serviceOrderId: params.serviceOrderId,
        ok: false,
        billingDocumentId: null,
        error: "no_result",
      }
    );
  };
}

export function automaticSendOutcomeOf(
  result: SendServiceOrderResult,
): AutomaticSendOutcome {
  if (result.ok) {
    if (result.exportStatus === "not_configured") {
      return "sent_without_integration";
    }
    if (result.exportStatus === "failed") return "sent_export_failed";
    return "sent";
  }
  if (result.alreadyBilled) return "skipped_already_sent";
  switch (result.deferred) {
    case "order_not_ready":
      return "deferred_order_not_ready";
    case "calibrations_pending":
      return "deferred_calibrations_pending";
    case "review_needed":
      return "skipped_review_needed";
    case "blocked":
      return "deferred_blocked";
    case "retry":
      return "deferred_retry";
    case undefined:
      return "failed";
  }
}

function labAutomatesMilestone(o: OrgDb, organizationId: string) {
  return o
    .select({ id: automaticSendRule.id })
    .from(automaticSendRule)
    .where(
      and(
        eq(automaticSendRule.organizationId, organizationId),
        eq(automaticSendRule.milestone, MILESTONE),
        isNull(automaticSendRule.archivedAt),
      ),
    )
    .limit(1);
}

type IssuedCalibrationOrders = {
  orders: { serviceOrderId: number; unitId: number }[];
};

async function loadOrdersToEvaluate(
  o: OrgDb,
  organizationId: string,
  jobId: number,
): Promise<IssuedCalibrationOrders> {
  const [issued] = await o
    .select({ id: issuedCertificateStatusEvent.id })
    .from(issuedCertificateStatusEvent)
    .innerJoin(
      calibrationJob,
      eq(calibrationJob.id, issuedCertificateStatusEvent.jobId),
    )
    .where(
      and(
        eq(issuedCertificateStatusEvent.organizationId, organizationId),
        eq(issuedCertificateStatusEvent.jobId, jobId),
        eq(issuedCertificateStatusEvent.event, "ISSUED"),
        isNull(calibrationJob.supersedesId),
      ),
    )
    .limit(1);
  if (!issued) return { orders: [] };
  const [rule] = await labAutomatesMilestone(o, organizationId);
  if (!rule) return { orders: [] };

  const orders = await loadServiceOrdersOfJob(o, organizationId, jobId);
  if (orders.length === 0) return { orders: [] };
  const evaluated = await o
    .select({ serviceOrderId: automaticSendAuditLog.serviceOrderId })
    .from(automaticSendAuditLog)
    .where(
      and(
        eq(automaticSendAuditLog.organizationId, organizationId),
        eq(automaticSendAuditLog.calibrationJobId, jobId),
        eq(automaticSendAuditLog.milestone, MILESTONE),
        notInArray(automaticSendAuditLog.outcome, [
          ...AUTOMATIC_SEND_NON_FINAL_OUTCOMES,
        ]),
      ),
    );
  const done = new Set(evaluated.map((row) => row.serviceOrderId));
  return {
    orders: orders
      .filter((order) => !done.has(order.serviceOrderId))
      .map((order) => ({
        serviceOrderId: order.serviceOrderId,
        unitId: order.unitId,
      })),
  };
}

type OrderEvaluation = {
  organizationId: string;
  serviceOrderId: number;
  unitId: number;
  actorUserId: string;
  triggerJobIds: number[];
  gate?: { inputFingerprint: string | null; lastFullEvaluationAt: Date };
};

const OPEN_ORDER_RECHECK_HOURS = 24;

async function evaluateIssuedOrder(
  evaluation: OrderEvaluation,
  options: { send: IssuedCertificateOrderSend; now: Date },
): Promise<"evaluated" | "unchanged"> {
  const { organizationId, serviceOrderId, unitId, actorUserId, gate } =
    evaluation;
  const { now } = options;
  const target = { organizationId, serviceOrderId, milestone: MILESTONE };
  const { inputFingerprint, openJobIds } = await orgDb(
    organizationId,
  ).transaction(async (o) => ({
    inputFingerprint: await automaticSendInputFingerprint(
      o,
      organizationId,
      serviceOrderId,
    ),
    openJobIds: await loadOpenPairJobIds(
      o,
      organizationId,
      serviceOrderId,
      MILESTONE,
    ),
  }));

  if (
    gate &&
    evaluation.triggerJobIds.length === 0 &&
    gate.inputFingerprint !== null &&
    gate.inputFingerprint === inputFingerprint &&
    now.getTime() - gate.lastFullEvaluationAt.getTime() <
      OPEN_ORDER_RECHECK_HOURS * 60 * 60_000
  ) {
    await orgDb(organizationId).transaction((o) =>
      touchAutomaticSendOpenOrder(o, { ...target, evaluatedAt: now }),
    );
    return "unchanged";
  }

  const jobIds = [...new Set([...evaluation.triggerJobIds, ...openJobIds])];
  // oxlint-disable-next-line unicorn/no-array-sort
  jobIds.sort((a, b) => a - b);
  if (jobIds.length === 0) {
    await orgDb(organizationId).transaction((o) =>
      closeAutomaticSendOpenOrder(o, target),
    );
    return "unchanged";
  }

  await triggerAutomaticSendForMilestone({
    event: {
      event: "certificate_approved",
      serviceOrderId,
      organizationId,
      calibrationJobIds: jobIds,
    },
    actorUserId,
    invoker: async (invokerParams) => {
      try {
        const sent = await options.send({
          organizationId: invokerParams.organizationId,
          serviceOrderId: invokerParams.serviceOrderId,
          unitId,
          actorUserId: invokerParams.actorUserId,
        });
        const outcome = automaticSendOutcomeOf(sent);
        return {
          ok: sent.ok,
          alreadySent: sent.alreadyBilled === true,
          outcome,
          summary: {
            ok: sent.ok,
            billingDocumentId: sent.billingDocumentId ?? null,
            ...(sent.exportStatus ? { exportStatus: sent.exportStatus } : {}),
            ...(sent.deferred ? { deferred: sent.deferred } : {}),
          },
          reason:
            outcome === "sent"
              ? undefined
              : (sent.exportError ??
                sent.error ??
                (sent.alreadyBilled ? undefined : "send_failed")),
        };
      } catch (error) {
        const retry: AutomaticSendOutcome | null = isTransientDatabaseError(
          error,
        )
          ? "deferred_retry"
          : null;
        return {
          ok: false,
          ...(retry ? { outcome: retry } : {}),
          reason: errorMessage(error),
        };
      }
    },
    record: (o, outcome) =>
      recordAutomaticSendEvaluation(o, {
        ...target,
        outcome,
        inputFingerprint:
          outcome === "deferred_retry" ? null : inputFingerprint,
        actorUserId,
        evaluatedAt: now,
      }),
  });
  return "evaluated";
}

export async function fireCertificateIssuedMilestone(params: {
  organizationId: string;
  jobId: number;
  actorUserId: string;
  env: IntegrationsEnv;
  send?: IssuedCertificateOrderSend;
}): Promise<{ evaluated: number; failures: number }> {
  const { organizationId, jobId, actorUserId } = params;
  const send = params.send ?? issuedCertificateFinanceSend(params.env);

  let orders: IssuedCalibrationOrders["orders"];
  try {
    ({ orders } = await orgDb(organizationId).transaction((o) =>
      loadOrdersToEvaluate(o, organizationId, jobId),
    ));
  } catch (error) {
    reportServerError(error, {
      surface: "automatic-send",
      tags: { step: "issued-lookup", jobId: String(jobId) },
    });
    return { evaluated: 0, failures: 1 };
  }

  let evaluated = 0;
  let failures = 0;
  for (const order of orders) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await evaluateIssuedOrder(
        {
          organizationId,
          serviceOrderId: order.serviceOrderId,
          unitId: order.unitId,
          actorUserId,
          triggerJobIds: [jobId],
        },
        { send, now: new Date() },
      );
      evaluated += 1;
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "automatic-send",
        tags: {
          step: "automatic-send",
          jobId: String(jobId),
          serviceOrderId: String(order.serviceOrderId),
        },
      });
    }
  }
  return { evaluated, failures };
}

const SWEEP_GRACE_MINUTES = 1;
const SWEEP_LOOKBACK_DAYS = 2;
const SWEEP_BATCH_SIZE = 200;

export type IssuedCertificateSweepResult = {
  candidates: number;
  evaluated: number;
  unchanged: number;
  failures: number;
};

function pairAudit() {
  return systemDb
    .select({ one: sql`1` })
    .from(automaticSendAuditLog)
    .where(
      and(
        eq(
          automaticSendAuditLog.calibrationJobId,
          issuedCertificateStatusEvent.jobId,
        ),
        eq(automaticSendAuditLog.serviceOrderId, serviceOrder.id),
        eq(automaticSendAuditLog.milestone, MILESTONE),
      ),
    );
}

function orderClaimsIssuedJob() {
  return or(
    eq(serviceOrder.id, calibrationJob.sourceServiceOrderId),
    exists(
      systemDb
        .select({ one: sql`1` })
        .from(serviceOrderCertificateLink)
        .where(
          and(
            eq(serviceOrderCertificateLink.serviceOrderId, serviceOrder.id),
            eq(
              serviceOrderCertificateLink.certificateJobId,
              issuedCertificateStatusEvent.jobId,
            ),
          ),
        ),
    ),
  );
}

function orderBillableNow() {
  const pending = alias(calibrationJob, "pending_job");
  const settledStatuses: JobStatus[] = [
    ...CERTIFICATE_ISSUED_JOB_STATUSES,
    "CANCELED",
  ];
  return and(
    inArray(serviceOrder.status, [...SERVICE_ORDER_BILLABLE_STATUSES]),
    or(
      isNull(serviceOrder.closingReason),
      notInArray(serviceOrder.closingReason, [
        ...SERVICE_ORDER_NON_BILLABLE_CLOSING_REASONS,
      ]),
    ),
    notExists(
      systemDb
        .select({ one: sql`1` })
        .from(pending)
        .where(
          and(
            eq(pending.organizationId, serviceOrder.organizationId),
            isNull(pending.supersedesId),
            notInArray(pending.status, settledStatuses),
            or(
              eq(pending.sourceServiceOrderId, serviceOrder.id),
              exists(
                systemDb
                  .select({ one: sql`1` })
                  .from(serviceOrderCertificateLink)
                  .where(
                    and(
                      eq(
                        serviceOrderCertificateLink.serviceOrderId,
                        serviceOrder.id,
                      ),
                      eq(
                        serviceOrderCertificateLink.certificateJobId,
                        pending.id,
                      ),
                    ),
                  ),
              ),
            ),
          ),
        ),
    ),
  );
}

function labAutomatesOn(organizationId: AnyPgColumn) {
  return exists(
    systemDb
      .select({ one: sql`1` })
      .from(automaticSendRule)
      .where(
        and(
          eq(automaticSendRule.organizationId, organizationId),
          eq(automaticSendRule.milestone, MILESTONE),
          isNull(automaticSendRule.archivedAt),
        ),
      ),
  );
}

export async function sweepIssuedCertificateAutomaticSends(options: {
  env: IntegrationsEnv;
  now?: Date;
  graceMinutes?: number;
  lookbackDays?: number;
  batchSize?: number;
  send?: IssuedCertificateOrderSend;
}): Promise<IssuedCertificateSweepResult> {
  const now = options.now ?? new Date();
  const graceMinutes = options.graceMinutes ?? SWEEP_GRACE_MINUTES;
  const lookbackDays = options.lookbackDays ?? SWEEP_LOOKBACK_DAYS;
  const batchSize = options.batchSize ?? SWEEP_BATCH_SIZE;
  const send = options.send ?? issuedCertificateFinanceSend(options.env);
  const newest = new Date(now.getTime() - graceMinutes * 60_000);
  const oldest = new Date(now.getTime() - lookbackDays * 24 * 60 * 60_000);

  const fresh = await systemDb
    .select({
      organizationId: issuedCertificateStatusEvent.organizationId,
      jobId: issuedCertificateStatusEvent.jobId,
      actorUserId: sql<
        string | null
      >`coalesce(${issuedCertificateStatusEvent.actorUserId}, ${calibrationJob.approvedBy})`,
    })
    .from(issuedCertificateStatusEvent)
    .innerJoin(
      calibrationJob,
      eq(calibrationJob.id, issuedCertificateStatusEvent.jobId),
    )
    .where(
      and(
        eq(issuedCertificateStatusEvent.event, "ISSUED"),
        gte(issuedCertificateStatusEvent.occurredAt, oldest),
        lte(issuedCertificateStatusEvent.occurredAt, newest),
        isNull(calibrationJob.supersedesId),
        labAutomatesOn(issuedCertificateStatusEvent.organizationId),
        exists(
          systemDb
            .select({ one: sql`1` })
            .from(serviceOrder)
            .where(
              and(
                eq(
                  serviceOrder.organizationId,
                  issuedCertificateStatusEvent.organizationId,
                ),
                ne(serviceOrder.status, "canceled"),
                orderClaimsIssuedJob(),
                notExists(pairAudit()),
              ),
            ),
        ),
      ),
    )
    .orderBy(issuedCertificateStatusEvent.occurredAt)
    .limit(batchSize);

  const open = await systemDb
    .select({
      organizationId: automaticSendOpenOrder.organizationId,
      serviceOrderId: automaticSendOpenOrder.serviceOrderId,
      unitId: serviceOrder.unitId,
      actorUserId: automaticSendOpenOrder.actorUserId,
      inputFingerprint: automaticSendOpenOrder.inputFingerprint,
      lastFullEvaluationAt: automaticSendOpenOrder.lastFullEvaluationAt,
    })
    .from(automaticSendOpenOrder)
    .innerJoin(
      serviceOrder,
      and(
        eq(serviceOrder.id, automaticSendOpenOrder.serviceOrderId),
        eq(serviceOrder.organizationId, automaticSendOpenOrder.organizationId),
      ),
    )
    .where(
      and(
        eq(automaticSendOpenOrder.milestone, MILESTONE),
        labAutomatesOn(automaticSendOpenOrder.organizationId),
        orderBillableNow(),
      ),
    )
    .orderBy(
      asc(automaticSendOpenOrder.lastEvaluatedAt),
      asc(automaticSendOpenOrder.id),
    )
    .limit(batchSize);

  const result: IssuedCertificateSweepResult = {
    candidates: 0,
    evaluated: 0,
    unchanged: 0,
    failures: 0,
  };

  const work = new Map<string, OrderEvaluation>();
  for (const issued of fresh) {
    if (!issued.actorUserId) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const closed = await closeActorlessCandidate(issued);
      result.candidates += closed.evaluated + closed.failures;
      result.evaluated += closed.evaluated;
      result.failures += closed.failures;
      continue;
    }
    const actorUserId = issued.actorUserId;
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const { orders } = await orgDb(issued.organizationId).transaction((o) =>
        loadOrdersToEvaluate(o, issued.organizationId, issued.jobId),
      );
      for (const order of orders) {
        const key = `${issued.organizationId}:${order.serviceOrderId}`;
        const entry = work.get(key) ?? {
          organizationId: issued.organizationId,
          serviceOrderId: order.serviceOrderId,
          unitId: order.unitId,
          actorUserId,
          triggerJobIds: [],
        };
        entry.triggerJobIds.push(issued.jobId);
        work.set(key, entry);
      }
    } catch (error) {
      result.failures += 1;
      reportServerError(error, {
        surface: "automatic-send",
        tags: { step: "issued-lookup", jobId: String(issued.jobId) },
      });
    }
  }
  for (const row of open) {
    const key = `${row.organizationId}:${row.serviceOrderId}`;
    if (work.has(key)) continue;
    if (!row.actorUserId) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const closed = await closeActorlessOrder(row);
      result.candidates += 1;
      result.evaluated += closed.evaluated;
      result.failures += closed.failures;
      continue;
    }
    work.set(key, {
      organizationId: row.organizationId,
      serviceOrderId: row.serviceOrderId,
      unitId: row.unitId,
      actorUserId: row.actorUserId,
      triggerJobIds: [],
      gate: {
        inputFingerprint: row.inputFingerprint,
        lastFullEvaluationAt: row.lastFullEvaluationAt,
      },
    });
  }

  for (const evaluation of work.values()) {
    result.candidates += 1;
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const outcome = await evaluateIssuedOrder(evaluation, { send, now });
      result[outcome] += 1;
    } catch (error) {
      result.failures += 1;
      reportServerError(error, {
        surface: "automatic-send",
        tags: {
          step: "automatic-send",
          serviceOrderId: String(evaluation.serviceOrderId),
        },
      });
      // oxlint-disable-next-line eslint/no-await-in-loop
      await touchAfterFailure(evaluation, now);
    }
  }

  const settled = await settleUnbillableOpenOrders(batchSize);
  result.candidates += settled.evaluated + settled.failures;
  result.evaluated += settled.evaluated;
  result.failures += settled.failures;
  return result;
}

async function touchAfterFailure(evaluation: OrderEvaluation, now: Date) {
  try {
    await orgDb(evaluation.organizationId).transaction((o) =>
      touchAutomaticSendOpenOrder(o, {
        organizationId: evaluation.organizationId,
        serviceOrderId: evaluation.serviceOrderId,
        milestone: MILESTONE,
        evaluatedAt: now,
      }),
    );
  } catch (error) {
    reportServerError(error, {
      surface: "automatic-send",
      tags: {
        step: "rotation",
        serviceOrderId: String(evaluation.serviceOrderId),
      },
    });
  }
}

const CANCELED_REASON =
  "OS cancelada: o envio automático foi encerrado. Se a OS for reaberta, envie-a pela fila de faturamento.";
const CLOSED_WITHOUT_REVENUE_REASON =
  "OS encerrada sem faturamento: o envio automático foi encerrado. Se a OS for reaberta, envie-a pela fila de faturamento.";

async function settleUnbillableOpenOrders(
  batchSize: number,
): Promise<{ evaluated: number; failures: number }> {
  const unbillable = or(
    eq(serviceOrder.status, "canceled"),
    and(
      eq(serviceOrder.status, "closed"),
      inArray(serviceOrder.closingReason, [
        ...SERVICE_ORDER_NON_BILLABLE_CLOSING_REASONS,
      ]),
    ),
  );
  let rows: { organizationId: string; serviceOrderId: number }[];
  try {
    rows = await systemDb
      .select({
        organizationId: automaticSendOpenOrder.organizationId,
        serviceOrderId: automaticSendOpenOrder.serviceOrderId,
      })
      .from(automaticSendOpenOrder)
      .innerJoin(
        serviceOrder,
        and(
          eq(serviceOrder.id, automaticSendOpenOrder.serviceOrderId),
          eq(
            serviceOrder.organizationId,
            automaticSendOpenOrder.organizationId,
          ),
        ),
      )
      .where(and(eq(automaticSendOpenOrder.milestone, MILESTONE), unbillable))
      .orderBy(asc(automaticSendOpenOrder.id))
      .limit(batchSize);
  } catch (error) {
    reportServerError(error, {
      surface: "automatic-send",
      tags: { step: "settle-unbillable" },
    });
    return { evaluated: 0, failures: 1 };
  }

  let evaluated = 0;
  let failures = 0;
  for (const row of rows) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const closed = await orgDb(row.organizationId).transaction(async (o) => {
        const [order] = await o
          .select({ status: serviceOrder.status })
          .from(serviceOrder)
          .where(
            and(
              eq(serviceOrder.organizationId, row.organizationId),
              eq(serviceOrder.id, row.serviceOrderId),
              unbillable,
            ),
          )
          .limit(1)
          .for("update", { of: serviceOrder });
        if (!order) return 0;
        return settleOpenAutomaticSends(o, {
          organizationId: row.organizationId,
          serviceOrderId: row.serviceOrderId,
          outcome: "skipped_blocked",
          actorUserId: null,
          reason:
            order.status === "canceled"
              ? CANCELED_REASON
              : CLOSED_WITHOUT_REVENUE_REASON,
        });
      });
      if (closed > 0) evaluated += 1;
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "automatic-send",
        tags: {
          step: "settle-unbillable",
          serviceOrderId: String(row.serviceOrderId),
        },
      });
    }
  }
  return { evaluated, failures };
}

const NO_ACTOR_REASON =
  "Sem usuário para registrar o envio automático (quem aprovou a calibração foi removido). Envie a OS pela fila de faturamento.";

async function closeActorlessCandidate(candidate: {
  organizationId: string;
  jobId: number;
}): Promise<{ evaluated: number; failures: number }> {
  log("warn", "automatic_send_issued_without_actor", {
    jobId: candidate.jobId,
  });
  try {
    const { orders } = await orgDb(candidate.organizationId).transaction((o) =>
      loadOrdersToEvaluate(o, candidate.organizationId, candidate.jobId),
    );
    for (const order of orders) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await persistAudit({
        organizationId: candidate.organizationId,
        serviceOrderId: order.serviceOrderId,
        calibrationJobId: candidate.jobId,
        ruleId: null,
        milestone: MILESTONE,
        outcome: "failed",
        actorUserId: null,
        reason: NO_ACTOR_REASON,
        providerResponseSummary: null,
      });
    }
    return { evaluated: orders.length, failures: 0 };
  } catch (error) {
    reportServerError(error, {
      surface: "automatic-send",
      tags: { step: "actorless", jobId: String(candidate.jobId) },
    });
    return { evaluated: 0, failures: 1 };
  }
}

async function closeActorlessOrder(order: {
  organizationId: string;
  serviceOrderId: number;
}): Promise<{ evaluated: number; failures: number }> {
  log("warn", "automatic_send_open_order_without_actor", {
    serviceOrderId: order.serviceOrderId,
  });
  try {
    const target = { ...order, milestone: MILESTONE };
    const jobIds = await orgDb(order.organizationId).transaction((o) =>
      loadOpenPairJobIds(
        o,
        order.organizationId,
        order.serviceOrderId,
        MILESTONE,
      ),
    );
    await persistAudit({
      ...order,
      calibrationJobId: null,
      calibrationJobIds: jobIds,
      ruleId: null,
      milestone: MILESTONE,
      outcome: "failed",
      actorUserId: null,
      reason: NO_ACTOR_REASON,
      providerResponseSummary: null,
      record: (o) => closeAutomaticSendOpenOrder(o, target),
    });
    return { evaluated: 1, failures: 0 };
  } catch (error) {
    reportServerError(error, {
      surface: "automatic-send",
      tags: {
        step: "actorless",
        serviceOrderId: String(order.serviceOrderId),
      },
    });
    return { evaluated: 0, failures: 1 };
  }
}
