import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  financialAuditLog,
  paymentReceipt,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

/**
 * What the ERP payment polls (Conta Azul, Omie) share once they matched a
 * remote installment to one of ours: the document status its installments add
 * up to, and the receipt of a payment the ERP recorded. Both run inside the
 * poll's per-item org-bound transaction.
 */

/** The billing document status its installments add up to after a sync. */
export async function getDocumentStatusAfterInstallmentUpdate(
  o: OrgDb,
  documentId: number,
) {
  const installments = await o
    .select({ status: receivableInstallment.status })
    .from(receivableInstallment)
    .where(eq(receivableInstallment.documentId, documentId));

  if (
    installments.length > 0 &&
    installments.every((row) => row.status === "PAID")
  ) {
    return "PAID" as const;
  }
  if (installments.some((row) => row.status === "OVERDUE")) {
    return "OVERDUE" as const;
  }
  if (
    installments.length > 0 &&
    installments.every((row) => row.status === "VOID")
  ) {
    return "VOID" as const;
  }

  return "ISSUED" as const;
}

/**
 * The receipt of a payment an ERP recorded, keyed by (installment, reference)
 * so a repeated poll updates it instead of adding another. A new receipt is
 * audited (`auditAction`).
 */
export async function upsertRemotePaymentReceipt(
  o: OrgDb,
  params: {
    organizationId: string;
    recordedBy: string;
    installmentId: number;
    remoteInstallmentId: string;
    receivedAt: Date;
    amountCents: number;
    paymentMethod: NonNullable<
      typeof paymentReceipt.$inferInsert.paymentMethod
    >;
    reference: string;
    /** e.g. "Reconciliado automaticamente pela Conta Azul". */
    note: string;
    /** e.g. "receipt.reconciled.conta_azul". */
    auditAction: string;
  },
) {
  const [existing] = await o
    .select({ id: paymentReceipt.id })
    .from(paymentReceipt)
    .where(
      and(
        eq(paymentReceipt.installmentId, params.installmentId),
        eq(paymentReceipt.reference, params.reference),
      ),
    )
    .limit(1);

  if (existing) {
    await o
      .update(paymentReceipt)
      .set({
        receivedAt: params.receivedAt,
        amountCents: params.amountCents,
        paymentMethod: params.paymentMethod,
        notes: params.note,
        updatedAt: new Date(),
      })
      .where(eq(paymentReceipt.id, existing.id));
    return existing.id;
  }

  const [created] = await o
    .insert(paymentReceipt)
    .values({
      organizationId: params.organizationId,
      installmentId: params.installmentId,
      recordedBy: params.recordedBy,
      receivedAt: params.receivedAt,
      amountCents: params.amountCents,
      paymentMethod: params.paymentMethod,
      reference: params.reference,
      notes: params.note,
    })
    .returning();

  await o.insert(financialAuditLog).values({
    organizationId: params.organizationId,
    entityType: "receipt",
    entityId: String(created?.id ?? params.installmentId),
    action: params.auditAction,
    changes: {
      installmentId: params.installmentId,
      remoteInstallmentId: params.remoteInstallmentId,
      amountCents: params.amountCents,
      paymentMethod: params.paymentMethod,
      receivedAt: params.receivedAt.toISOString(),
    },
    performedBy: params.recordedBy,
    reason: params.note,
  });

  return created?.id ?? null;
}
