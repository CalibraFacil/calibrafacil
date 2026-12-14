import { customer } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { sendServiceOrderEmailOnce } from "./service-order-email-once";
import { dispatchOrcamentoAprovadoEmail } from "./orcamento-aprovado-email-dispatch";
import { dispatchOrcamentoRecusadoEmail } from "./orcamento-recusado-email-dispatch";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";

interface QuoteEmailOrderContext {
  organizationId: string;
  serviceOrderNumber: string;
  publicId: string;
  customerId: number;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
}

export interface DispatchApprovedQuoteEmailOnceInput {
  serviceOrderId: number;
  quoteId: number;
  totalApprovedCents: number;
  order: QuoteEmailOrderContext;
}

export interface DispatchApprovedQuoteEmailOncePortalInput {
  serviceOrderId: number;
  quoteId: number;
  totalApprovedCents: number;
  order: QuoteEmailOrderContext;
  customerName: string;
  customerEmail: string | null | undefined;
}

export interface DispatchRejectedQuoteEmailOnceInput {
  serviceOrderId: number;
  quoteId: number;
  rejectionReason: string | null | undefined;
  order: QuoteEmailOrderContext;
}

export interface DispatchRejectedQuoteEmailOncePortalInput {
  serviceOrderId: number;
  quoteId: number;
  rejectionReason: string | null | undefined;
  order: QuoteEmailOrderContext;
  customerName: string;
  customerEmail: string | null | undefined;
}

export function dispatchApprovedQuoteEmailOnce(
  input: DispatchApprovedQuoteEmailOnceInput,
): void {
  void (async () => {
    try {
      const [customerRow] = await orgDb(input.order.organizationId).transaction(
        (o) =>
          o
            .select({ name: customer.name, email: customer.email })
            .from(customer)
            .where(
              and(
                eq(customer.id, input.order.customerId),
                eq(customer.labOrganizationId, input.order.organizationId),
              ),
            )
            .limit(1),
      );

      await sendServiceOrderEmailOnce({
        organizationId: input.order.organizationId,
        serviceOrderId: input.serviceOrderId,
        eventKey: `orcamento_approved:${input.quoteId}`,
        dispatch: () =>
          dispatchOrcamentoAprovadoEmail({
            serviceOrderId: input.serviceOrderId,
            quoteId: input.quoteId,
            serviceOrderNumber: input.order.serviceOrderNumber,
            organizationId: input.order.organizationId,
            publicId: input.order.publicId,
            customerId: input.order.customerId,
            clientContactSnapshot: input.order.clientContactSnapshot,
            customerName: customerRow?.name ?? "",
            customerEmail: customerRow?.email ?? null,
            totalApprovedCents: input.totalApprovedCents,
          }),
      });
    } catch (error) {
      reportServerError(error, {
        surface: "service-order-email",
        tags: {
          step: "dispatchApprovedQuoteEmailOnce",
          serviceOrderId: String(input.serviceOrderId),
        },
      });
    }
  })();
}

export function dispatchApprovedQuoteEmailOncePortal(
  input: DispatchApprovedQuoteEmailOncePortalInput,
): void {
  void (async () => {
    try {
      await sendServiceOrderEmailOnce({
        organizationId: input.order.organizationId,
        serviceOrderId: input.serviceOrderId,
        eventKey: `orcamento_approved:${input.quoteId}`,
        dispatch: () =>
          dispatchOrcamentoAprovadoEmail({
            serviceOrderId: input.serviceOrderId,
            quoteId: input.quoteId,
            serviceOrderNumber: input.order.serviceOrderNumber,
            organizationId: input.order.organizationId,
            publicId: input.order.publicId,
            customerId: input.order.customerId,
            clientContactSnapshot: input.order.clientContactSnapshot,
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            totalApprovedCents: input.totalApprovedCents,
          }),
      });
    } catch (error) {
      reportServerError(error, {
        surface: "service-order-email",
        tags: {
          step: "dispatchApprovedQuoteEmailOncePortal",
          serviceOrderId: String(input.serviceOrderId),
        },
      });
    }
  })();
}

export function dispatchRejectedQuoteEmailOnce(
  input: DispatchRejectedQuoteEmailOnceInput,
): void {
  void (async () => {
    try {
      const [customerRow] = await orgDb(input.order.organizationId).transaction(
        (o) =>
          o
            .select({ name: customer.name, email: customer.email })
            .from(customer)
            .where(
              and(
                eq(customer.id, input.order.customerId),
                eq(customer.labOrganizationId, input.order.organizationId),
              ),
            )
            .limit(1),
      );

      await sendServiceOrderEmailOnce({
        organizationId: input.order.organizationId,
        serviceOrderId: input.serviceOrderId,
        eventKey: `orcamento_rejected:${input.quoteId}`,
        dispatch: () =>
          dispatchOrcamentoRecusadoEmail({
            serviceOrderId: input.serviceOrderId,
            quoteId: input.quoteId,
            serviceOrderNumber: input.order.serviceOrderNumber,
            organizationId: input.order.organizationId,
            publicId: input.order.publicId,
            customerId: input.order.customerId,
            clientContactSnapshot: input.order.clientContactSnapshot,
            customerName: customerRow?.name ?? "",
            customerEmail: customerRow?.email ?? null,
            rejectionReason: input.rejectionReason ?? null,
          }),
      });
    } catch (error) {
      reportServerError(error, {
        surface: "service-order-email",
        tags: {
          step: "dispatchRejectedQuoteEmailOnce",
          serviceOrderId: String(input.serviceOrderId),
        },
      });
    }
  })();
}

export function dispatchRejectedQuoteEmailOncePortal(
  input: DispatchRejectedQuoteEmailOncePortalInput,
): void {
  void (async () => {
    try {
      await sendServiceOrderEmailOnce({
        organizationId: input.order.organizationId,
        serviceOrderId: input.serviceOrderId,
        eventKey: `orcamento_rejected:${input.quoteId}`,
        dispatch: () =>
          dispatchOrcamentoRecusadoEmail({
            serviceOrderId: input.serviceOrderId,
            quoteId: input.quoteId,
            serviceOrderNumber: input.order.serviceOrderNumber,
            organizationId: input.order.organizationId,
            publicId: input.order.publicId,
            customerId: input.order.customerId,
            clientContactSnapshot: input.order.clientContactSnapshot,
            customerName: input.customerName,
            customerEmail: input.customerEmail,
            rejectionReason: input.rejectionReason ?? null,
          }),
      });
    } catch (error) {
      reportServerError(error, {
        surface: "service-order-email",
        tags: {
          step: "dispatchRejectedQuoteEmailOncePortal",
          serviceOrderId: String(input.serviceOrderId),
        },
      });
    }
  })();
}
