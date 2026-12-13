import type { OrgDb } from "@calibra-facil/db/for-org";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import {
  billingDocument,
  customer,
  organizationUnit,
  receivableInstallment,
  serviceOrder,
} from "@calibra-facil/db/schema";
import type {
  BillingDocumentExportStatus,
  BillingDocumentStatus,
  OperationsToCashStage,
  ReceivableInstallmentStatus,
  RevenueLeakageClass,
} from "@calibra-facil/shared";
import {
  isServiceOrderBillable,
  labDaysSince,
  labDaysUntil,
} from "@calibra-facil/shared";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  evaluateOrderBlockers,
  resolveServiceOrderBillingDocumentLinks,
} from "./finance";
import {
  loadCalibrationsBilledElsewhere,
  loadServiceOrderCalibrations,
  serviceOrderBillingFacts,
} from "./job-billing-ownership";
import { buildUnitScopeCondition } from "../../lib/units";
import { classifyServiceOrder } from "./operations-to-cash";

const REVENUE_LEAKAGE_THRESHOLDS = {
  stuckReadyToBillDays: 7,
  stuckSentToFinanceDays: 3,
  stuckInvoicedDays: 30,
  longOverdueDays: 14,
  blockedTooLongDays: 7,
};

export interface RevenueLeakageInput {
  stage: OperationsToCashStage;
  isOverdue: boolean;
  isBlocked: boolean;
  completedAt: Date | null;
  sentAt: Date | null;
  issuedAt: Date | null;
  firstOverdueInstallmentDueDate: Date | null;
  lastStatusChangedAt: Date | null;
}

/** Whole laboratory days since the day a calendar date (a due/issue date) names. */
function daysSinceCalendarDate(
  day: Date,
  now: Date,
  timeZone: string | undefined,
): number {
  return -labDaysUntil(day, now, timeZone);
}

/**
 * Pure leakage evaluator. Returns every alert class that applies — an
 * SO can have multiple (e.g. LONG_OVERDUE + BLOCKED_TOO_LONG). `now`
 * is injected so tests are deterministic across CI clocks.
 */
export function evaluateRevenueLeakage(
  input: RevenueLeakageInput,
  now: Date,
  /** The laboratory's IANA time zone (the day each anchor falls on). */
  timeZone?: string,
): RevenueLeakageClass[] {
  const classes: RevenueLeakageClass[] = [];

  if (
    input.stage === "READY_TO_BILL" &&
    input.completedAt &&
    labDaysSince(input.completedAt, now, timeZone) >
      REVENUE_LEAKAGE_THRESHOLDS.stuckReadyToBillDays
  ) {
    classes.push("STUCK_READY_TO_BILL");
  }

  if (
    input.stage === "SENT_TO_FINANCE" &&
    input.sentAt &&
    labDaysSince(input.sentAt, now, timeZone) >
      REVENUE_LEAKAGE_THRESHOLDS.stuckSentToFinanceDays
  ) {
    classes.push("STUCK_SENT_TO_FINANCE");
  }

  if (
    input.stage === "INVOICED" &&
    !input.isOverdue &&
    input.issuedAt &&
    daysSinceCalendarDate(input.issuedAt, now, timeZone) >
      REVENUE_LEAKAGE_THRESHOLDS.stuckInvoicedDays
  ) {
    classes.push("STUCK_INVOICED");
  }

  if (
    input.isOverdue &&
    input.firstOverdueInstallmentDueDate &&
    daysSinceCalendarDate(input.firstOverdueInstallmentDueDate, now, timeZone) >
      REVENUE_LEAKAGE_THRESHOLDS.longOverdueDays
  ) {
    classes.push("LONG_OVERDUE");
  }

  if (
    input.isBlocked &&
    input.lastStatusChangedAt &&
    labDaysSince(input.lastStatusChangedAt, now, timeZone) >
      REVENUE_LEAKAGE_THRESHOLDS.blockedTooLongDays
  ) {
    classes.push("BLOCKED_TOO_LONG");
  }

  return classes;
}

export interface RevenueLeakageAlertItem {
  serviceOrderId: number;
  /** Opaque id the dashboard links with; the serial never reaches a URL. */
  serviceOrderPublicId: string;
  serviceOrderNumber: string;
  customer: { id: number; name: string };
  unit: { id: number; name: string };
  amountCents: number;
  currency: string;
  classes: RevenueLeakageClass[];
  ageInDays: number | null;
}

export interface RevenueLeakageSummary {
  classes: Record<RevenueLeakageClass, { count: number; totalCents: number }>;
  totalAlerts: number;
}

