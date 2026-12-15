import type { LabelData } from "../LabelHtml.js";
import type {
  ServiceOrderDeliveryReceiptData,
  ServiceOrderDocumentData,
  ServiceOrderQuoteData,
  ServiceOrderTagData,
} from "../ServiceOrderHtml.js";

const QR =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=";

export function brazilianIntakeFixture(): ServiceOrderDocumentData {
  return {
    serviceOrderNumber: "OS-2026-0042",
    paper: "A4",
    currency: "BRL",
    openedAt: "2026-06-20T15:04:00.000Z",
    timeZone: "America/Sao_Paulo",
    intakeType: "carrier",
    isExternalService: true,
    serviceStartedAt: null,
    requestedServices: ["Orçamento", "Manutenção corretiva"],
    previousServiceOrderNumber: "OS-2025-0917",
    previousTechnicianName: "Ana Souza",
    lab: {
      name: "Laboratório Metrológico Pampa Ltda",
      cnpj: "11.222.333/0001-81",
      phone: "(55) 3222-1000",
      email: "contato@pampa.example",
      address: null,
      logoUrl: null,
      authorizationNumber: "12345/RS",
    },
    unit: { name: "Matriz" },
    customer: {
      name: "Coxilha Branca Indústria de Alimentos Ltda",
      taxId: "44.555.666/0001-77",
      phone: "(55) 3221-0000",
      email: "compras@coxilha.example",
      address: "Avenida Rio Branco, 900, Centro, Santa Maria, RS, 97010-000",
    },
    asset: {
      name: "Balança comercial",
      type: "Balança",
      manufacturer: "Toledo",
      model: "Prix 3",
      serialNumber: "TL-998877",
      patrimonyNumber: "PAT-0042",
      observedIdentification: "Etiqueta do fabricante ilegível",
      specs: [
        { label: "Capacidade máxima", value: "15 kg" },
        { label: "Divisão", value: "5 g" },
        { label: "Classe", value: "III" },
        { label: "Ano de fabricação", value: "2019" },
      ],
      metrologyRegime: "LEGAL",
    },
    intake: {
      claimedDefect: "Não zera e oscila com o prato vazio.",
      intakeCondition: "Carcaça riscada, sem avarias no prato.",
      accessories: "Fonte de alimentação",
      invoiceRemittanceNumber: "NF 1234",
      invoiceRemittanceKey: null,
      carrierName: "Transportes Pampa",
      thirdPartyName: null,
      removedSealingMarkNumber: "SEL-1001",
      affixedSealingMarkNumber: null,
      inmetroRepairMarkNumber: null,
      clientVisibleNotes: "Cliente pede retorno por telefone.",
      internalNotes: "Prioridade normal.",
      terms: null,
    },
    qrCodeDataUrl: QR,
    publicUrl: "https://portal.calibrafacil.example/service-orders/42",
  };
}

export function foreignIntakeFixture(): ServiceOrderDocumentData {
  return {
    ...brazilianIntakeFixture(),
    paper: "Letter",
    currency: "EUR",
    intakeType: "counter",
    isExternalService: false,
    serviceStartedAt: "2026-06-21T12:30:00.000Z",
    requestedServices: ["Garantia"],
    previousServiceOrderNumber: null,
    previousTechnicianName: null,
    lab: {
      name: "Laboratoire Étalon Lyon",
      cnpj: null,
      identifiers: [
        { label: "SIREN", display: "732 829 320" },
        { label: "TVA intracommunautaire", display: "FR44732829320" },
      ],
      phone: "+33 4 72 00 00 00",
      email: "contact@etalon.example",
      address: "8 rue des Étalons, 69002 Lyon",
      logoUrl: null,
      authorizationNumber: null,
    },
    customer: {
      name: "Musterwerk GmbH",
      taxId: "DE136695976",
      taxIdLabel: "USt-IdNr.",
      phone: null,
      email: "einkauf@musterwerk.example",
      address: "Musterstraße 5, 10115 Berlin",
    },
    asset: {
      name: "Paquímetro digital",
      type: null,
      manufacturer: "Mitutoyo",
      model: "500-196",
      serialNumber: "MT-500196",
      patrimonyNumber: null,
      tag: "PAQ-07",
      observedIdentification: null,
      specs: [],
      metrologyRegime: "INDUSTRIAL",
    },
    intake: {
      claimedDefect: "Leitura instável.",
      intakeCondition: "Bom estado.",
      accessories: null,
      invoiceRemittanceNumber: null,
      invoiceRemittanceKey: null,
      carrierName: null,
      thirdPartyName: null,
      removedSealingMarkNumber: null,
      affixedSealingMarkNumber: null,
      inmetroRepairMarkNumber: null,
      clientVisibleNotes: null,
      internalNotes: null,
      terms: null,
    },
  };
}

