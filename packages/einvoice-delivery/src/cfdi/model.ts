import {
  amount,
  serializeXml,
  type XmlNode,
} from "@calibra-facil/einvoice/xml";

const CFDI_NAMESPACE = "http://www.sat.gob.mx/cfd/4";
const PAGOS_NAMESPACE = "http://www.sat.gob.mx/Pagos20";
const XSI = "http://www.w3.org/2001/XMLSchema-instance";
const SCHEMA_LOCATION =
  "http://www.sat.gob.mx/cfd/4 http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd";
const PAGOS_SCHEMA_LOCATION =
  "http://www.sat.gob.mx/Pagos20 http://www.sat.gob.mx/sitio_internet/cfd/Pagos/Pagos20.xsd";

type CfdiKind = "I" | "E" | "P";

export type CfdiTransfer = {
  baseCents: number;
  tax: "002";
  factor: "Tasa" | "Exento";
  rate: string | null;
  amountCents: number | null;
};

export type CfdiConcept = {
  productCode: string;
  quantity: string;
  unitCode: string;
  description: string;
  unitValueCents: number;
  amountCents: number;
  discountCents: number | null;
  taxObject: "01" | "02";
  transfers: CfdiTransfer[];
};

export type CfdiRelatedDocument = {
  uuid: string;
  currency: string;
  installment: number;
  previousBalanceCents: number;
  paidCents: number;
  remainingCents: number;
  taxObject: "01" | "02";
  transfers: CfdiTransfer[];
};

type CfdiPayment = {
  date: string;
  form: string;
  currency: string;
  amountCents: number;
  documents: CfdiRelatedDocument[];
};

export type CfdiDraft = {
  kind: CfdiKind;
  series: string | null;
  folio: string | null;
  paymentForm: string | null;
  paymentMethod: "PUE" | "PPD" | null;
  subtotalCents: number;
  discountCents: number | null;
  currency: string;
  totalCents: number;
  exportation: "01";
  expeditionPostalCode: string;
  related: { type: string; uuids: string[] } | null;
  issuer: { rfc: string; name: string; regime: string };
  receiver: {
    rfc: string;
    name: string;
    postalCode: string;
    foreignResidence: string | null;
    foreignTaxId: string | null;
    regime: string;
    use: string;
  };
  concepts: CfdiConcept[];
  payment: CfdiPayment | null;
};

export type CfdiSeal = {
  date: string;
  certificateNumber: string;
  certificateBase64: string;
};

type Attribute = readonly [string, string | null];

function money(cents: number): string {
  return amount(cents);
}

function moneyOrZero(kind: CfdiKind, cents: number): string {
  return kind === "P" ? "0" : money(cents);
}

function present(
  attributes: readonly Attribute[],
): Array<readonly [string, string]> {
  return attributes.flatMap(([key, value]) =>
    value === null || value === "" ? [] : [[key, value] as const],
  );
}

function node(
  name: string,
  attributes: readonly Attribute[],
  children: readonly (XmlNode | null)[] = [],
): XmlNode {
  return {
    name,
    attributes: present(attributes),
    children: children.filter((child) => child !== null),
    text: null,
  };
}

function transferAttributes(transfer: CfdiTransfer): Attribute[] {
  return [
    ["Base", money(transfer.baseCents)],
    ["Impuesto", transfer.tax],
    ["TipoFactor", transfer.factor],
    ["TasaOCuota", transfer.rate],
    [
      "Importe",
      transfer.amountCents === null ? null : money(transfer.amountCents),
    ],
  ];
}

function drTransferAttributes(transfer: CfdiTransfer): Attribute[] {
  return [
    ["BaseDR", money(transfer.baseCents)],
    ["ImpuestoDR", transfer.tax],
    ["TipoFactorDR", transfer.factor],
    ["TasaOCuotaDR", transfer.rate],
    [
      "ImporteDR",
      transfer.amountCents === null ? null : money(transfer.amountCents),
    ],
  ];
}

