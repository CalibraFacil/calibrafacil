import { describe, it, expect } from "vitest";
import { render } from "@react-email/components";
import { QuoteEmail } from "./quote-email";
import type { QuoteEmailProps } from "./quote-email";

const SAMPLE_ITEMS: QuoteEmailProps["items"] = [
  {
    id: 1,
    type: "service",
    description: "Calibração de balança",
    quantity: 1,
    unit: "un",
    unitPriceCents: 50000,
    totalPriceCents: 50000,
  },
  {
    id: 2,
    type: "external_service",
    description: "Laudo técnico externo",
    quantity: 1,
    unit: "un",
    unitPriceCents: 30000,
    totalPriceCents: 30000,
  },
  {
    id: 3,
    type: "part",
    description: "Peça de reposição XY",
    quantity: 2,
    unit: "un",
    unitPriceCents: 15000,
    totalPriceCents: 30000,
  },
  {
    id: 4,
    type: "freight",
    description: "Frete de envio",
    quantity: 1,
    unit: "un",
    unitPriceCents: 8000,
    totalPriceCents: 8000,
  },
  {
    id: 5,
    type: "discount",
    description: "Desconto especial",
    quantity: 1,
    unit: "un",
    unitPriceCents: -3000,
    totalPriceCents: -3000,
  },
];

const SAMPLE_PROPS: QuoteEmailProps = {
  locale: "pt-BR",
  brand: { name: "Lab Acme Ltda", isWhiteLabel: true },
  serviceOrderNumber: "OS-2026-001",
  customerName: "Empresa Teste SA",
  customerTaxId: "12.345.678/0001-99",
  assetManufacturer: "Mettler Toledo",
  assetModel: "XS205",
  assetInventoryCode: "INV-001",
  intakeDate: "2026-06-19T15:00:00Z",
  assetSerialNumber: "SN-MT-12345",
  displaySpecs: [
    { label: "Capacidade", value: "220g" },
    { label: "Divisão", value: "0,1mg" },
    { label: "Portaria", value: "Portaria INMETRO 236/94" },
  ],
  claimedDefect: "Balança não calibra corretamente",
  items: SAMPLE_ITEMS,
  subtotalServicesCents: 80000,
  subtotalPartsCents: 30000,
  freightCents: 8000,
  discountCents: 3000,
  totalCents: 115000,
  approvalUrl: "https://portal.example.com/service-order-access/tok-abc123",
};

async function renderEmail(
  props: QuoteEmailProps = SAMPLE_PROPS,
): Promise<string> {
  return render(QuoteEmail(props));
}

describe("REQ-SOEMAIL-021: header fields appear in rendered HTML", () => {
  it("includes OS number", async () => {
    const html = await renderEmail();
    expect(html).toContain("OS-2026-001");
  });

  it("includes customer name", async () => {
    const html = await renderEmail();
    expect(html).toContain("Empresa Teste SA");
  });

  it("includes customer CNPJ/CPF", async () => {
    const html = await renderEmail();
    expect(html).toContain("12.345.678/0001-99");
  });

  it("includes asset manufacturer (brand)", async () => {
    const html = await renderEmail();
    expect(html).toContain("Mettler Toledo");
  });

  it("includes asset model", async () => {
    const html = await renderEmail();
    expect(html).toContain("XS205");
  });

  it("includes asset inventory code", async () => {
    const html = await renderEmail();
    expect(html).toContain("INV-001");
  });

  it("includes intake date", async () => {
    const html = await renderEmail();
    expect(html).toContain("19/06/2026");
  });

  it("includes serial number", async () => {
    const html = await renderEmail();
    expect(html).toContain("SN-MT-12345");
  });

  it("renders displaySpecs rows generically (label + value)", async () => {
    const html = await renderEmail();
    expect(html).toContain("Capacidade");
    expect(html).toContain("220g");
    expect(html).toContain("Divisão");
    expect(html).toContain("0,1mg");
    expect(html).toContain("Portaria");
    expect(html).toContain("Portaria INMETRO 236/94");
  });

  it("omits the spec section when displaySpecs is empty", async () => {
    const html = await renderEmail({ ...SAMPLE_PROPS, displaySpecs: [] });
    expect(html).not.toContain("220g");
    expect(html).not.toContain("Portaria INMETRO 236/94");
  });

  it("is NOT scale-centric: a non-balance instrument shows only its own displaySpecs", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      displaySpecs: [
        { label: "Faixa de medição", value: "0–150 mm" },
        { label: "Resolução", value: "0,01 mm" },
      ],
    });
    expect(html).toContain("Faixa de medição");
    expect(html).toContain("0–150 mm");
    expect(html).toContain("Resolução");
    expect(html).not.toContain("Capacidade");
    expect(html).not.toContain("Divisão");
    expect(html).not.toContain("Portaria");
  });

  it("includes claimed defect", async () => {
    const html = await renderEmail();
    expect(html).toContain("Balança não calibra corretamente");
  });
});

