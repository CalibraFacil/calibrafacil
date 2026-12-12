/**
 * The automatic send's `certificate_approved` milestone ("Certificado
 * aprovado"), fired when the calibration's certificate is ISSUED — not at the
 * approval.
 *
 * The approval moves a job REVIEW → GENERATING_PDF; only the worker's render
 * (`complete_render`, packages/jobs-core) makes it APPROVED, in the
 * transaction that also writes its ISSUED certificate status event. Billing
 * the order refuses while a calibration of it is GENERATING_PDF
 * (`service_order_calibrations_pending`), so a send fired at the approval
 * always failed. The durable trace of the issuance is that ISSUED event, and
 * the API reads it on two paths:
 *
 * - in-process (`BACKGROUND_JOBS_MODE=local`): the approval runs
 *   `fireCertificateIssuedMilestone` right after the render it dispatched
 *   settles (`enqueueBackgroundJob`'s `afterLocalRun`);
 * - the `automatic-send` cron (`sweepIssuedCertificateAutomaticSends`) reads
 *   the recent ISSUED events of every laboratory, so a render the worker
 *   finished (`queue` mode), a retried render and a crash after the issuance
 *   are all covered.
 *
 * Each order of the calibration (opened from it or linked to it, not
 * canceled) is evaluated per issued calibration (amendments never: they are
 * not charged): the audit row names the calibration
 * (`automatic_send_audit_log.calibration_job_id`). A FINAL outcome closes the
 * (order, calibration) pair — sent (with or without an ERP export), already
 * sent, not automated, failed — so a redelivered or retried render, and the
 * sweep and the in-process hook both seeing one issuance, never send twice.
 * The send judges "already billed" under the order's row lock (`automatic`),
 * so two evaluations that race write one document.
 *
 * The certificate is usually issued before the order is ready (the order is
 * still `calibration_in_progress` / `awaiting_final_review`), or while another
 * calibration of it is pending. Those outcomes are NOT final
 * (`deferred_order_not_ready`, `deferred_calibrations_pending`), and neither
 * are `skipped_review_needed` (the quote may already charge the calibration: a
 * person reviews and sends it) and `deferred_blocked` (refused for data a
 * person fixes: the customer's tax id, a price, a currency) and
 * `deferred_retry` (a transient database error: a deadlock, a lock timeout, a
 * dropped connection). Such an order stays open (`automatic_send_open_order`,
 * see automatic-send-open-order.ts, written in the transaction of the audit
 * rows):
 * the cron evaluates it again once it is billable with none of its
 * calibrations pending AND what its send reads changed — whatever moved it
 * there (final review, delivery, a pending calibration canceled, the quote
 * corrected, the customer's data filled in), however long after the issuance.
 * An order is evaluated once for all its open calibrations (one send). An
 * open order canceled or closed with no revenue leaves the automation: the
 * cron settles it (`skipped_blocked`); if it is reopened, "Enviar" bills it.
 */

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

/** Sends one order to finance; the real one unless a test injects its own. */
export type IssuedCertificateOrderSend = (params: {
  organizationId: string;
  serviceOrderId: number;
  unitId: number;
  actorUserId: string;
}) => Promise<SendServiceOrderResult>;