function emptyClassBuckets(): RevenueLeakageSummary["classes"] {
  return {
    STUCK_READY_TO_BILL: { count: 0, totalCents: 0 },
    STUCK_SENT_TO_FINANCE: { count: 0, totalCents: 0 },
    STUCK_INVOICED: { count: 0, totalCents: 0 },
    LONG_OVERDUE: { count: 0, totalCents: 0 },
    BLOCKED_TOO_LONG: { count: 0, totalCents: 0 },
  };
}

export function summarizeRevenueLeakage(
  alerts: ReadonlyArray<RevenueLeakageAlertItem>,
): RevenueLeakageSummary {
  const summary: RevenueLeakageSummary = {
    classes: emptyClassBuckets(),
    totalAlerts: 0,
  };
  for (const alert of alerts) {
    if (alert.classes.length === 0) continue;
    summary.totalAlerts += 1;
    for (const cls of alert.classes) {
      summary.classes[cls].count += 1;
      summary.classes[cls].totalCents += alert.amountCents;
    }
  }
  return summary;
}

export interface BuildRevenueLeakageInput {
  organizationId: string;
  scope: Parameters<typeof buildUnitScopeCondition>[1];
  now?: Date;
}

export interface RevenueLeakageEnvelope {
  summary: RevenueLeakageSummary;
  alerts: RevenueLeakageAlertItem[];
}

const MAX_ROWS = 500;

export async function buildRevenueLeakage(
  input: BuildRevenueLeakageInput,
  // The caller's org-bound handle, when it is inside a transaction already.
  executor: OrgDb,
): Promise<RevenueLeakageEnvelope> {
  return readRevenueLeakage(executor, input);
}

