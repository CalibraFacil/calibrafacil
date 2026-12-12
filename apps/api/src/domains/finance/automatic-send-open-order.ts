/**
 * The automatic send's open work (`automatic_send_open_order`, migration
 * 0145): one row per order whose latest evaluation was not final — deferred
 * (not ready, a calibration pending), left for review (the quote may repeat a
 * calibration) or blocked by data a person fixes. The `automatic-send` cron
 * reads only these rows, least recently evaluated first, and re-runs an
 * order's send (which locks the order and its calibrations) only when the
 * fingerprint of what the send reads changed since its last evaluation, or
 * when its send last ran a day ago or more (`last_full_evaluation_at`, the
 * safety net: an unchanged run moves only `last_evaluated_at`).
 *
 * The fingerprint is read with no lock: the order (status, closing reason,
 * amounts, its document pointer and that document's status), the customer's
 * billing data, the order's quotes and the approved quote's items, its
 * calibrations (status, price, currency, service, instrument) and where any of
 * them is billed elsewhere. Anything that changes the send's outcome changes
 * one of these.
 */

import { createHash } from "node:crypto";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  automaticSendAuditLog,
  automaticSendOpenOrder,
  billingDocument,
  customer,
  serviceOrder,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import {
  AUTOMATIC_SEND_NON_FINAL_OUTCOMES,
  type AutomaticSendMilestone,
  type AutomaticSendOutcome,
} from "@calibra-facil/shared";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import {
  loadCalibrationsBilledElsewhere,
  loadServiceOrderCalibrations,
} from "./job-billing-ownership";
import { loadApprovedQuotes } from "./order-billing-preview";

/** The outcome does not settle the order: it stays open for the cron. */
export function isNonFinalAutomaticSendOutcome(outcome: AutomaticSendOutcome) {
  const nonFinal: readonly AutomaticSendOutcome[] =
    AUTOMATIC_SEND_NON_FINAL_OUTCOMES;
  return nonFinal.includes(outcome);
}

/**
 * A hash of everything the order's send reads (see the module comment), or
 * null when the order is gone.
 */
