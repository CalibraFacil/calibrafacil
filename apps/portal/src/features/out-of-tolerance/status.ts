import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { OOT_NOTIFICATION_STATUSES } from "@calibra-facil/schemas/machines/quality";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";

export const OOT_NOTIFICATION_CUSTOMER_STATUS = defineStatusVocabulary(
  OOT_NOTIFICATION_STATUSES,
  {
    PENDING: { label: "Em processamento", tone: "neutral" },
    GENERATED: { label: "Em processamento", tone: "neutral" },
    SENT: { label: "Aguardando confirmação", tone: "warning" },
    ACKNOWLEDGED: { label: "Recebimento confirmado", tone: "ok" },
  },
);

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
