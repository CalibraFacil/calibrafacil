import {
  sendServiceOrderCustomerEmail,
  getLabEmailBrand,
} from "@calibra-facil/notifications";
import {
  ServiceOrderCreatedEmail,
  serviceOrderCreatedEmailSubject,
} from "@calibra-facil/email";
import { reportServerError } from "../../../lib/observability";

export interface NovaOsEmailDispatchInput {
  serviceOrderId: number;
  serviceOrderNumber: string;
  organizationId: string;
  publicId: string;
  customerId: number;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
  customerName: string;
  customerEmail: string | null | undefined;
  assetManufacturer: string | null | undefined;
  assetModel: string | null | undefined;
  assetSerialNumber: string | null | undefined;
  openedAt: Date;
  claimedDefect: string;
}

export async function dispatchNovaOsEmail(
  input: NovaOsEmailDispatchInput,
): Promise<
  import("@calibra-facil/notifications").ServiceOrderCustomerEmailResult
> {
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
        serviceOrderCreatedEmailSubject(locale, input.serviceOrderNumber),
      renderEmail: (ctx) =>
        ServiceOrderCreatedEmail({
          locale: ctx.locale,
          brand: ctx.brand,
          serviceOrderNumber: input.serviceOrderNumber,
          customerName: input.customerName,
          assetManufacturer: input.assetManufacturer,
          assetModel: input.assetModel,
          assetSerialNumber: input.assetSerialNumber,
          intakeDate: input.openedAt,
          claimedDefect: input.claimedDefect,
        }),
    });
  } catch (error) {
    reportServerError(error, {
      surface: "service-order-email",
      tags: {
        email: "service-order-created",
        serviceOrderId: String(input.serviceOrderId),
      },
    });
    return { sent: false, error: String(error) };
  }
}
