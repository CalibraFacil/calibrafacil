import {
  sendServiceOrderCustomerEmail,
  getLabEmailBrand,
} from "@calibra-facil/notifications";
import type { ServiceOrderCustomerEmailResult } from "@calibra-facil/notifications";
import {
  QuoteApprovedEmail,
  quoteApprovedEmailSubject,
} from "@calibra-facil/email";
import { reportServerError } from "../../../lib/observability";

export interface OrcamentoAprovadoEmailDispatchInput {
  serviceOrderId: number;
  quoteId: number;
  serviceOrderNumber: string;
  organizationId: string;
  publicId: string;
  customerId: number;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
  customerName: string;
  customerEmail: string | null | undefined;
  totalApprovedCents: number;
  acceptedOptionals?: { description: string; totalPriceCents: number }[];
  optionalsOffered?: number;
  currency?: string;
}

export async function dispatchOrcamentoAprovadoEmail(
  input: OrcamentoAprovadoEmailDispatchInput,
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
        quoteApprovedEmailSubject(locale, input.serviceOrderNumber),
      renderEmail: (ctx) =>
        QuoteApprovedEmail({
          locale: ctx.locale,
          brand: ctx.brand,
          serviceOrderNumber: input.serviceOrderNumber,
          customerName: input.customerName,
          totalApprovedCents: input.totalApprovedCents,
          acceptedOptionals: input.acceptedOptionals,
          optionalsOffered: input.optionalsOffered,
          currency: input.currency,
        }),
    });
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        email: "quote-approved",
        serviceOrderId: String(input.serviceOrderId),
      },
    });
    return { sent: false, error: String(error) };
  }
}
