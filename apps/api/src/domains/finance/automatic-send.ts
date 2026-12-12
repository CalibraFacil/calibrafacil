import { errorMessage } from "@calibra-facil/shared/telemetry";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  automaticSendRule,
  billingDocument,
  commercialAgreement,
  serviceOrder,
} from "@calibra-facil/db/schema";
import type {
  AutomaticSendMilestone,
  AutomaticSendOutcome,
} from "@calibra-facil/shared";
import { and, eq, isNull } from "drizzle-orm";
import { isTransientDatabaseError } from "../../lib/db-errors";
import { orgDb } from "../../lib/org-db";
import { insertAutomaticSendAuditRows } from "./automatic-send-open-order";

export interface ResolvedAutomaticSendRule {
  id: number | null;
  milestone: AutomaticSendMilestone;
  scope: "customer" | "agreement" | "service" | "organization" | "fallback";
}

const FALLBACK_RULE: ResolvedAutomaticSendRule = {
  id: null,
  milestone: "manual_only",
  scope: "fallback",
};

export interface AutomaticSendRuleResolutionInput {
  organizationId: string;
  customerId: number | null;
  commercialAgreementId: number | null;
  serviceName: string | null;
}

function byPriorityThenId(
  a: { priority: number; id: number },
  b: { priority: number; id: number },
) {
  if (a.priority !== b.priority) return b.priority - a.priority;
  return b.id - a.id;
}

export async function resolveAutomaticSendRule(
  input: AutomaticSendRuleResolutionInput,
  // The caller's org-bound handle, when it is inside a transaction already.
  executor: OrgDb,
): Promise<ResolvedAutomaticSendRule> {
  return resolveRuleOn(executor, input);
}

async function resolveRuleOn(
  o: OrgDb,
  input: AutomaticSendRuleResolutionInput,
): Promise<ResolvedAutomaticSendRule> {
  const rows = await o
    .select({
      id: automaticSendRule.id,
      milestone: automaticSendRule.milestone,
      customerId: automaticSendRule.customerId,
      commercialAgreementId: automaticSendRule.commercialAgreementId,
      serviceCategory: automaticSendRule.serviceCategory,
      priority: automaticSendRule.priority,
    })
    .from(automaticSendRule)
    .where(
      and(
        eq(automaticSendRule.organizationId, input.organizationId),
        isNull(automaticSendRule.archivedAt),
      ),
    );

  if (rows.length === 0) return FALLBACK_RULE;

  const customerMatch = rows
    .filter(
      (row) =>
        input.customerId !== null &&
        row.customerId === input.customerId &&
        row.commercialAgreementId === null &&
        row.serviceCategory === null,
    )
    .sort(byPriorityThenId);
  if (customerMatch[0]) {
    return {
      id: customerMatch[0].id,
      milestone: customerMatch[0].milestone,
      scope: "customer",
    };
  }

  const agreementMatch = rows
    .filter(
      (row) =>
        input.commercialAgreementId !== null &&
        row.commercialAgreementId === input.commercialAgreementId &&
        row.customerId === null &&
        row.serviceCategory === null,
    )
    .sort(byPriorityThenId);
  if (agreementMatch[0]) {
    return {
      id: agreementMatch[0].id,
      milestone: agreementMatch[0].milestone,
      scope: "agreement",
    };
  }

  if (input.serviceName !== null) {
    const lowered = input.serviceName.trim().toLowerCase();
    const serviceMatch = rows
      .filter(
        (row) =>
          row.serviceCategory !== null &&
          row.serviceCategory.trim().toLowerCase() === lowered &&
          row.customerId === null &&
          row.commercialAgreementId === null,
      )
      .sort(byPriorityThenId);
    if (serviceMatch[0]) {
      return {
        id: serviceMatch[0].id,
        milestone: serviceMatch[0].milestone,
        scope: "service",
      };
    }
  }

  const orgDefaultMatch = rows
    .filter(
      (row) =>
        row.customerId === null &&
        row.commercialAgreementId === null &&
        row.serviceCategory === null,
    )
    .sort(byPriorityThenId);
  if (orgDefaultMatch[0]) {
    return {
      id: orgDefaultMatch[0].id,
      milestone: orgDefaultMatch[0].milestone,
      scope: "organization",
    };
  }

  return FALLBACK_RULE;
}

export interface MilestoneEvaluationInput {
  event: AutomaticSendMilestone;
  ruleMilestone: AutomaticSendMilestone;
  serviceOrderAlreadySent: boolean;
  serviceOrderBlocked: boolean;
}

