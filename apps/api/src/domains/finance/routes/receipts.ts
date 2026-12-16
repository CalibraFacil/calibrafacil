import { createRouter } from "../../../server/router";
import { financeEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  BILLING_DOCUMENT_MACHINE,
  RECEIVABLE_INSTALLMENT_MACHINE,
} from "@calibra-facil/schemas/machines";

import {
  billingDocument,
  customer,
  paymentReceipt,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { type AuthVariables } from "../../../middleware/permission";
import { invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { buildUnitScopeCondition } from "../../../lib/units";
import { requestActor } from "../../../middleware/request-actor";

const RECEIPTS_PREFIX = "/api/finance/receipts";

export const financeReceiptsRouter = createRouter<{
  Variables: AuthVariables;
}>();
mount(
  financeReceiptsRouter,
  RECEIPTS_PREFIX,
  financeEndpoints.listReceipts,
  async (c, { query }) => {
    const member = c.get("member");
    const conditions = [
      eq(billingDocument.organizationId, member.organizationId),
      buildUnitScopeCondition(billingDocument.unitId, member),
    ];
    if (query.status) {
      conditions.push(eq(receivableInstallment.status, query.status));
    }
    if (query.query) {
      const search = or(
        ilike(billingDocument.documentNumber, `%${query.query}%`),
        ilike(customer.name, `%${query.query}%`),
      );
      if (search) conditions.push(search);
    }
    const where = and(...conditions);
    const settled = sql<boolean>`${receivableInstallment.status} in ('PAID', 'VOID')`;

    const { data, summary } = await orgDb(member.organizationId).transaction(
      async (o) => {
        const [summary] = await o
          .select({
            total: count(),
            overdueCents: sql<number>`coalesce(sum(${receivableInstallment.amountCents}) filter (where ${receivableInstallment.status} = 'OVERDUE'), 0)::int`,
          })
          .from(receivableInstallment)
          .innerJoin(
            billingDocument,
            eq(receivableInstallment.documentId, billingDocument.id),
          )
          .innerJoin(customer, eq(billingDocument.customerId, customer.id))
          .where(where);
        const data = await o
          .select({
            installmentId: receivableInstallment.id,
            documentId: billingDocument.id,
            documentNumber: billingDocument.documentNumber,
            documentStatus: billingDocument.status,
            customerName: customer.name,
            dueDate: receivableInstallment.dueDate,
            amountCents: receivableInstallment.amountCents,
            currency: receivableInstallment.currency,
            installmentStatus: receivableInstallment.status,
            paidAt: receivableInstallment.paidAt,
            paymentMethod: receivableInstallment.paymentMethod,
            paymentReference: receivableInstallment.paymentReference,
          })
          .from(receivableInstallment)
          .innerJoin(
            billingDocument,
            eq(receivableInstallment.documentId, billingDocument.id),
          )
          .innerJoin(customer, eq(billingDocument.customerId, customer.id))
          .where(where)
          .orderBy(
            settled,
            desc(receivableInstallment.dueDate),
            desc(receivableInstallment.id),
          )
          .limit(query.limit);
        return { data, summary };
      },
    );

    return {
      data,
      window: {
        total: summary?.total ?? 0,
        limit: query.limit,
        overdueCents: summary?.overdueCents ?? 0,
      },
    };
  },
);

const INSTALLMENTS_PREFIX = "/api/finance/installments";

export const financeInstallmentsRouter = createRouter<{
  Variables: AuthVariables;
}>();
mount(
  financeInstallmentsRouter,
  INSTALLMENTS_PREFIX,
  financeEndpoints.receiveInstallment,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const installmentId = params.id;

    const receivedAt = input.receivedAt
      ? new Date(input.receivedAt)
      : new Date();

    const receipt = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [installment] = await ctx.o
          .select({
            id: receivableInstallment.id,
            amountCents: receivableInstallment.amountCents,
            status: receivableInstallment.status,
            documentId: billingDocument.id,
            documentStatus: billingDocument.status,
          })
          .from(receivableInstallment)
          .innerJoin(
            billingDocument,
            eq(receivableInstallment.documentId, billingDocument.id),
          )
          .where(
            and(
              eq(receivableInstallment.id, installmentId),
              eq(billingDocument.organizationId, member.organizationId),
              buildUnitScopeCondition(billingDocument.unitId, member),
            ),
          )
          .limit(1)
          .for("update");

        if (!installment) {
          throw notFound("installment_not_found", "Parcela não encontrada");
        }

        if (
          !RECEIVABLE_INSTALLMENT_MACHINE.canTransition(
            installment.status,
            "pay",
          )
        ) {
          throw invalid(
            "installment_not_receivable",
            "Parcela não pode ser baixada",
          );
        }

        if (
          !BILLING_DOCUMENT_MACHINE.canTransition(
            installment.documentStatus,
            "record_payment",
          )
        ) {
          throw invalid(
            "installment_document_not_issued",
            "Só um documento emitido e não anulado recebe baixa",
          );
        }

        if (input.amountCents !== installment.amountCents) {
          throw invalid(
            "installment_partial_receipt_unsupported",
            "O MVP aceita apenas baixa integral do valor em aberto",
          );
        }

        const [createdReceipt] = await ctx.o
          .insert(paymentReceipt)
          .values({
            organizationId: member.organizationId,
            installmentId,
            recordedBy: ctx.actor.userId,
            receivedAt,
            amountCents: input.amountCents,
            paymentMethod: input.paymentMethod,
            reference: input.reference?.trim() || null,
            notes: input.notes?.trim() || null,
          })
          .returning();

        await ctx.o
          .update(receivableInstallment)
          .set({
            status: RECEIVABLE_INSTALLMENT_MACHINE.requireTargetOf(
              installment.status,
              "pay",
            ),
            paidAt: receivedAt,
            paymentMethod: input.paymentMethod,
            paymentReference: input.reference?.trim() || null,
            updatedAt: new Date(),
          })
          .where(eq(receivableInstallment.id, installmentId));

        await ctx.o
          .update(billingDocument)
          .set({
            status: BILLING_DOCUMENT_MACHINE.requireTargetOf(
              installment.documentStatus,
              "record_payment",
            ),
            updatedAt: new Date(),
            updatedBy: ctx.actor.userId,
          })
          .where(eq(billingDocument.id, installment.documentId));

        await ctx.audit(
          "financialReceipt",
          createdReceipt?.id ?? installmentId,
          {
            action: "receipt.record",
            changes: {
              installmentId,
              amountCents: input.amountCents,
              paymentMethod: input.paymentMethod,
              receivedAt: receivedAt.toISOString(),
            },
            reason: input.notes?.trim() || null,
          },
        );

        if (!createdReceipt) throw new Error("Falha ao registrar recebimento");
        return createdReceipt;
      },
    );

    return { data: receipt };
  },
);
