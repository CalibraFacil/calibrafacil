import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ServiceOrderQuoteHtml,
  type ServiceOrderQuoteData,
} from "./ServiceOrderHtml.js";

function quoteData(
  quote: Partial<ServiceOrderQuoteData["quote"]> = {},
): ServiceOrderQuoteData {
  return {
    serviceOrderNumber: "OS-2026-042",
    currency: "BRL",
    openedAt: "2026-12-01T12:00:00.000Z",
    lab: { name: "Laboratório Demo" },
    customer: { name: "Cliente Demo" },
    asset: { name: "Balança analítica", serialNumber: "SN-1" },
    intake: { claimedDefect: "Não zera", intakeCondition: "Bom" },
    quote: {
      quoteNumber: "OS-2026-042/ORC",
      version: 1,
      status: "sent",
      approvedOptionalItemIds: [],
      items: [
        {
          id: 1,
          type: "service",
          description: "Reparo da célula de carga",
          quantity: 1,
          unit: "un",
          unitPriceCents: 30000,
          totalPriceCents: 30000,
        },
        {
          id: 2,
          type: "part",
          description: "Célula de carga",
          code: "CEL-220",
          quantity: 1,
          unit: "un",
          unitPriceCents: 12000,
          totalPriceCents: 12000,
        },
        {
          id: 3,
          type: "part",
          description: "Capa protetora",
          quantity: 1,
          unit: "un",
          unitPriceCents: 8000,
          totalPriceCents: 8000,
          optional: true,
        },
        {
          id: 4,
          type: "service",
          description: "Limpeza interna",
          quantity: 1,
          unit: "un",
          unitPriceCents: 5000,
          totalPriceCents: 5000,
          optional: true,
        },
      ],
      subtotalServicesCents: 30000,
      subtotalPartsCents: 12000,
      discountCents: 0,
      freightCents: 0,
      totalCents: 42000,
      ...quote,
    },
  };
}

function render(data: ServiceOrderQuoteData) {
  return renderToStaticMarkup(<ServiceOrderQuoteHtml data={data} />)
    .replaceAll("<!-- -->", "")
    .replaceAll("\u00a0", " ");
}

describe("ServiceOrderQuoteHtml with optional lines", () => {
  it("tags each optional line, shows the part code and the total without optionals", () => {
    const html = render(quoteData());
    expect(html.match(/\(opcional\)/g)).toHaveLength(2);
    expect(html).toContain("Código CEL-220");
    expect(html).toContain("Total sem opcionais: R$ 420,00");
    expect(html).toContain("R$ 130,00");
    expect(html).toContain(
      "O cliente aceita ou deixa de fora cada opcional ao aprovar.",
    );
    expect(html).not.toContain("Opcional aceito");
  });

  it("after approval marks each optional accepted or left out, with the approved value", () => {
    const html = render(
      quoteData({ status: "approved", approvedOptionalItemIds: [3] }),
    );
    expect(html).toContain("Opcional aceito");
    expect(html).toContain("Opcional deixado de fora");
    expect(html).toContain("Aprovado, com os opcionais aceitos: R$ 500,00");
  });

  it("keeps the plain total for a quote without optionals", () => {
    const data = quoteData();
    const html = render({
      ...data,
      quote: {
        ...data.quote,
        items: data.quote.items.filter((item) => !item.optional),
      },
    });
    expect(html).toContain("Total: R$ 420,00");
    expect(html).not.toContain("opcional");
  });
});

describe("ServiceOrderQuoteHtml paper", () => {
  it("prints on the lab's sheet: A4 unless the lab chose Letter", () => {
    const a4 = render(quoteData());
    expect(a4).toContain("size: A4;");
    const letter = render({ ...quoteData(), paper: "Letter" });
    expect(letter).toContain("size: letter;");
    expect(letter).not.toContain("size: A4;");
    expect(render({ ...quoteData(), paper: "A4" })).toBe(a4);
  });
});