function pTransferAttributes(transfer: CfdiTransfer): Attribute[] {
  return [
    ["BaseP", money(transfer.baseCents)],
    ["ImpuestoP", transfer.tax],
    ["TipoFactorP", transfer.factor],
    ["TasaOCuotaP", transfer.rate],
    [
      "ImporteP",
      transfer.amountCents === null ? null : money(transfer.amountCents),
    ],
  ];
}

function transferKey(transfer: CfdiTransfer): string {
  return `${transfer.tax}|${transfer.factor}|${transfer.rate ?? ""}`;
}

function groupTransfers(transfers: readonly CfdiTransfer[]): CfdiTransfer[] {
  const groups = new Map<string, CfdiTransfer>();
  for (const transfer of transfers) {
    const key = transferKey(transfer);
    const current = groups.get(key);
    if (current) {
      current.baseCents += transfer.baseCents;
      if (current.amountCents !== null && transfer.amountCents !== null) {
        current.amountCents += transfer.amountCents;
      }
    } else {
      groups.set(key, { ...transfer });
    }
  }
  return [...groups.values()];
}

function documentTransfers(draft: CfdiDraft): CfdiTransfer[] {
  return groupTransfers(draft.concepts.flatMap((concept) => concept.transfers));
}

function taxedAmount(transfers: readonly CfdiTransfer[]): number | null {
  const taxed = transfers.filter((transfer) => transfer.factor !== "Exento");
  if (taxed.length === 0) return null;
  return taxed.reduce((sum, transfer) => sum + (transfer.amountCents ?? 0), 0);
}

function comprobanteAttributes(draft: CfdiDraft, seal: CfdiSeal): Attribute[] {
  return [
    ["Version", "4.0"],
    ["Serie", draft.series],
    ["Folio", draft.folio],
    ["Fecha", seal.date],
    ["FormaPago", draft.paymentForm],
    ["NoCertificado", seal.certificateNumber],
    ["SubTotal", moneyOrZero(draft.kind, draft.subtotalCents)],
    [
      "Descuento",
      draft.discountCents && draft.discountCents > 0
        ? money(draft.discountCents)
        : null,
    ],
    ["Moneda", draft.currency],
    ["Total", moneyOrZero(draft.kind, draft.totalCents)],
    ["TipoDeComprobante", draft.kind],
    ["Exportacion", draft.exportation],
    ["MetodoPago", draft.paymentMethod],
    ["LugarExpedicion", draft.expeditionPostalCode],
  ];
}

function conceptAttributes(
  draft: CfdiDraft,
  concept: CfdiConcept,
): Attribute[] {
  return [
    ["ClaveProdServ", concept.productCode],
    ["Cantidad", concept.quantity],
    ["ClaveUnidad", concept.unitCode],
    ["Descripcion", concept.description],
    ["ValorUnitario", moneyOrZero(draft.kind, concept.unitValueCents)],
    ["Importe", moneyOrZero(draft.kind, concept.amountCents)],
    [
      "Descuento",
      concept.discountCents && concept.discountCents > 0
        ? money(concept.discountCents)
        : null,
    ],
    ["ObjetoImp", concept.taxObject],
  ];
}

function receiverAttributes(draft: CfdiDraft): Attribute[] {
  return [
    ["Rfc", draft.receiver.rfc],
    ["Nombre", draft.receiver.name],
    ["DomicilioFiscalReceptor", draft.receiver.postalCode],
    ["ResidenciaFiscal", draft.receiver.foreignResidence],
    ["NumRegIdTrib", draft.receiver.foreignTaxId],
    ["RegimenFiscalReceptor", draft.receiver.regime],
    ["UsoCFDI", draft.receiver.use],
  ];
}

