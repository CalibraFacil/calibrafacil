/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ServiceOrderIntakeDocumentHtml,
  ServiceOrderQuoteHtml,
  type ServiceOrderDocumentData,
  type ServiceOrderQuoteData,
} from "./ServiceOrderHtml.js";

function document(
  overrides: Partial<ServiceOrderDocumentData> = {},
): ServiceOrderDocumentData {
  return {
    serviceOrderNumber: "OS-2026-0001",
    openedAt: new Date("2026-06-20T15:00:00Z"),
    timeZone: "America/Sao_Paulo",
    lab: {
      name: "Laboratório Exemplo",
      cnpj: "11.222.333/0001-81",
      phone: "(51) 3000-0000",
      email: "contato@laboratorio.example",
    },
    customer: {
      name: "Cliente Exemplo",
      taxId: "00.000.000/0001-00",
      address: "Rua Exemplo, 100, Centro, Caxias do Sul, RS, 95000-000",
    },
    asset: { name: "Balança", serialNumber: "SN-1" },
    intake: {
      claimedDefect: "Não liga",
      intakeCondition: "Sem avarias",
    },
    ...overrides,
  };
}

function quote(data: ServiceOrderDocumentData): ServiceOrderQuoteData {
  return {
    ...data,
    quote: {
      quoteNumber: "ORC-1",
      version: 1,
      items: [],
      subtotalServicesCents: 0,
      subtotalPartsCents: 0,
      discountCents: 0,
      freightCents: 0,
      totalCents: 0,
    },
  };
}

const intake = (data: ServiceOrderDocumentData) =>
  renderToStaticMarkup(<ServiceOrderIntakeDocumentHtml data={data} />);

const FRENCH: Partial<ServiceOrderDocumentData> = {
  lab: {
    name: "Laboratoire Paris",
    cnpj: null,
    identifiers: [
      { label: "SIREN", display: "732 829 320" },
      { label: "TVA intracommunautaire", display: "FR44732829320" },
    ],
  },
  customer: {
    name: "Musterwerk GmbH",
    taxId: "DE136695976",
    taxIdLabel: "USt-IdNr.",
    address: "Musterstraße 5, 10115 Berlin",
  },
};

describe("service-order documents", () => {
  it("a Brazilian lab prints CNPJ and the generic customer labels as before", () => {
    const html = intake(document());
    expect(html).toContain("CNPJ: 11.222.333/0001-81");
    expect(html).toContain(">Documento<");
    expect(html).not.toContain("SIREN");
  });

  it("a lab outside Brazil prints its identifiers under their own labels and no CNPJ", () => {
    const html = intake(document(FRENCH));
    expect(html).toContain("SIREN: 732 829 320");
    expect(html).toContain("TVA intracommunautaire: FR44732829320");
    expect(html).not.toContain("CNPJ");
    expect(html).toContain(">USt-IdNr.<");
    expect(html).not.toContain(">Documento<");
  });

  it("the quote labels the customer's identifier by its scheme too", () => {
    const html = renderToStaticMarkup(
      <ServiceOrderQuoteHtml data={quote(document(FRENCH))} />,
    );
    expect(html).toContain("USt-IdNr.: ");
    expect(html).not.toContain("CNPJ");
    const brazilian = renderToStaticMarkup(
      <ServiceOrderQuoteHtml data={quote(document())} />,
    );
    expect(brazilian).toContain("Documento: ");
  });
});