/** The real send: `sendServiceOrdersToFinance` as the automatic send. */
export function issuedCertificateFinanceSend(
  env: IntegrationsEnv,
): IssuedCertificateOrderSend {
  return async (params) => {
    const [result] = await sendServiceOrdersToFinance({
      organizationId: params.organizationId,
      serviceOrderIds: [params.serviceOrderId],
      actorUserId: params.actorUserId,
      // A system action on the order's own unit: the rule sends it, not a
      // member's unit selection.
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

/**
 * The audit outcome of one send. A document written and committed is `sent`
 * — `sent_without_integration` when the laboratory has no ERP integration
 * (the order is billed; nothing failed), `sent_export_failed` when its ERP
 * export failed (the ERP queue retries it). A deferral is not final.
 */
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

/** The laboratory automates this milestone: an active rule names it. */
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

/**
 * The orders of an issued calibration still to evaluate: none when its
 * certificate is not issued (the render failed or is still running), when it
 * is an amendment, when the laboratory automates nothing on this milestone,
 * or when every order already has a final audit row for this calibration.
 */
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
        // An amendment is never charged (the original carries the charge),
        // as the sweep leaves it out.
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
  // Only a final outcome closes a pair; a deferred one is evaluated again.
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

/** One evaluation of an order: its send once, one audit row per calibration. */
type OrderEvaluation = {
  organizationId: string;
  serviceOrderId: number;
  unitId: number;
  actorUserId: string;
  /** Issued calibrations that raised it now (none for a cron re-evaluation). */
  triggerJobIds: number[];
  /**
   * A cron re-evaluation of an open order: skipped (no send, no lock) while
   * what the send reads is unchanged since this fingerprint, until a day after
   * its send last ran (`lastFullEvaluationAt`).
   */
  gate?: { inputFingerprint: string | null; lastFullEvaluationAt: Date };
};

/**
 * How long an unchanged open order waits before its send runs again anyway:
 * a safety net for an input the fingerprint does not read, a day after its
 * send last ran (unchanged runs in between do not restart it).
 */
const OPEN_ORDER_RECHECK_HOURS = 24;

/**
 * Evaluates the milestone for one order, ONCE for every calibration whose
 * pair is open (`triggerJobIds` plus the pairs its audit leaves open): one
 * send, one audit row per calibration with its outcome. A non-final outcome
 * keeps the order open with the fingerprint of what the send read; a final
 * one closes it. A gated re-evaluation whose fingerprint is unchanged runs
 * nothing (`unchanged`): the order only moves to the back of the rotation.
 */
async function evaluateIssuedOrder(
  evaluation: OrderEvaluation,
  options: { send: IssuedCertificateOrderSend; now: Date },
): Promise<"evaluated" | "unchanged"> {
  const { organizationId, serviceOrderId, unitId, actorUserId, gate } =
    evaluation;
  const { now } = options;
  const target = { organizationId, serviceOrderId, milestone: MILESTONE };
  // Read before the send, with no lock: a change after this read leaves a
  // different fingerprint, so the next run evaluates the order again.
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
  // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; the api build targets ES2022 (no toSorted)
  jobIds.sort((a, b) => a - b);
  if (jobIds.length === 0) {
    // Nothing open on the order any more (closed by another evaluation).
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
        // A deadlock or a dropped connection says nothing about the order.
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
    // On the audit rows' transaction: an audit row never commits without
    // the open-order row that brings the order back to the cron.
    record: (o, outcome) =>
      recordAutomaticSendEvaluation(o, {
        ...target,
        outcome,
        // A transient failure is retried whatever the inputs: no fingerprint.
        inputFingerprint:
          outcome === "deferred_retry" ? null : inputFingerprint,
        actorUserId,
        evaluatedAt: now,
      }),
  });
  return "evaluated";
}

/**
 * Evaluates the `certificate_approved` milestone for every order of an issued
 * calibration that has not been evaluated for it yet (the order's other open
 * pairs with it, one send per order). Never throws: an order whose
 * evaluation fails is reported and the next one still runs (its missing row
 * lets the sweep try it again).
 */
export async function fireCertificateIssuedMilestone(params: {
  organizationId: string;
  jobId: number;
  actorUserId: string;
  env: IntegrationsEnv;
  /** Tests inject the send; the real one goes through `sendServiceOrdersToFinance`. */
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
  // One order failing (its audit row could not be written) never stops the others.
  for (const order of orders) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one order at a time: each locks its row and exports to the ERP.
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

/** An issuance this recent is left to the in-process hook. */
const SWEEP_GRACE_MINUTES = 1;
/**
 * How far back a first evaluation reaches. A certificate issued before that is
 * never sent automatically (the first run after an upgrade does not bill old
 * orders); a pair evaluated in time and deferred stays open and is evaluated
 * again whenever its order becomes billable, however late.
 */
const SWEEP_LOOKBACK_DAYS = 2;
const SWEEP_BATCH_SIZE = 200;

export type IssuedCertificateSweepResult = {
  /** Orders this run looked at (first evaluations and open orders). */
  candidates: number;
  /** Orders whose send (or rule) ran: one audit row per open calibration. */
  evaluated: number;
  /** Open orders skipped: nothing the send reads changed since last time. */
  unchanged: number;
  /** Evaluations that failed (reported; the next run tries again). */
  failures: number;
};

/** An audit row for the (order, calibration) pair of the outer query. */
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

/**
 * The order of the outer query claims the issued calibration: opened from it
 * or linked to it.
 */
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

/**
 * The order of the outer query can be billed now: in a billable status (not
 * closed for a no-revenue reason) and with no calibration still pending —
 * every calibration of it (opened from it or linked, amendments aside) is
 * issued or canceled. `isServiceOrderBillable` and `isCalibrationPending` in
 * SQL.
 */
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

/** The laboratory of `organizationId` has an active rule on the milestone. */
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

/**
 * The `automatic-send` cron, in laboratories with an active
 * `certificate_approved` rule. Each ORDER is evaluated at most once a run
 * (one send for all its calibrations); two kinds are listed:
 *
 * - first evaluation: a calibration (not an amendment) issued in the
 *   look-back window whose (order, calibration) pair has no audit row at all
 *   (a worker render, a retried render, a crash after the issuance);
 * - re-evaluation: an open order (`automatic_send_open_order`: its latest
 *   evaluation was deferred, left for review or blocked) that is billable now
 *   with no calibration pending, least recently evaluated first, so an order
 *   stuck for review never starves the others (an evaluation that fails is
 *   moved to the back too). Its send runs again only when what it reads
 *   changed since its last evaluation (the stored fingerprint), after a
 *   transient error (`deferred_retry`, no fingerprint), or a day after its
 *   send last ran (`last_full_evaluation_at`, the safety net): an unchanged
 *   order costs a few reads, no lock;
 * - settlement: an open order canceled or closed with no revenue gets a final
 *   `skipped_blocked` row per open pair and leaves the table.
 *
 * Bounded: the first kind reads the window's events (index on
 * (event, occurred_at)), the second only the open orders, never the audit
 * history. Cross-laboratory by design (cron, no request): ONE statement per
 * kind on the system path lists the candidates (ids only, allowlisted in
 * test/integration/tenant-sql-allowlist.ts); each is evaluated in
 * transactions that name its laboratory. Idempotent: a final audit row closes
 * the pair and the order, and the send re-checks "already billed" under the
 * order's lock.
 */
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

  // One evaluation per order: the first evaluations of its newly issued
  // calibrations and its open pairs together.
  const work = new Map<string, OrderEvaluation>();
  for (const issued of fresh) {
    if (!issued.actorUserId) {
      // Nobody to act as (the approver was deleted): the pair is closed with
      // a `failed` row saying so, instead of staying a candidate unseen.
      // oxlint-disable-next-line eslint/no-await-in-loop -- one issuance at a time, like the other cron sweeps.
      const closed = await closeActorlessCandidate(issued);
      result.candidates += closed.evaluated + closed.failures;
      result.evaluated += closed.evaluated;
      result.failures += closed.failures;
      continue;
    }
    const actorUserId = issued.actorUserId;
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one issuance at a time, like the other cron sweeps.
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
    // A newly issued calibration of it is evaluated with it, ungated.
    if (work.has(key)) continue;
    if (!row.actorUserId) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one order at a time, like the other cron sweeps.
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
      // oxlint-disable-next-line eslint/no-await-in-loop -- one order at a time: each locks its row and exports to the ERP.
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
      // A failed evaluation still moves the order to the back of the
      // rotation, so orders that fail on every run never fill the batch.
      // oxlint-disable-next-line eslint/no-await-in-loop -- one order at a time, like the evaluations.
      await touchAfterFailure(evaluation, now);
    }
  }

  // Open orders that will not be billed without a person (canceled, closed
  // with no revenue) leave the automation instead of staying in the table.
  const settled = await settleUnbillableOpenOrders(batchSize);
  result.candidates += settled.evaluated + settled.failures;
  result.evaluated += settled.evaluated;
  result.failures += settled.failures;
  return result;
}

/** Moves a failed evaluation's open row (if any) to the back of the rotation. */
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

/** pt-BR reasons of the final row of an order that left the automation. */
const CANCELED_REASON =
  "OS cancelada: o envio automático foi encerrado. Se a OS for reaberta, envie-a pela fila de faturamento.";
const CLOSED_WITHOUT_REVENUE_REASON =
  "OS encerrada sem faturamento: o envio automático foi encerrado. Se a OS for reaberta, envie-a pela fila de faturamento.";

/**
 * The open orders canceled or closed for a no-revenue reason since their last
 * evaluation: the cron never lists them (not billable) and only a person
 * reopening one makes it billable again. Each is settled in one transaction:
 * a final `skipped_blocked` row per open pair (the outcome the engine writes
 * for a canceled order) and its open row deleted. A reopened order is billed
 * by "Enviar". Cross-laboratory like the other listings: ONE system-path
 * statement (ids only, allowlisted), each settled in orgDb(organizationId),
 * which re-reads the order's status under row-level security.
 */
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
      // oxlint-disable-next-line eslint/no-await-in-loop -- one order at a time, one transaction each.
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
          // Serialised with a reopen of the order (it locks the order row).
          .for("update", { of: serviceOrder });
        if (!order) return 0; // reopened since the listing: stays open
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

/** pt-BR reason of the audit row for an issuance with nobody to act as. */
const NO_ACTOR_REASON =
  "Sem usuário para registrar o envio automático (quem aprovou a calibração foi removido). Envie a OS pela fila de faturamento.";

/**
 * An issuance with no actor (its event and the job's approver both lost their
 * user): each of its open orders gets a final `failed` audit row naming why,
 * so the cron stops listing it (the order stays READY for "Enviar").
 */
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
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction each, few orders per calibration.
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

/**
 * An open order whose actor was removed since its last evaluation: its open
 * pairs get a final `failed` row naming why, and the order is closed.
 */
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
