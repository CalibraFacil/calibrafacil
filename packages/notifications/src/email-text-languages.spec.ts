import { describe, expect, it } from "vitest";
import type { NotificationContent } from "@calibra-facil/contracts/notification-content";
import { LOCALES } from "@calibra-facil/i18n/locales";
import { notificationEmailText } from "./email-text";

const CONTENTS: NotificationContent[] = [
  { key: "job.submitted_for_review", actorName: "Kim", jobCode: "CAL-1" },
  { key: "job.rejected", actorName: null, jobCode: "CAL-1", reason: "R" },
  {
    key: "job.overdue",
    jobCode: "CAL-1",
    daysOverdue: 3,
    dueDate: "2026-06-21",
  },
  {
    key: "job.signing_certificate_lapsed",
    jobCode: "CAL-1",
    lapse: "certificate_expired",
    expiredOn: "2026-06-01",
    icpBrasil: false,
  },
  {
    key: "asset.recalibration_due",
    assetIdentifier: "X1",
    daysRemaining: 1,
    dueDate: "2026-06-21",
  },
  {
    key: "audit_chain.broken",
    table: "calibration_job",
    kind: "sequence_gap",
    chainSeq: 4,
    rowId: 9,
  },
  {
    key: "accreditation.expiring",
    daysRemaining: 30,
    validUntil: "2026-07-10",
    usesSeal: false,
    bodyName: "DAkkS",
  },
  {
    key: "competence.requested",
    actorName: "Kim",
    technicianName: null,
    scope: "S",
  },
  {
    key: "nc.created",
    actorName: "Kim",
    ncNumber: "NC-1",
    ncKind: "equipment",
  },
  {
    key: "service_order.quote_approved",
    customerName: "ACME",
    serviceOrderNumber: "SO-1",
    totalCents: 105000,
    currency: "EUR",
  },
  {
    key: "visit.reschedule_requested",
    customerName: "ACME",
    scheduledAt: "2026-06-25T13:00:00Z",
  },
  {
    key: "portal.request.converted",
    labName: "Lab Sigma",
    requestId: 12,
    jobCount: 3,
  },
  {
    key: "portal.visit.confirmed",
    labName: "Lab Sigma",
    scheduledAt: null,
    technicianName: "Kim",
  },
];

const PORTUGUESE =
  /[ãõ]|ção|ções|\b(você|olá|obrigad[oa]|orçamento|serviço|equipe|aguardando|calibração|um usuário)\b/iu;

describe("notification e-mails read in the recipient's language", () => {
  it.each(LOCALES.filter((locale) => locale !== "pt-BR" && locale !== "pt-PT"))(
    "%s: no title or message is left in Portuguese",
    (locale) => {
      const leftovers = CONTENTS.flatMap((content) => {
        const { title, message } = notificationEmailText(
          content,
          locale,
          "Europe/Berlin",
        );
        return [title, message].filter((text) => PORTUGUESE.test(text));
      });
      expect(leftovers).toEqual([]);
    },
  );

  it("writes dates, numbers and money in the recipient's locale", () => {
    const [overdue, money] = [CONTENTS[2], CONTENTS[9]].map((content) =>
      content
        ? notificationEmailText(content, "de", "Europe/Berlin").message
        : "",
    );
    expect(overdue).toContain("21.06.2026");
    expect(overdue).toContain("3 Tagen");
    expect(money).toContain("1.050,00");
  });
});
