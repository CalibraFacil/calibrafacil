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
import { customerPrimaryIdentifier } from "../../lib/party-identifiers";

export function isNonFinalAutomaticSendOutcome(outcome: AutomaticSendOutcome) {
  const nonFinal: readonly AutomaticSendOutcome[] =
    AUTOMATIC_SEND_NON_FINAL_OUTCOMES;
  return nonFinal.includes(outcome);
}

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
      taxId: customerPrimaryIdentifier,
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

export async function insertAutomaticSendAuditRows(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number | null;
    calibrationJobId: number | null;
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
      // oxlint-disable-next-line eslint/no-await-in-loop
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
    // oxlint-disable-next-line eslint/no-await-in-loop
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
    // oxlint-disable-next-line eslint/no-await-in-loop
    const jobIds = await loadOpenPairJobIds(
      o,
      params.organizationId,
      params.serviceOrderId,
      milestone,
    );
    if (jobIds.length > 0) {
      // oxlint-disable-next-line eslint/no-await-in-loop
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
    // oxlint-disable-next-line eslint/no-await-in-loop
    await closeAutomaticSendOpenOrder(o, {
      organizationId: params.organizationId,
      serviceOrderId: params.serviceOrderId,
      milestone,
    });
  }
  return open.length;
}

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
