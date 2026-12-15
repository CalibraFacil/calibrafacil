import type { OrgDb } from "@calibra-facil/db/for-org";
import { einvoiceTransmission } from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { conflict } from "../../../lib/domain-errors";

export async function assertNoLiveClearance(
  o: OrgDb,
  subject: { billingDocumentId: number } | { creditNoteId: number },
): Promise<void> {
  const [live] = await o
    .select({ channel: einvoiceTransmission.channel })
    .from(einvoiceTransmission)
    .where(
      and(
        "billingDocumentId" in subject
          ? eq(
              einvoiceTransmission.billingDocumentId,
              subject.billingDocumentId,
            )
          : eq(einvoiceTransmission.creditNoteId, subject.creditNoteId),
        inArray(einvoiceTransmission.channel, ["ksef", "cfdi"]),
        inArray(einvoiceTransmission.status, [
          "QUEUED",
          "SUBMITTED",
          "CLEARED",
          "CANCEL_REQUESTED",
        ]),
      ),
    )
    .limit(1);
  if (!live) return;
  throw conflict(
    "einvoice_live_clearance",
    live.channel === "ksef"
      ? "Este documento foi enviado ao KSeF e não se anula: corrija-o com uma nota de crédito (faktura korygująca)"
      : "Este documento tem um CFDI timbrado: peça o cancelamento do CFDI antes de anulá-lo",
  );
}
