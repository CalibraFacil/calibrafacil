import { describe, expect, it } from "vitest";
import { quoteDocumentPlan } from "./service-order-documents.js";

describe("quoteDocumentPlan", () => {
  const approvedRow = { status: "approved", approved_optional_item_ids: [7] };

  it("renders the sent PDF as sent, into the sent key, even after an approval", () => {
    expect(quoteDocumentPlan("sent", approvedRow)).toEqual({
      ok: true,
      keyType: "QUOTE",
      column: "pdf_r2_key",
      status: "sent",
      approvedOptionalItemIds: [],
    });
  });

  it("renders the approved PDF with the optionals taken, into its own key and column", () => {
    expect(quoteDocumentPlan("approved", approvedRow)).toEqual({
      ok: true,
      keyType: "QUOTE_APPROVED",
      column: "approved_pdf_r2_key",
      status: "approved",
      approvedOptionalItemIds: [7],
    });
  });

  it("refuses an approved PDF for a quote that is not approved", () => {
    expect(
      quoteDocumentPlan("approved", {
        status: "sent",
        approved_optional_item_ids: [],
      }),
    ).toEqual({ ok: false, error: "Quote is not approved" });
  });
});