function paymentTotals(payment: CfdiPayment): Attribute[] {
  const transfers = groupTransfers(
    payment.documents.flatMap((document) => document.transfers),
  );
  const byRate = (rate: string) =>
    transfers.find(
      (transfer) => transfer.factor === "Tasa" && transfer.rate === rate,
    );
  const exempt = transfers.find((transfer) => transfer.factor === "Exento");
  const pair = (rate: string, base: string, tax: string): Attribute[] => {
    const found = byRate(rate);
    return found
      ? [
          [base, money(found.baseCents)],
          [tax, money(found.amountCents ?? 0)],
        ]
      : [];
  };
  return [
    ...pair(
      "0.160000",
      "TotalTrasladosBaseIVA16",
      "TotalTrasladosImpuestoIVA16",
    ),
    ...pair("0.080000", "TotalTrasladosBaseIVA8", "TotalTrasladosImpuestoIVA8"),
    ...pair("0.000000", "TotalTrasladosBaseIVA0", "TotalTrasladosImpuestoIVA0"),
    ["TotalTrasladosBaseIVAExento", exempt ? money(exempt.baseCents) : null],
    ["MontoTotalPagos", money(payment.amountCents)],
  ];
}

function relatedDocumentAttributes(document: CfdiRelatedDocument): Attribute[] {
  return [
    ["IdDocumento", document.uuid],
    ["MonedaDR", document.currency],
    ["EquivalenciaDR", "1"],
    ["NumParcialidad", String(document.installment)],
    ["ImpSaldoAnt", money(document.previousBalanceCents)],
    ["ImpPagado", money(document.paidCents)],
    ["ImpSaldoInsoluto", money(document.remainingCents)],
    ["ObjetoImpDR", document.taxObject],
  ];
}

function paymentNode(payment: CfdiPayment): XmlNode {
  const transfers = groupTransfers(
    payment.documents.flatMap((document) => document.transfers),
  );
  return node(
    "pago20:Pagos",
    [["Version", "2.0"]],
    [
      node("pago20:Totales", paymentTotals(payment)),
      node(
        "pago20:Pago",
        [
          ["FechaPago", payment.date],
          ["FormaDePagoP", payment.form],
          ["MonedaP", payment.currency],
          ["TipoCambioP", "1"],
          ["Monto", money(payment.amountCents)],
        ],
        [
          ...payment.documents.map((document) =>
            node(
              "pago20:DoctoRelacionado",
              relatedDocumentAttributes(document),
              [
                document.transfers.length > 0
                  ? node(
                      "pago20:ImpuestosDR",
                      [],
                      [
                        node(
                          "pago20:TrasladosDR",
                          [],
                          document.transfers.map((transfer) =>
                            node(
                              "pago20:TrasladoDR",
                              drTransferAttributes(transfer),
                            ),
                          ),
                        ),
                      ],
                    )
                  : null,
              ],
            ),
          ),
          transfers.length > 0
            ? node(
                "pago20:ImpuestosP",
                [],
                [
                  node(
                    "pago20:TrasladosP",
                    [],
                    transfers.map((transfer) =>
                      node("pago20:TrasladoP", pTransferAttributes(transfer)),
                    ),
                  ),
                ],
              )
            : null,
        ],
      ),
    ],
  );
}