export interface MilestoneEvaluationResult {
  shouldSend: boolean;
  outcome: AutomaticSendOutcome;
}

/**
 * Pure milestone match. The engine never sends when:
 * - The rule says manual_only.
 * - The SO has already been sent (de-duplication).
 * - The SO is blocked from billing-readiness.
 * - The fired event doesn't match the rule's milestone.
 */
export function evaluateMilestone(
  input: MilestoneEvaluationInput,
): MilestoneEvaluationResult {
  if (input.ruleMilestone === "manual_only") {
    return { shouldSend: false, outcome: "skipped_manual_only" };
  }
  if (input.event !== input.ruleMilestone) {
    return { shouldSend: false, outcome: "skipped_milestone_not_matched" };
  }
  if (input.serviceOrderAlreadySent) {
    return { shouldSend: false, outcome: "skipped_already_sent" };
  }
  if (input.serviceOrderBlocked) {
    return { shouldSend: false, outcome: "skipped_blocked" };
  }
  return { shouldSend: true, outcome: "sent" };
}

interface AutomaticSendEvent {
  event: AutomaticSendMilestone;
  serviceOrderId: number;
  organizationId: string;
  /** The calibration whose certificate issuance raised the milestone. */
  calibrationJobId?: number;
  /**
   * Several calibrations of the order evaluated at once (the order's open
   * pairs, evaluated once a run): one audit row each, with the one outcome.
   */
  calibrationJobIds?: readonly number[];
}

function auditJobsOf(event: AutomaticSendEvent) {
  return event.calibrationJobIds
    ? { calibrationJobId: null, calibrationJobIds: event.calibrationJobIds }
    : { calibrationJobId: event.calibrationJobId ?? null };
}

type AutomaticSendInvoker = (params: {
  organizationId: string;
  serviceOrderId: number;
  actorUserId: string;
}) => Promise<{
  ok: boolean;
  /**
   * The order already had a live document when the send locked it: nothing
   * was written (`skipped_already_sent`).
   */
  alreadySent?: boolean;
  /**
   * The audit outcome when the invoker knows it better than `ok` /
   * `alreadySent` do: a document issued with no ERP integration or a failed
   * export, or a send deferred until the order is ready (non-final).
   */
  outcome?: AutomaticSendOutcome;
  summary?: Record<string, unknown> | null;
  reason?: string;
}>;

/**
 * More state of the evaluation, written on the transaction of its audit rows
 * with the outcome they record (the open-order row): neither commits without
 * the other.
 */
type AutomaticSendRecord = (
  o: OrgDb,
  outcome: AutomaticSendOutcome,
) => Promise<void>;

export interface TriggerAutomaticSendInput {
  event: AutomaticSendEvent;
  actorUserId: string;
  invoker: AutomaticSendInvoker;
  record?: AutomaticSendRecord;
}

export interface TriggerAutomaticSendResult {
  outcome: AutomaticSendOutcome;
  ruleId: number | null;
  reason: string | null;
}

/**
 * Look up the active rule for the SO, evaluate the milestone match,
 * call the invoker if allowed, write a single audit row regardless.
 *
 * The invoker is injected so tests can stub the financial-send path
 * without needing the env/scope plumbing.
 */