export async function automaticSendInputFingerprint(
  o: OrgDb,
  organizationId: string,
  serviceOrderId: number,
): Promise<string | null> {
  const [order] = await o
    .select({
      status: serviceOrder.status,
      closingReason: serviceOrder.closingReason,
      customerId: serviceOrder.customerId,
      unitId: serviceOrder.unitId,
      totalApprovedCents: serviceOrder.totalApprovedCents,
      evaluationFeeApplied: serviceOrder.evaluationFeeApplied,
      evaluationFeeCents: serviceOrder.evaluationFeeCents,
      billingDocumentId: serviceOrder.billingDocumentId,
      billingDocumentStatus: billingDocument.status,
      taxId: customer.taxId,
      email: customer.email,
      address: customer.address,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(customer.id, serviceOrder.customerId))
    .leftJoin(
      billingDocument,
      eq(billingDocument.id, serviceOrder.billingDocumentId),
    )
    .where(
      and(
        eq(serviceOrder.organizationId, organizationId),
        eq(serviceOrder.id, serviceOrderId),
      ),
    )
    .limit(1);
  if (!order) return null;

  const quotes = await o
    .select({
      id: serviceOrderQuote.id,
      status: serviceOrderQuote.status,
      version: serviceOrderQuote.version,
      totalCents: serviceOrderQuote.totalCents,
    })
    .from(serviceOrderQuote)
    .where(
      and(
        eq(serviceOrderQuote.organizationId, organizationId),
        eq(serviceOrderQuote.serviceOrderId, serviceOrderId),
      ),
    )
    .orderBy(serviceOrderQuote.id);
  const approved =
    (await loadApprovedQuotes(o, organizationId, [serviceOrderId])).get(
      serviceOrderId,
    ) ?? null;
  const calibrationsByOrder = await loadServiceOrderCalibrations(
    o,
    organizationId,
    [serviceOrderId],
  );
  const billedElsewhere =
    (
      await loadCalibrationsBilledElsewhere(
        o,
        organizationId,
        calibrationsByOrder,
      )
    ).get(serviceOrderId) ?? [];

  return createHash("sha256")
    .update(
      JSON.stringify({
        order,
        quotes,
        approvedItems: approved?.items ?? [],
        calibrations: calibrationsByOrder.get(serviceOrderId) ?? [],
        billedElsewhere,
      }),
    )
    .digest("hex");
}

/**
 * The calibrations whose (order, calibration) pair is still open: they have
 * an audit row for this milestone and none of their rows is final.
 */
export async function loadOpenPairJobIds(
  o: OrgDb,
  organizationId: string,
  serviceOrderId: number,
  milestone: AutomaticSendMilestone,
): Promise<number[]> {
  const rows = await o
    .select({
      jobId: automaticSendAuditLog.calibrationJobId,
      open: sql<boolean>`bool_and(${automaticSendAuditLog.outcome} in (${sql.join(
        AUTOMATIC_SEND_NON_FINAL_OUTCOMES.map((outcome) => sql`${outcome}`),
        sql`, `,
      )}))`,
    })
    .from(automaticSendAuditLog)
    .where(
      and(
        eq(automaticSendAuditLog.organizationId, organizationId),
        eq(automaticSendAuditLog.serviceOrderId, serviceOrderId),
        eq(automaticSendAuditLog.milestone, milestone),
        isNotNull(automaticSendAuditLog.calibrationJobId),
      ),
    )
    .groupBy(automaticSendAuditLog.calibrationJobId);
  return rows
    .filter((row) => row.open)
    .flatMap((row) => (row.jobId === null ? [] : [row.jobId]));
}

/**
 * Writes the automatic-send audit rows of one evaluation (one per calibration
 * with `calibrationJobIds`) on the caller's transaction. A non-final outcome
 * (deferred, left for review, blocked, a transient failure) repeats while the
 * cron evaluates the pair again; it is written once, not again while the
 * pair's latest row already says the same.
 */
export async function insertAutomaticSendAuditRows(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number | null;
    calibrationJobId: number | null;
    /** Several calibrations, one row each (instead of `calibrationJobId`). */
    calibrationJobIds?: readonly number[];
    ruleId: number | null;
    milestone: AutomaticSendMilestone;
    outcome: AutomaticSendOutcome;
    actorUserId: string | null;
    reason: string | null;
    providerResponseSummary: Record<string, unknown> | null;
  },
) {
  const jobIds: readonly (number | null)[] = params.calibrationJobIds ?? [
    params.calibrationJobId,
  ];
  for (const calibrationJobId of jobIds) {
    if (
      isNonFinalAutomaticSendOutcome(params.outcome) &&
      params.serviceOrderId !== null &&
      calibrationJobId !== null
    ) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction: its statements run one after another.
      const [latest] = await o
        .select({ outcome: automaticSendAuditLog.outcome })
        .from(automaticSendAuditLog)
        .where(
          and(
            eq(automaticSendAuditLog.organizationId, params.organizationId),
            eq(automaticSendAuditLog.serviceOrderId, params.serviceOrderId),
            eq(automaticSendAuditLog.calibrationJobId, calibrationJobId),
            eq(automaticSendAuditLog.milestone, params.milestone),
          ),
        )
        .orderBy(desc(automaticSendAuditLog.id))
        .limit(1);
      if (latest?.outcome === params.outcome) continue;
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction: its statements run one after another.
    await o.insert(automaticSendAuditLog).values({
      organizationId: params.organizationId,
      serviceOrderId: params.serviceOrderId,
      calibrationJobId,
      appliedRuleId: params.ruleId,
      milestone: params.milestone,
      outcome: params.outcome,
      actorUserId: params.actorUserId,
      reason: params.reason,
      providerResponseSummary: params.providerResponseSummary,
    });
  }
}

/**
 * Records the order's latest evaluation, on the transaction that writes its
 * audit rows (so neither commits without the other): a non-final outcome
 * keeps (or opens) its row with the fingerprint read before the send; a final
 * one closes it. The send ran, so the safety net's clock restarts too.
 */
