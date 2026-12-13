import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { OOT_NOTIFICATION_STATUSES } from "@calibra-facil/schemas/machines";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";

/**
 * ISO/IEC 17025 §7.10 out-of-tolerance notifications read from the customer's
 * perspective (the laboratory's own wording is `OOT_NOTIFICATION_STATUS` in
 * `@calibra-facil/schemas/machines`): SENT means the ball is in the customer's
 * court (confirm receipt, so warning), ACKNOWLEDGED means done, and the
 * laboratory-internal pre-send stages (PENDING/GENERATED) are plain processing.
 */
export const OOT_NOTIFICATION_CUSTOMER_STATUS = defineStatusVocabulary(
  OOT_NOTIFICATION_STATUSES,
  {
    PENDING: { label: "Em processamento", tone: "neutral" },
    GENERATED: { label: "Em processamento", tone: "neutral" },
    SENT: { label: "Aguardando confirmação", tone: "warning" },
    ACKNOWLEDGED: { label: "Recebimento confirmado", tone: "ok" },
  },
);

/**
 * The customer-facing labels, as translatable messages: the vocabulary above
 * is declared for the tones (and the pt-BR source of the wording), the page
 * reads its labels through `ootCustomerStatusLabel`.
 */
const CUSTOMER_STATUS_LABEL: Record<
  (typeof OOT_NOTIFICATION_STATUSES)[number],
  MessageDescriptor
> = {
  PENDING: msg`Em processamento`,
  GENERATED: msg`Em processamento`,
  SENT: msg`Aguardando confirmação`,
  ACKNOWLEDGED: msg`Recebimento confirmado`,
};

export function ootCustomerStatusLabel(
  status: (typeof OOT_NOTIFICATION_STATUSES)[number],
): string {
  return i18n._(CUSTOMER_STATUS_LABEL[status]);
}

/**
 * The anchor of one notice's card on Fora de tolerância (`#aviso-…`): the
 * instrument page links straight to it, so the notice is read and confirmed
 * only there, with its scope and certificate in view. Built from the notice
 * and certificate numbers, never from `id`: that is the public acknowledgement
 * token, and a copied address must not carry it.
 */
export function ootNoticeAnchor(notice: {
  ncNumber: string;
  certificateNumber: string | null;
}): string {
  const slug = [notice.ncNumber, notice.certificateNumber ?? ""]
    .join(" ")
    .trim()
    .replaceAll(/[^A-Za-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
  return `aviso-${slug}`;
}