export async function triggerAutomaticSendForMilestone(
  input: TriggerAutomaticSendInput,
): Promise<TriggerAutomaticSendResult> {
  const so = await loadServiceOrderForRuleMatch(
    input.event.organizationId,
    input.event.serviceOrderId,
  );
  if (!so) {
    return await persistAudit({
      organizationId: input.event.organizationId,
      serviceOrderId: input.event.serviceOrderId,
      ...auditJobsOf(input.event),
      ruleId: null,
      milestone: input.event.event,
      outcome: "failed",
      actorUserId: input.actorUserId,
      reason: "service_order_not_found",
      providerResponseSummary: null,
      record: input.record,
    });
  }

  const rule = await orgDb(input.event.organizationId).transaction((o) =>
    resolveAutomaticSendRule(
      {
        organizationId: input.event.organizationId,
        customerId: so.customerId,
        commercialAgreementId: so.commercialAgreementId,
        serviceName: null,
      },
      o,
    ),
  );

  const evaluation = evaluateMilestone({
    event: input.event.event,
    ruleMilestone: rule.milestone,
    serviceOrderAlreadySent: so.alreadySent,
    serviceOrderBlocked: so.blocked,
  });

  if (!evaluation.shouldSend) {
    return await persistAudit({
      organizationId: input.event.organizationId,
      serviceOrderId: input.event.serviceOrderId,
      ...auditJobsOf(input.event),
      ruleId: rule.id,
      milestone: input.event.event,
      outcome: evaluation.outcome,
      actorUserId: input.actorUserId,
      reason: null,
      providerResponseSummary: null,
      record: input.record,
    });
  }

  // Only the send itself is caught: a failure writing the audit (below) must
  // propagate, not be recorded as a final `failed` the moment the write
  // works again — the evaluation is then retried as a whole.
  let invocation: Awaited<ReturnType<AutomaticSendInvoker>>;
  try {
    invocation = await input.invoker({
      organizationId: input.event.organizationId,
      serviceOrderId: input.event.serviceOrderId,
      actorUserId: input.actorUserId,
    });
  } catch (error) {
    return await persistAudit({
      organizationId: input.event.organizationId,
      serviceOrderId: input.event.serviceOrderId,
      ...auditJobsOf(input.event),
      ruleId: rule.id,
      milestone: input.event.event,
      // A deadlock or a dropped connection says nothing about the order:
      // evaluated again on the next run.
      outcome: isTransientDatabaseError(error) ? "deferred_retry" : "failed",
      actorUserId: input.actorUserId,
      reason: errorMessage(error),
      providerResponseSummary: null,
      record: input.record,
    });
  }
  return await persistAudit({
    organizationId: input.event.organizationId,
    serviceOrderId: input.event.serviceOrderId,
    ...auditJobsOf(input.event),
    ruleId: rule.id,
    milestone: input.event.event,
    outcome:
      invocation.outcome ??
      (invocation.ok
        ? "sent"
        : invocation.alreadySent
          ? "skipped_already_sent"
          : "failed"),
    actorUserId: input.actorUserId,
    reason: invocation.reason ?? null,
    providerResponseSummary: invocation.summary ?? null,
    record: input.record,
  });
}

interface ServiceOrderRuleMatchRow {
  customerId: number;
  commercialAgreementId: number | null;
  alreadySent: boolean;
  blocked: boolean;
}

async function loadServiceOrderForRuleMatch(
  organizationId: string,
  serviceOrderId: number,
): Promise<ServiceOrderRuleMatchRow | null> {
  const [row] = await orgDb(organizationId).transaction((o) =>
    o
      .select({
        customerId: serviceOrder.customerId,
        commercialAgreementId: commercialAgreement.id,
        billingDocumentStatus: billingDocument.status,
        status: serviceOrder.status,
      })
      .from(serviceOrder)
      .leftJoin(
        commercialAgreement,
        eq(commercialAgreement.customerId, serviceOrder.customerId),
      )
      .leftJoin(
        billingDocument,
        eq(billingDocument.id, serviceOrder.billingDocumentId),
      )
      .where(eq(serviceOrder.id, serviceOrderId))
      .limit(1),
  );

  if (!row) return null;
  return {
    customerId: row.customerId,
    commercialAgreementId: row.commercialAgreementId ?? null,
    // A fast path only: the send judges it again under the order's row lock
    // (`onlyIfUnbilled`). A voided document does not count: the order is
    // billed afresh.
    alreadySent:
      row.billingDocumentStatus !== null &&
      row.billingDocumentStatus !== "VOID",
    // Conservative: never auto-send a CANCELED SO. Other blocker checks
    // (missing customer payer, fiscal info, etc.) are evaluated downstream
    // by sendServiceOrdersToFinance; if it returns ok:false the engine
    // records that as `failed` and the operator sees it in the audit.
    blocked: row.status === "canceled",
  };
}

/**
 * Writes one automatic-send audit row (one per calibration with
 * `calibrationJobIds`) and, on the same transaction, `record` (the order's
 * open-order row): a crash or a dropped connection between them can never
 * leave an audit row that nothing evaluates again. A non-final outcome is
 * written once, not again while the pair's latest row already says the same.
 */
export async function persistAudit(params: {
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
  record?: AutomaticSendRecord | undefined;
}): Promise<TriggerAutomaticSendResult> {
  const { record, ...audit } = params;
  await orgDb(params.organizationId).transaction(async (o) => {
    await insertAutomaticSendAuditRows(o, audit);
    if (record) await record(o, params.outcome);
  });
  return {
    outcome: params.outcome,
    ruleId: params.ruleId,
    reason: params.reason,
  };
}
