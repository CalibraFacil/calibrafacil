import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { PortalServiceOrderDetail } from "@calibra-facil/contracts/portal-client";

type OrderEvents = PortalServiceOrderDetail["events"];

/** The customer's names for a quote or repair line's type. */
const ITEM_TYPE_LABEL: Record<string, MessageDescriptor> = {
  service: msg`Serviço`,
  part: msg`Peça`,
  external_service: msg`Serviço externo`,
  freight: msg`Frete`,
  discount: msg`Desconto`,
  evaluation_fee: msg`Taxa de avaliação`,
  other: msg`Outro`,
};

/** The line's type as the customer reads it; an unknown type shows as sent. */
export function itemTypeLabel(type: string): string {
  const label = ITEM_TYPE_LABEL[type];
  return label ? i18n._(label) : type;
}

/** The latest event of one of `types`, by its time. */
function latest(
  events: OrderEvents,
  types: ReadonlyArray<string>,
): string | null {
  let found: string | null = null;
  for (const event of events ?? []) {
    if (!types.includes(event.eventType)) continue;
    if (found === null || Date.parse(event.createdAt) > Date.parse(found)) {
      found = event.createdAt;
    }
  }
  return found;
}

/**
 * When the lab sent the quote, from the order's events. The events carry no
 * quote id, so this is the latest send (the quote shown is the latest too).
 */
export function quoteSentAt(events: OrderEvents): string | null {
  return latest(events, ["service_order.quote_sent"]);
}

/**
 * When the answer the quote now has was recorded, as the order's events say.
 * The API returns the time only, not who answered.
 */
export function quoteDecisionEvent(
  events: OrderEvents,
  status: string,
): string | null {
  if (status === "approved") {
    return latest(events, [
      "service_order.quote_approved_by_client",
      "service_order.quote_approved_manually",
    ]);
  }
  if (status === "rejected") {
    return latest(events, [
      "service_order.quote_rejected_by_client",
      "service_order.quote_rejected_manually",
    ]);
  }
  return null;
}