export async function recordAutomaticSendEvaluation(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number;
    milestone: AutomaticSendMilestone;
    outcome: AutomaticSendOutcome;
    inputFingerprint: string | null;
    actorUserId: string | null;
    evaluatedAt: Date;
  },
) {
  if (!isNonFinalAutomaticSendOutcome(params.outcome)) {
    await closeAutomaticSendOpenOrder(o, params);
    return;
  }
  await o
    .insert(automaticSendOpenOrder)
    .values({
      organizationId: params.organizationId,
      serviceOrderId: params.serviceOrderId,
      milestone: params.milestone,
      outcome: params.outcome,
      inputFingerprint: params.inputFingerprint,
      actorUserId: params.actorUserId,
      lastEvaluatedAt: params.evaluatedAt,
      lastFullEvaluationAt: params.evaluatedAt,
    })
    .onConflictDoUpdate({
      target: [
        automaticSendOpenOrder.serviceOrderId,
        automaticSendOpenOrder.milestone,
      ],
      set: {
        outcome: params.outcome,
        inputFingerprint: params.inputFingerprint,
        actorUserId: params.actorUserId,
        lastEvaluatedAt: params.evaluatedAt,
        lastFullEvaluationAt: params.evaluatedAt,
      },
    });
}

/**
 * Settles every open automatic send of the order with one FINAL outcome, on
 * the caller's transaction: a final audit row per open (order, calibration)
 * pair (`reason`), then the open row is deleted. A person's "Enviar" that
 * bills the order (`skipped_already_sent`) and the cron finding the order
 * canceled or closed with no revenue (`skipped_blocked`) use it. Returns how
 * many open rows it closed.
 */
export async function settleOpenAutomaticSends(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number;
    outcome: AutomaticSendOutcome;
    actorUserId: string | null;
    reason: string;
    providerResponseSummary?: Record<string, unknown> | null;
  },
): Promise<number> {
  if (isNonFinalAutomaticSendOutcome(params.outcome)) {
    throw new Error("settleOpenAutomaticSends: the outcome must be final");
  }
  const open = await o
    .select({ milestone: automaticSendOpenOrder.milestone })
    .from(automaticSendOpenOrder)
    .where(
      and(
        eq(automaticSendOpenOrder.organizationId, params.organizationId),
        eq(automaticSendOpenOrder.serviceOrderId, params.serviceOrderId),
      ),
    );
  for (const { milestone } of open) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction; an order has one row per milestone.
    const jobIds = await loadOpenPairJobIds(
      o,
      params.organizationId,
      params.serviceOrderId,
      milestone,
    );
    if (jobIds.length > 0) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction; an order has one row per milestone.
      await insertAutomaticSendAuditRows(o, {
        organizationId: params.organizationId,
        serviceOrderId: params.serviceOrderId,
        calibrationJobId: null,
        calibrationJobIds: jobIds,
        ruleId: null,
        milestone,
        outcome: params.outcome,
        actorUserId: params.actorUserId,
        reason: params.reason,
        providerResponseSummary: params.providerResponseSummary ?? null,
      });
    }
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction; an order has one row per milestone.
    await closeAutomaticSendOpenOrder(o, {
      organizationId: params.organizationId,
      serviceOrderId: params.serviceOrderId,
      milestone,
    });
  }
  return open.length;
}

/** The order has no open automatic send any more. */
export async function closeAutomaticSendOpenOrder(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number;
    milestone: AutomaticSendMilestone;
  },
) {
  await o
    .delete(automaticSendOpenOrder)
    .where(
      and(
        eq(automaticSendOpenOrder.organizationId, params.organizationId),
        eq(automaticSendOpenOrder.serviceOrderId, params.serviceOrderId),
        eq(automaticSendOpenOrder.milestone, params.milestone),
      ),
    );
}

/**
 * The cron looked at the order and its send did not run — nothing it reads
 * changed (no send, no lock), or its evaluation failed — so the order only
 * moves to the back of the rotation. `last_full_evaluation_at` stays: the
 * safety net still sends it a day after its last send.
 */
export async function touchAutomaticSendOpenOrder(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number;
    milestone: AutomaticSendMilestone;
    evaluatedAt: Date;
  },
) {
  await o
    .update(automaticSendOpenOrder)
    .set({ lastEvaluatedAt: params.evaluatedAt })
    .where(
      and(
        eq(automaticSendOpenOrder.organizationId, params.organizationId),
        eq(automaticSendOpenOrder.serviceOrderId, params.serviceOrderId),
        eq(automaticSendOpenOrder.milestone, params.milestone),
      ),
    );
}
