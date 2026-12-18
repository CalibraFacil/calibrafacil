import {
  sendServiceOrderCustomerEmail,
  getLabEmailBrand,
} from "@calibra-facil/notifications";
import type { ServiceOrderCustomerEmailResult } from "@calibra-facil/notifications";
import {
  QuoteRejectedEmail,
  quoteRejectedEmailSubject,
} from "@calibra-facil/email";
import { reportServerError } from "../../../lib/observability";

export interface OrcamentoRecusadoEmailDispatchInput {
  serviceOrderId: number;
  quoteId: number;
  serviceOrderNumber: string;
  organizationId: string;
  publicId: string;
  customerId: number;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
  customerName: string;
  customerEmail: string | null | undefined;
  rejectionReason?: string | null;
}

export async function dispatchOrcamentoRecusadoEmail(
  input: OrcamentoRecusadoEmailDispatchInput,
): Promise<ServiceOrderCustomerEmailResult> {
  try {
    const brand = await getLabEmailBrand(input.organizationId);

    return await sendServiceOrderCustomerEmail({
      serviceOrder: {
        id: input.serviceOrderId,
        publicId: input.publicId,
        organizationId: input.organizationId,
        customerId: input.customerId,
        serviceOrderNumber: input.serviceOrderNumber,
        clientContactSnapshot: input.clientContactSnapshot,
      },
      customer: {
        id: input.customerId,
        name: input.customerName,
        email: input.customerEmail,
      },
      brand,
      subject: (locale) =>
        quoteRejectedEmailSubject(locale, input.serviceOrderNumber),
      renderEmail: (ctx) =>
        QuoteRejectedEmail({
          locale: ctx.locale,
          brand: ctx.brand,
          serviceOrderNumber: input.serviceOrderNumber,
          customerName: input.customerName,
          rejectionReason: input.rejectionReason,
        }),
    });
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        email: "quote-rejected",
        serviceOrderId: String(input.serviceOrderId),
      },
    });
    return { sent: false, error: String(error) };
  }
}
