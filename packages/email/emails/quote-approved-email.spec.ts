import { describe, it, expect } from "vitest";
import { render } from "@react-email/components";
import { QuoteApprovedEmail } from "./quote-approved-email";

describe("REQ-SOEMAIL-031: QuoteApprovedEmail template renders the required fields", () => {
  async function renderApproved(): Promise<string> {
    return render(
      QuoteApprovedEmail({
        locale: "pt-BR",
        brand: { name: "Lab Acme", isWhiteLabel: true },
        serviceOrderNumber: "OS-2026-042",
        customerName: "Empresa Teste SA",
        totalApprovedCents: 146000,
      }),
    );
  }

  it("REQ-SOEMAIL-031: includes the OS number", async () => {
    const html = await renderApproved();
    expect(html).toContain("OS-2026-042");
  });

  it("REQ-SOEMAIL-031: includes the approved total formatted as BRL", async () => {
    const html = await renderApproved();
    expect(html).toContain("1.460,00");
  });

  it("REQ-SOEMAIL-031: includes the customer name", async () => {
    const html = await renderApproved();
    expect(html).toContain("Empresa Teste SA");
  });

  it("REQ-SOEMAIL-031: totalApprovedCents=0 renders R$ 0,00 (zero case)", async () => {
    const html = await render(
      QuoteApprovedEmail({
        locale: "pt-BR",
        brand: { name: "Lab Acme", isWhiteLabel: true },
        serviceOrderNumber: "OS-2026-001",
        customerName: "Cliente",
        totalApprovedCents: 0,
      }),
    );
    expect(html).toContain("0,00");
  });
});

describe("approved quote e-mail with optionals", () => {
  it("lists the optionals the customer accepted", async () => {
    const html = await render(
      QuoteApprovedEmail({
        locale: "pt-BR",
        serviceOrderNumber: "OS-2026-042",
        customerName: "Empresa Teste SA",
        totalApprovedCents: 155000,
        acceptedOptionals: [
          { description: "Capa protetora de acrílico", totalPriceCents: 9000 },
        ],
        optionalsOffered: 2,
      }),
    );
    expect(html).toContain("Aprovado, com os opcionais aceitos");
    expect(html).toContain("Capa protetora de acrílico");
    expect(html).toContain("1.550,00");
  });

  it("says it was approved without optionals when none were taken", async () => {
    const html = await render(
      QuoteApprovedEmail({
        locale: "pt-BR",
        serviceOrderNumber: "OS-2026-042",
        customerName: "Empresa Teste SA",
        totalApprovedCents: 146000,
        optionalsOffered: 1,
      }),
    );
    expect(html).toContain("Aprovado sem opcionais.");
  });

  it("says nothing about optionals when the quote had none", async () => {
    const html = await render(
      QuoteApprovedEmail({
        locale: "pt-BR",
        serviceOrderNumber: "OS-2026-042",
        customerName: "Empresa Teste SA",
        totalApprovedCents: 146000,
      }),
    );
    expect(html).not.toContain("Opcionais");
  });
});
