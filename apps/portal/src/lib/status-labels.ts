import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { isServiceOrderDecidingQuoteStatus } from "@calibra-facil/schemas/machines";
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from "@calibra-facil/shared/service-orders";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";

/**
 * The customer's wording for the few states where the lab's label speaks from
 * the lab's side ("Aguardando aprovação do orçamento" → it is the customer who
 * approves). The tone always stays the shared vocabulary's.
 */
const CUSTOMER_LABEL: Partial<Record<ServiceOrderStatus, MessageDescriptor>> = {
  awaiting_quote_approval: msg`Aguardando sua aprovação`,
  awaiting_tech_evaluation: msg`Aguardando avaliação`,
  quote_rejected: msg`Orçamento recusado`,
};

/**
 * A service order's label and tone (`SERVICE_ORDER_STATUS`). A status this build
 * does not know is shown as such, with the raw value, instead of reading as a
 * plausible state like "Em andamento".
 */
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

/**
 * A quote answered while its order is already under way (a mid-job re-quote,
 * or a link answered late): the answer does not move the order, which keeps
 * its stage. Only an order in a deciding status goes ahead or stops on it. An
 * unknown status counts as deciding (the conservative, pre-work reading).
 */
export function isMidJobQuote(orderStatus: string): boolean {
  const status = SERVICE_ORDER_STATUS.parse(orderStatus);
  return status !== null && !isServiceOrderDecidingQuoteStatus(status);
}
