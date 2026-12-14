import {
  sendServiceOrderCustomerEmail,
  getLabEmailBrand,
} from "@calibra-facil/notifications";
import type { ServiceOrderCustomerEmailResult } from "@calibra-facil/notifications";
import { formatInstant } from "@calibra-facil/shared/format";
import { QuoteEmail } from "@calibra-facil/email";
import type { QuoteEmailItem } from "@calibra-facil/email";
import { reportServerError } from "../../../lib/observability";

export interface NovoOrcamentoEmailDispatchInput {
  serviceOrderId: number;
  quoteId: number;
  serviceOrderNumber: string;
  organizationId: string;
  publicId: string;
  customerId: number;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
  customerName: string;
  customerEmail: string | null | undefined;
  customerTaxId?: string | null;

  assetManufacturer?: string | null;
  assetModel?: string | null;
  assetInventoryCode?: string | null;
  openedAt: Date;
  assetSerialNumber?: string | null;
  displaySpecs?: { label: string; value: string }[] | null;
  claimedDefect: string;

  items: QuoteEmailItem[];

  subtotalServicesCents: number;
  subtotalPartsCents: number;
  freightCents: number;
  discountCents: number;
  totalCents: number;
  currency?: string;

  publicAccessToken: string;
  approvalCode: string | null;
  portalAppUrl: string;
}

export async function dispatchNovoOrcamentoEmail(
  input: NovoOrcamentoEmailDispatchInput,
): Promise<ServiceOrderCustomerEmailResult> {
  try {
    const brand = await getLabEmailBrand(input.organizationId);

    const intakeDate = formatInstant(input.openedAt, "date", {
      timeZone: brand?.timeZone,
    });

    const portalBase = input.portalAppUrl.replace(/\/$/, "");
    const approvalUrl = `${portalBase}/service-order-access/${input.publicAccessToken}`;
    const codeEntryUrl = `${portalBase}/access-code`;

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
      subject: `Orçamento ${input.serviceOrderNumber} aguardando sua aprovação`,
      renderEmail: (ctx) =>
        QuoteEmail({
          brand: ctx.brand,
          serviceOrderNumber: input.serviceOrderNumber,
          customerName: input.customerName,
          customerTaxId: input.customerTaxId,
          assetManufacturer: input.assetManufacturer,
          assetModel: input.assetModel,
          assetInventoryCode: input.assetInventoryCode,
          intakeDate,
          assetSerialNumber: input.assetSerialNumber,
          displaySpecs: input.displaySpecs,
          claimedDefect: input.claimedDefect,
          items: input.items,
          subtotalServicesCents: input.subtotalServicesCents,
          subtotalPartsCents: input.subtotalPartsCents,
          freightCents: input.freightCents,
          discountCents: input.discountCents,
          totalCents: input.totalCents,
          currency: input.currency,
          approvalUrl,
          approvalCode: input.approvalCode,
          codeEntryUrl,
        }),
    });
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        email: "quote-sent",
        serviceOrderId: String(input.serviceOrderId),
      },
    });
    return { sent: false, error: String(error) };
  }
}