describe("REQ-SOEMAIL-022: line items grouped by type, persisted totals rendered [HIGH RISK]", () => {
  it("renders a service item description", async () => {
    const html = await renderEmail();
    expect(html).toContain("Calibração de balança");
  });

  it("renders an external_service item description", async () => {
    const html = await renderEmail();
    expect(html).toContain("Laudo técnico externo");
  });

  it("renders a part item description", async () => {
    const html = await renderEmail();
    expect(html).toContain("Peça de reposição XY");
  });

  it("renders a freight item description", async () => {
    const html = await renderEmail();
    expect(html).toContain("Frete de envio");
  });

  it("renders a discount item description", async () => {
    const html = await renderEmail();
    expect(html).toContain("Desconto especial");
  });

  it("renders unit price of service item in BRL", async () => {
    const html = await renderEmail();
    expect(html).toContain("500,00");
  });

  it("renders line total of part item in BRL", async () => {
    const html = await renderEmail();
    expect(html).toContain("300,00");
  });

  it("renders subtotalServicesCents as persisted (not recomputed)", async () => {
    const html = await renderEmail();
    expect(html).toContain("800,00");
  });

  it("renders subtotalPartsCents as persisted (not recomputed)", async () => {
    const html = await renderEmail();
    expect(html).toContain("300,00");
  });

  it("renders totalCents as persisted (not recomputed) [HIGH RISK]", async () => {
    const html = await renderEmail();
    expect(html).toContain("1.150,00");
  });

  it("mutation check: dropping totalCents prop causes assertion failure", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      totalCents: 0,
    });
    expect(html).not.toContain("1.150,00");
  });

  it("mutation check: dropping subtotalServicesCents causes assertion failure", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      subtotalServicesCents: 0,
    });
    expect(html).not.toContain("800,00");
  });

  it("renders freightCents in BRL", async () => {
    const html = await renderEmail();
    expect(html).toContain("80,00");
  });

  it("renders discountCents in BRL", async () => {
    const html = await renderEmail();
    expect(html).toContain("30,00");
  });

  it("renders item quantity", async () => {
    const html = await renderEmail();
    expect(html).toContain("2");
  });
});

describe("REQ-SOEMAIL-023: approval URL present, internalNotes absent [HIGH RISK]", () => {
  it("renders the approval URL", async () => {
    const html = await renderEmail();
    expect(html).toContain(
      "https://portal.example.com/service-order-access/tok-abc123",
    );
  });

  it("approval URL appears as a clickable link (href)", async () => {
    const html = await renderEmail();
    expect(html).toContain(
      'href="https://portal.example.com/service-order-access/tok-abc123"',
    );
  });

  it("does NOT expose any internalNotes field or value", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
    });
    expect(html).not.toContain("internalNotes");
    expect(html).not.toContain("Nota interna");
    expect(html).not.toContain("nota_interna");
  });

  it("mutation check: dropping approvalUrl causes link assertion to fail", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      approvalUrl: "https://other.example.com/different",
    });
    expect(html).not.toContain(
      "https://portal.example.com/service-order-access/tok-abc123",
    );
    expect(html).toContain("https://other.example.com/different");
  });
});

describe("REQ-SOEMAIL-024: monetary values rendered in BRL from integer cents", () => {
  it("formats 146000 cents as R$ 1.460,00", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      totalCents: 146000,
      subtotalServicesCents: 146000,
    });
    expect(html).toContain("1.460,00");
  });

  it("formats 0 cents as R$ 0,00 (no float drift on zero)", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      totalCents: 0,
      subtotalServicesCents: 0,
      subtotalPartsCents: 0,
      freightCents: 0,
      discountCents: 0,
    });
    expect(html).toContain("0,00");
  });

  it("correctly formats large amounts without float drift", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      totalCents: 1_234_567,
    });
    expect(html).toContain("12.345,67");
  });
});

describe("REQ-QPUB-020: approval code section", () => {
  it("renders the code, the /access-code entry URL and the pt-BR instruction when present", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      approvalCode: "K7WM3P9A",
      codeEntryUrl: "https://portal.example.com/access-code",
    });
    expect(html).toContain("K7WM3P9A");
    expect(html).toContain("https://portal.example.com/access-code");
    expect(html).toContain("Prefere digitar um código?");
  });

  it("omits the code section entirely for legacy payloads without a code", async () => {
    const html = await renderEmail(SAMPLE_PROPS);
    expect(html).not.toContain("Prefere digitar um código?");
    expect(html).not.toContain("/access-code");
  });

  it("mutation check: a different code must show up verbatim (no hardcoded preview code)", async () => {
    const html = await renderEmail({
      ...SAMPLE_PROPS,
      approvalCode: "XYZW2345",
      codeEntryUrl: "https://portal.example.com/access-code",
    });
    expect(html).toContain("XYZW2345");
    expect(html).not.toContain("K7WM3P9A");
  });
});

describe("quote optionals in the quote e-mail", () => {
  const withOptional: QuoteEmailProps = {
    ...SAMPLE_PROPS,
    items: [
      ...SAMPLE_ITEMS,
      {
        id: 6,
        type: "part",
        description: "Capa protetora de acrílico",
        quantity: 1,
        unit: "un",
        unitPriceCents: 9000,
        totalPriceCents: 9000,
        optional: true,
      },
    ],
  };

  it("lists the optional line under Opcionais and labels the total without it", async () => {
    const html = await renderEmail(withOptional);
    expect(html).toContain("Opcionais");
    expect(html).toContain("Capa protetora de acrílico");
    expect(html).toContain("Total sem opcionais");
    expect(html).toContain("1.150,00");
  });

  it("calls the freight and discount block Frete e descontos, not Opcionais", async () => {
    const html = await renderEmail();
    expect(html).toContain("Frete e descontos");
    expect(html).not.toContain("Opcionais");
    expect(html).not.toContain("Total sem opcionais");
  });
});