export function cfdiXml(
  draft: CfdiDraft,
  seal: CfdiSeal,
  sello: string | null,
): string {
  const transfers = documentTransfers(draft);
  const totalTransferred = taxedAmount(transfers);
  const namespaces: Attribute[] = draft.payment
    ? [
        ["xmlns:cfdi", CFDI_NAMESPACE],
        ["xmlns:pago20", PAGOS_NAMESPACE],
        ["xmlns:xsi", XSI],
        ["xsi:schemaLocation", `${SCHEMA_LOCATION} ${PAGOS_SCHEMA_LOCATION}`],
      ]
    : [
        ["xmlns:cfdi", CFDI_NAMESPACE],
        ["xmlns:xsi", XSI],
        ["xsi:schemaLocation", SCHEMA_LOCATION],
      ];
  const root = node(
    "cfdi:Comprobante",
    [
      ...namespaces,
      ...comprobanteAttributes(draft, seal),
      ["Sello", sello ?? ""],
      ["Certificado", seal.certificateBase64],
    ],
    [
      draft.related
        ? node(
            "cfdi:CfdiRelacionados",
            [["TipoRelacion", draft.related.type]],
            draft.related.uuids.map((uuid) =>
              node("cfdi:CfdiRelacionado", [["UUID", uuid]]),
            ),
          )
        : null,
      node("cfdi:Emisor", [
        ["Rfc", draft.issuer.rfc],
        ["Nombre", draft.issuer.name],
        ["RegimenFiscal", draft.issuer.regime],
      ]),
      node("cfdi:Receptor", receiverAttributes(draft)),
      node(
        "cfdi:Conceptos",
        [],
        draft.concepts.map((concept) =>
          node("cfdi:Concepto", conceptAttributes(draft, concept), [
            concept.transfers.length > 0
              ? node(
                  "cfdi:Impuestos",
                  [],
                  [
                    node(
                      "cfdi:Traslados",
                      [],
                      concept.transfers.map((transfer) =>
                        node("cfdi:Traslado", transferAttributes(transfer)),
                      ),
                    ),
                  ],
                )
              : null,
          ]),
        ),
      ),
      transfers.length > 0
        ? node(
            "cfdi:Impuestos",
            [
              [
                "TotalImpuestosTrasladados",
                totalTransferred === null ? null : money(totalTransferred),
              ],
            ],
            [
              node(
                "cfdi:Traslados",
                [],
                transfers.map((transfer) =>
                  node("cfdi:Traslado", transferAttributes(transfer)),
                ),
              ),
            ],
          )
        : null,
      draft.payment
        ? node("cfdi:Complemento", [], [paymentNode(draft.payment)])
        : null,
    ],
  );
  return serializeXml(root);
}

function cadenaValues(attributes: readonly Attribute[]): string[] {
  return attributes.flatMap(([, value]) =>
    value === null || value === "" ? [] : [value.replace(/\s+/g, " ").trim()],
  );
}

export function cadenaOriginal(draft: CfdiDraft, seal: CfdiSeal): string {
  const values: string[] = [
    ...cadenaValues(comprobanteAttributes(draft, seal)),
  ];
  if (draft.related) {
    values.push(draft.related.type, ...draft.related.uuids);
  }
  values.push(draft.issuer.rfc, draft.issuer.name, draft.issuer.regime);
  values.push(...cadenaValues(receiverAttributes(draft)));
  for (const concept of draft.concepts) {
    values.push(...cadenaValues(conceptAttributes(draft, concept)));
    for (const transfer of concept.transfers) {
      values.push(...cadenaValues(transferAttributes(transfer)));
    }
  }
  const transfers = documentTransfers(draft);
  if (transfers.length > 0) {
    for (const transfer of transfers) {
      values.push(...cadenaValues(transferAttributes(transfer)));
    }
    const total = taxedAmount(transfers);
    if (total !== null) values.push(money(total));
  }
  if (draft.payment) {
    const payment = draft.payment;
    values.push("2.0", ...cadenaValues(paymentTotals(payment)));
    values.push(
      payment.date,
      payment.form,
      payment.currency,
      "1",
      money(payment.amountCents),
    );
    for (const document of payment.documents) {
      values.push(...cadenaValues(relatedDocumentAttributes(document)));
      for (const transfer of document.transfers) {
        values.push(...cadenaValues(drTransferAttributes(transfer)));
      }
    }
    for (const transfer of groupTransfers(
      payment.documents.flatMap((document) => document.transfers),
    )) {
      values.push(...cadenaValues(pTransferAttributes(transfer)));
    }
  }
  return `||${values.join("|")}||`;
}