async function readRevenueLeakage(
  o: OrgDb,
  input: BuildRevenueLeakageInput,
): Promise<RevenueLeakageEnvelope> {
  const now = input.now ?? new Date();
  const timeZone = await readLabTimeZone(o, input.organizationId);

  const orders = await o
    .select({
      id: serviceOrder.id,
      publicId: serviceOrder.publicId,
      number: serviceOrder.serviceOrderNumber,
      status: serviceOrder.status,
      closingReason: serviceOrder.closingReason,
      customerId: customer.id,
      customerName: customer.name,
      taxId: customer.taxId,
      email: customer.email,
      address: customer.address,
      unitId: organizationUnit.id,
      unitName: organizationUnit.name,
      amountApprovedCents: serviceOrder.totalApprovedCents,
      currency: serviceOrder.currency,
      evaluationFeeApplied: serviceOrder.evaluationFeeApplied,
      evaluationFeeCents: serviceOrder.evaluationFeeCents,
      billingDocumentId: serviceOrder.billingDocumentId,
      deliveredAt: serviceOrder.deliveredAt,
      readyAt: serviceOrder.readyAt,
      updatedAt: serviceOrder.updatedAt,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(serviceOrder.customerId, customer.id))
    .innerJoin(organizationUnit, eq(serviceOrder.unitId, organizationUnit.id))
    .where(
      and(
        eq(serviceOrder.organizationId, input.organizationId),
        buildUnitScopeCondition(serviceOrder.unitId, input.scope),
      ),
    )
    .orderBy(desc(serviceOrder.updatedAt))
    .limit(MAX_ROWS);

  const billable = orders.filter((row) =>
    isServiceOrderBillable(row.status, row.closingReason),
  );
  if (billable.length === 0) {
    return { summary: summarizeRevenueLeakage([]), alerts: [] };
  }

  const orderIds = billable.map((row) => row.id);

  // The calibrations of each order, opened from it or linked to it (spec
  // §3.6): the order's document charges them, so they gate and price it.
  const calibrationsByOrder = await loadServiceOrderCalibrations(
    o,
    input.organizationId,
    orderIds,
  );

  const resolvedDocumentLinks = await resolveServiceOrderBillingDocumentLinks(
    billable.map((row) => ({
      serviceOrderId: row.id,
      directBillingDocumentId: row.billingDocumentId,
    })),
    input.organizationId,
    o,
  );
  // A calibration billed alone (or by another order) keeps the order from
  // billing until that document is voided: the order reads BLOCKED naming it.
  const billedElsewhereByOrder = await loadCalibrationsBilledElsewhere(
    o,
    input.organizationId,
    calibrationsByOrder,
  );

  const billingDocumentIds = Array.from(
    new Set(
      Array.from(resolvedDocumentLinks.values()).map((link) => link.documentId),
    ),
  );

  const docRows = billingDocumentIds.length
    ? await o
        .select({
          id: billingDocument.id,
          status: billingDocument.status,
          exportStatus: billingDocument.exportStatus,
          issueDate: billingDocument.issueDate,
          updatedAt: billingDocument.updatedAt,
        })
        .from(billingDocument)
        .where(
          and(
            eq(billingDocument.organizationId, input.organizationId),
            inArray(billingDocument.id, billingDocumentIds),
          ),
        )
    : [];

  const docInfoMap = new Map<
    number,
    {
      status: BillingDocumentStatus;
      exportStatus: BillingDocumentExportStatus;
      issueDate: Date | null;
      updatedAt: Date | null;
    }
  >();
  for (const row of docRows) {
    docInfoMap.set(row.id, {
      status: row.status,
      exportStatus: row.exportStatus,
      issueDate: row.issueDate,
      updatedAt: row.updatedAt,
    });
  }

  const installmentRows = billingDocumentIds.length
    ? await o
        .select({
          documentId: receivableInstallment.documentId,
          status: receivableInstallment.status,
          dueDate: receivableInstallment.dueDate,
        })
        .from(receivableInstallment)
        .where(inArray(receivableInstallment.documentId, billingDocumentIds))
    : [];

  const installmentsByDoc = new Map<
    number,
    Array<{ status: ReceivableInstallmentStatus; dueDate: Date }>
  >();
  for (const row of installmentRows) {
    const list = installmentsByDoc.get(row.documentId) ?? [];
    list.push({ status: row.status, dueDate: row.dueDate });
    installmentsByDoc.set(row.documentId, list);
  }

  const alerts: RevenueLeakageAlertItem[] = [];

  for (const order of billable) {
    const facts = serviceOrderBillingFacts(
      order,
      calibrationsByOrder.get(order.id) ?? [],
    );
    const existingDoc = resolvedDocumentLinks.get(order.id) ?? null;
    const docInfo = existingDoc
      ? (docInfoMap.get(existingDoc.documentId) ?? null)
      : null;
    const installments = existingDoc
      ? (installmentsByDoc.get(existingDoc.documentId) ?? [])
      : [];
    const amountCents = facts.amountCents;

    const blockers = existingDoc
      ? []
      : evaluateOrderBlockers({
          customer: {
            taxId: order.taxId,
            email: order.email,
            address: order.address,
          },
          certificateJobStatuses: facts.certificateJobStatuses,
          amountCents,
          unpricedCalibrationCount: facts.unpricedCalibrationCount,
          calibrationsBilledElsewhere:
            billedElsewhereByOrder.get(order.id) ?? [],
          currencyConflict: facts.currencyConflict,
        });

    const classification = classifyServiceOrder({
      hasBillingDocument: existingDoc !== null,
      billingDocumentStatus: docInfo?.status ?? null,
      billingDocumentExportStatus: docInfo?.exportStatus ?? null,
      installmentStatuses: installments.map((i) => i.status),
      blockers,
    });

    const firstOverdue = installments
      .filter((i) => i.status === "OVERDUE")
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0];

    const classes = evaluateRevenueLeakage(
      {
        stage: classification.stage,
        isOverdue: classification.isOverdue,
        isBlocked: classification.isBlocked,
        completedAt: order.deliveredAt ?? order.readyAt ?? null,
        sentAt: docInfo?.updatedAt ?? null,
        issuedAt: docInfo?.issueDate ?? null,
        firstOverdueInstallmentDueDate: firstOverdue?.dueDate ?? null,
        lastStatusChangedAt: order.updatedAt ?? null,
      },
      now,
      timeZone,
    );

    if (classes.length === 0) continue;

    // Age signal: pick the most relevant timestamp for the displayed
    // "há N dias" badge — overdue rules > completed > generic update.
    // The due and issue dates are calendar dates (aged by the day they name);
    // the other anchors are instants (aged by the laboratory day they fell on).
    const ageInDays = classes.includes("LONG_OVERDUE")
      ? firstOverdue
        ? daysSinceCalendarDate(firstOverdue.dueDate, now, timeZone)
        : null
      : classes.includes("STUCK_INVOICED")
        ? docInfo?.issueDate
          ? daysSinceCalendarDate(docInfo.issueDate, now, timeZone)
          : null
        : (() => {
            const anchor = classes.includes("STUCK_SENT_TO_FINANCE")
              ? docInfo?.updatedAt
              : (order.deliveredAt ?? order.readyAt ?? null);
            return anchor ? labDaysSince(anchor, now, timeZone) : null;
          })();

    alerts.push({
      serviceOrderId: order.id,
      serviceOrderPublicId: order.publicId,
      serviceOrderNumber: order.number,
      customer: { id: order.customerId, name: order.customerName },
      unit: { id: order.unitId, name: order.unitName },
      amountCents,
      currency: facts.currency,
      classes,
      ageInDays,
    });
  }

  return {
    summary: summarizeRevenueLeakage(alerts),
    alerts,
  };
}
