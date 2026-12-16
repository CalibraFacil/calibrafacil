import {
  customer,
  serviceOrder,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { formatMoney } from "@calibra-facil/shared/format";
import { getRecipientsByRole } from "../delivery";
import { inOrg } from "../lab-scope";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

const QUOTE_RECIPIENT_ROLES = ["owner", "admin", "operator"];

async function getQuoteDecision(
  organizationId: string,
  serviceOrderId: number,
  quoteId: number,
) {
  const [row] = await inOrg(organizationId, (o) =>
    o
      .select({
        serviceOrderNumber: serviceOrder.serviceOrderNumber,
        currency: serviceOrder.currency,
        totalApprovedCents: serviceOrder.totalApprovedCents,
        customerName: customer.name,
        rejectionReason: serviceOrderQuote.rejectionReason,
      })
      .from(serviceOrderQuote)
      .innerJoin(
        serviceOrder,
        eq(serviceOrderQuote.serviceOrderId, serviceOrder.id),
      )
      .innerJoin(customer, eq(serviceOrder.customerId, customer.id))
      .where(
        and(
          eq(serviceOrderQuote.id, quoteId),
          eq(serviceOrder.id, serviceOrderId),
          eq(serviceOrder.organizationId, organizationId),
        ),
      )
      .limit(1),
  );
  return row ?? null;
}

export const serviceOrderRecipes = {
  async *SERVICE_ORDER_QUOTE_APPROVED({
    serviceOrderId,
    quoteId,
    organizationId,
  }) {
    const decision = await getQuoteDecision(
      organizationId,
      serviceOrderId,
      quoteId,
    );
    if (!decision) return;

    const recipients = await getRecipientsByRole(
      organizationId,
      QUOTE_RECIPIENT_ROLES,
    );
    const actionUrl = await recordPath(
      organizationId,
      "service-orders",
      serviceOrderId,
    );
    const total = formatMoney(decision.totalApprovedCents, decision.currency);

    for (const recipientUserId of recipients) {
      yield {
        recipientUserId,
        organizationId,
        type: "SERVICE_ORDER_QUOTE_APPROVED",
        priority: "HIGH",
        title: "Orçamento aprovado pelo cliente",
        message: `${decision.customerName} aprovou o orçamento da ${decision.serviceOrderNumber} (${total}).`,
        relatedEntity: {
          entityType: "service_order",
          entityId: serviceOrderId,
        },
        actionUrl,
      };
    }
  },

  async *SERVICE_ORDER_QUOTE_REJECTED({
    serviceOrderId,
    quoteId,
    organizationId,
  }) {
    const decision = await getQuoteDecision(
      organizationId,
      serviceOrderId,
      quoteId,
    );
    if (!decision) return;

    const recipients = await getRecipientsByRole(
      organizationId,
      QUOTE_RECIPIENT_ROLES,
    );
    const actionUrl = await recordPath(
      organizationId,
      "service-orders",
      serviceOrderId,
    );
    const reason = decision.rejectionReason?.trim();

    for (const recipientUserId of recipients) {
      yield {
        recipientUserId,
        organizationId,
        type: "SERVICE_ORDER_QUOTE_REJECTED",
        priority: "HIGH",
        title: "Orçamento recusado pelo cliente",
        message: reason
          ? `${decision.customerName} recusou o orçamento da ${decision.serviceOrderNumber}. Motivo: ${reason}`
          : `${decision.customerName} recusou o orçamento da ${decision.serviceOrderNumber}.`,
        relatedEntity: {
          entityType: "service_order",
          entityId: serviceOrderId,
        },
        actionUrl,
      };
    }
  },
} satisfies Partial<NotificationRecipes>;
