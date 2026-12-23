import { systemDb as ownerDb } from "@calibra-facil/db";
import {
  billingDocument,
  calibrationJob,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";

import { LAB_ID, numberField, recordOf } from "./api";
import type { SeedContext } from "./context";
import type { CustomerIds } from "./customers";
import { calendarDay } from "./dates";
import type { SeedJob } from "./jobs";

const DAY_MS = 86_400_000;

type InvoiceSpec = {
  customerCode: string;
  jobs: number;
  outcome: "paid" | "open" | "overdue" | "draft";
  issuedDaysAgo: number;
  dueInDays: number;
  notes: string;
};

const INVOICES: readonly InvoiceSpec[] = [
  {
    customerCode: "LCB",
    jobs: 3,
    outcome: "paid",
    issuedDaysAgo: 38,
    dueInDays: -10,
    notes: "Calibrações do plano de metrologia do trimestre.",
  },
  {
    customerCode: "MHA",
    jobs: 2,
    outcome: "open",
    issuedDaysAgo: 4,
    dueInDays: 24,
    notes: "Calibrações dos dinamômetros da linha de montagem.",
  },
  {
    customerCode: "LES",
    jobs: 1,
    outcome: "overdue",
    issuedDaysAgo: 41,
    dueInDays: -11,
    notes: "Calibração solicitada antes da auditoria da acreditação.",
  },
  {
    customerCode: "FIR",
    jobs: 2,
    outcome: "draft",
    issuedDaysAgo: 0,
    dueInDays: 28,
    notes: "Calibrações das balanças analíticas do controle de qualidade.",
  },
];

function documentData(body: unknown): Record<string, unknown> {
  return recordOf(recordOf(body, "response").data, "document");
}

async function issuedJobIds(jobIds: readonly number[]): Promise<Set<number>> {
  if (jobIds.length === 0) return new Set();
  const rows = await ownerDb
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        inArray(calibrationJob.id, [...jobIds]),
        eq(calibrationJob.status, "APPROVED"),
      ),
    );
  return new Set(rows.map((row) => row.id));
}

export async function seedInvoices(
  ctx: SeedContext,
  jobs: readonly SeedJob[],
  customerIds: CustomerIds,
): Promise<void> {
  const [existing] = await ownerDb
    .select({ id: billingDocument.id })
    .from(billingDocument)
    .where(eq(billingDocument.organizationId, LAB_ID))
    .limit(1);
  if (existing) {
    ctx.log("  invoices: already there");
    return;
  }

  const approved = jobs
    .filter((job) => job.planned.final === "APPROVED")
    .slice()
    .toSorted(
      (a, b) =>
        (a.planned.decidedAt?.getTime() ?? 0) -
        (b.planned.decidedAt?.getTime() ?? 0),
    );
  const billable = await issuedJobIds(approved.map((job) => job.jobId));

  for (const spec of INVOICES) {
    const customerId = customerIds.get(spec.customerCode);
    const picked = approved
      .filter((job) => job.customerId === customerId && billable.has(job.jobId))
      .slice(0, spec.jobs);
    if (picked.length === 0) {
      throw new Error(
        `No approved calibration to invoice ${spec.customerCode}`,
      );
    }
    for (const job of picked) billable.delete(job.jobId);

    const due = new Date(ctx.now.getTime() + spec.dueInDays * DAY_MS);
    const created = documentData(
      await ctx.api.call("owner", "POST", "/api/finance/documents", {
        mode: picked.length > 1 ? "consolidated" : "single",
        jobIds: picked.map((job) => job.jobId),
        dueDate: calendarDay(
          spec.outcome === "draft" || spec.dueInDays > 0
            ? due
            : new Date(ctx.now.getTime() + 30 * DAY_MS),
        ),
        notes: spec.notes,
      }),
    );
    const documentId = numberField(created, "id");
    if (spec.outcome === "draft") {
      ctx.log(`  invoice draft for ${spec.customerCode}`);
      continue;
    }

    const issued = documentData(
      await ctx.api.call(
        "owner",
        "POST",
        `/api/finance/documents/${documentId}/issue`,
        {},
      ),
    );
    const issueDate = new Date(ctx.now.getTime() - spec.issuedDaysAgo * DAY_MS);
    await ownerDb
      .update(billingDocument)
      .set({ issueDate, dueDate: due, createdAt: issueDate })
      .where(eq(billingDocument.id, documentId));
    await ownerDb
      .update(receivableInstallment)
      .set({ dueDate: due })
      .where(eq(receivableInstallment.documentId, documentId));

    if (spec.outcome === "paid") {
      const [installment] = await ownerDb
        .select({
          id: receivableInstallment.id,
          amountCents: receivableInstallment.amountCents,
        })
        .from(receivableInstallment)
        .where(eq(receivableInstallment.documentId, documentId))
        .limit(1);
      if (!installment)
        throw new Error(`Invoice ${documentId} has no installment`);
      await ctx.api.call(
        "owner",
        "POST",
        `/api/finance/installments/${installment.id}/receive`,
        {
          amountCents: installment.amountCents,
          paymentMethod: "PIX",
          receivedAt: new Date(due.getTime() - 2 * DAY_MS).toISOString(),
          reference: "PIX recebido na conta do laboratório",
        },
      );
    }
    ctx.log(
      `  invoice ${String(issued.documentNumber)} for ${spec.customerCode} -> ${spec.outcome}`,
    );
  }
}
