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
const CUSTOMER_LABEL: Partial<Record<ServiceOrderStatus, string>> = {
  awaiting_quote_approval: "Aguardando sua aprovação",
  awaiting_tech_evaluation: "Aguardando avaliação",
  quote_rejected: "Orçamento recusado",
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
  return known
    ? {
        label: CUSTOMER_LABEL[known] ?? SERVICE_ORDER_STATUS.label(known),
        tone: SERVICE_ORDER_STATUS.tone(known),
      }
    : { label: `Status desconhecido (${status})`, tone: "warning" };
}

/** The status options of a service-order filter, in the customer's wording. */
export function serviceOrderStatusOptions(): Array<{
  value: ServiceOrderStatus;
  label: string;
}> {
  return SERVICE_ORDER_STATUS.options.map(({ value }) => ({
    value,
    label: CUSTOMER_LABEL[value] ?? SERVICE_ORDER_STATUS.label(value),
  }));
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
