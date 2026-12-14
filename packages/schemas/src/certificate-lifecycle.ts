import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { z } from "zod";

const CERTIFICATE_STATUS_EVENT_TYPES = [
  "ISSUED",
  "SUPERSEDED",
  "WITHDRAWN",
  "REINSTATED",
] as const;
type CertificateStatusEventType =
  (typeof CERTIFICATE_STATUS_EVENT_TYPES)[number];

const CERTIFICATE_LIFECYCLE_STATUSES = [
  "ISSUED",
  "SUPERSEDED",
  "WITHDRAWN",
] as const;
export type CertificateLifecycleStatus =
  (typeof CERTIFICATE_LIFECYCLE_STATUSES)[number];

export const CERTIFICATE_LIFECYCLE_STATUS = defineStatusVocabulary(
  CERTIFICATE_LIFECYCLE_STATUSES,
  {
    ISSUED: { label: uiText("Vigente"), tone: "ok" },
    SUPERSEDED: { label: uiText("Substituído"), tone: "warning" },
    WITHDRAWN: { label: uiText("Retirado"), tone: "critical" },
  },
);

export type CertificateStatusEventLike = {
  id: number;
  event: CertificateStatusEventType;
  reason: string | null;
  occurredAt: Date | string;
};

export type CertificateLifecycle = {
  status: CertificateLifecycleStatus;
  latest: CertificateStatusEventLike | null;
};

export function deriveCertificateLifecycle(
  events: readonly CertificateStatusEventLike[],
  supersededByJobId: number | null,
): CertificateLifecycle {
  let latest: CertificateStatusEventLike | null = null;
  for (const event of events) {
    if (latest === null || event.id > latest.id) latest = event;
  }
  const settled: CertificateLifecycleStatus =
    supersededByJobId === null ? "ISSUED" : "SUPERSEDED";
  if (latest === null) return { status: settled, latest };
  switch (latest.event) {
    case "ISSUED":
      return { status: "ISSUED", latest };
    case "SUPERSEDED":
      return { status: "SUPERSEDED", latest };
    case "WITHDRAWN":
      return { status: "WITHDRAWN", latest };
    case "REINSTATED":
      return { status: settled, latest };
  }
}

export const WithdrawCertificateSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, uiText("Motivo da retirada deve ter pelo menos 10 caracteres"))
    .max(2000, uiText("Motivo da retirada deve ter no máximo 2000 caracteres")),
});
