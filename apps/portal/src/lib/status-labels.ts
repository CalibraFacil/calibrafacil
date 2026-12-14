import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { isServiceOrderDecidingQuoteStatus } from "@calibra-facil/schemas/machines/service-order";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

const CUSTOMER_LABEL: Partial<Record<ServiceOrderStatus, MessageDescriptor>> = {
  awaiting_quote_approval: msg`Aguardando sua aprovação`,
  awaiting_tech_evaluation: msg`Aguardando avaliação`,
  quote_rejected: msg`Orçamento recusado`,
};

export function getServiceOrderStatus(status: string): {
  label: string;
  tone: SignalTone;
} {
  const known = SERVICE_ORDER_STATUS.parse(status);
  if (!known) {
    return { label: t`Status desconhecido (${status})`, tone: "warning" };
  }
  const customerLabel = CUSTOMER_LABEL[known];
  return {
    label: customerLabel
      ? i18n._(customerLabel)
      : SERVICE_ORDER_STATUS.label(known),
    tone: SERVICE_ORDER_STATUS.tone(known),
  };
}

export function isMidJobQuote(orderStatus: string): boolean {
  const status = SERVICE_ORDER_STATUS.parse(orderStatus);
  return status !== null && !isServiceOrderDecidingQuoteStatus(status);
}
