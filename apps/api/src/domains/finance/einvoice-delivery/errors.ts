import {
  EINVOICE_DELIVERY_ERROR_TEXT,
  type EInvoiceDeliveryErrorCode,
} from "@calibra-facil/shared/einvoice-delivery";

export function deliveryErrorText(
  code: EInvoiceDeliveryErrorCode,
  providerCode: string | null,
  message: string | null,
): string {
  const base = EINVOICE_DELIVERY_ERROR_TEXT[code];
  const detail = [providerCode, message?.trim()]
    .filter((part): part is string => Boolean(part))
    .join(": ");
  return detail ? `${base} (${detail.slice(0, 500)})` : base;
}