export function quoteFixture(
  quote: Partial<ServiceOrderQuoteData["quote"]> = {},
): ServiceOrderQuoteData {
  return {
    ...brazilianIntakeFixture(),
    quote: {
      quoteNumber: "OS-2026-0042/ORC",
      version: 2,
      status: "sent",
      approvedOptionalItemIds: [],
      validUntil: "2026-07-05T23:00:00.000Z",
      paymentTerms: "28 dias",
      deliveryEstimate: "10 dias úteis",
      warrantyTerms: "90 dias",
      diagnosis: null,
      clientMessage: null,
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
          unitPriceCents: 1234567,
          totalPriceCents: 1234567,
        },
        {
          id: 3,
          type: "part",
          description: "Capa protetora",
          quantity: 2,
          unit: "un",
          unitPriceCents: 4000,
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
      subtotalPartsCents: 1234567,
      discountCents: 1500,
      freightCents: 2500,
      totalCents: 1265567,
      ...quote,
    },
  };
}

export function plainQuoteFixture(): ServiceOrderQuoteData {
  const data = quoteFixture();
  return {
    ...foreignIntakeFixture(),
    quote: {
      ...data.quote,
      diagnosis: "Bateria descarregada.",
      paymentTerms: null,
      items: data.quote.items.filter((item) => !item.optional),
    },
  };
}

export function deliveryReceiptFixture(): ServiceOrderDeliveryReceiptData {
  return {
    ...brazilianIntakeFixture(),
    delivery: {
      documentNumber: "OS-2026-0042/ENT",
      version: 1,
      issuedAt: "2026-07-10T17:45:00.000Z",
      deliveredAt: "2026-07-10T17:40:00.000Z",
      deliveredToName: "João Pereira",
      deliveredToDocument: "123.456.789-09",
      deliveryMethod: "Retirada no balcão",
      deliveryNotes: "Lacres conferidos.",
      inmetroRepairMarkNumber: "MR-778899",
      inmetroRepairMarkIssuedAt: "2026-07-09T13:00:00.000Z",
      technicianSignature: {
        signerName: "Carlos Lima",
        signedAt: "2026-07-10T17:44:00.000Z",
        dataUrl: QR,
      },
      clientSignature: null,
    },
    execution: {
      servicePerformed: "Troca da célula de carga e ajuste.",
      partsUsedSummary: "Célula de carga CEL-220",
      technicalNotes: null,
      result: "Aprovado",
      finishedAt: "2026-07-09T19:20:00.000Z",
      items: [
        {
          description: "Célula de carga",
          quantity: 1,
          unit: "un",
          unitPriceCents: 1234567,
          totalPriceCents: 1234567,
          type: "part",
        },
        {
          description: "Mão de obra",
          quantity: 2,
          unit: "h",
          unitPriceCents: 15000,
          totalPriceCents: 30000,
          type: "service",
        },
      ],
      subtotalServicesCents: 30000,
      subtotalPartsCents: 1234567,
      totalCents: 1264567,
    },
  };
}

export function industrialDeliveryReceiptFixture(): ServiceOrderDeliveryReceiptData {
  const data = deliveryReceiptFixture();
  return {
    ...foreignIntakeFixture(),
    delivery: { ...data.delivery, clientSignature: null },
    execution: {
      ...data.execution,
      items: [],
      subtotalServicesCents: 0,
      subtotalPartsCents: 0,
      totalCents: 0,
    },
  };
}

export function tagFixture(): ServiceOrderTagData {
  return {
    serviceOrderNumber: "OS-2026-0042",
    customerName: "Coxilha Branca Indústria de Alimentos Ltda",
    assetName: "Balança comercial",
    serialNumber: "TL-998877",
    patrimonyNumber: "PAT-0042",
    openedAt: "2026-06-20T15:04:00.000Z",
    qrCodeDataUrl: QR,
    timeZone: "America/Sao_Paulo",
  };
}

export function labelFixture(): LabelData {
  return {
    jobId: "CAL-2026-0042",
    labName: "Laboratório Metrológico Pampa Ltda",
    assetTag: "BAL-07",
    calibrationDate: "2026-10-03T01:30:00.000Z",
    qrCodeDataUrl: QR,
    timeZone: "America/Sao_Paulo",
    accreditationMark: { text: "CAL 0123", imageDataUrl: QR },
  };
}
