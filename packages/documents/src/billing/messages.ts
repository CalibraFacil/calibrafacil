export type BillingDocumentLanguage = "pt-BR" | "en" | "fr" | "es" | "de";

export type BillingDocumentMessages = {
  invoiceTitle: string;
  statementTitle: string;
  statementNotice: string;
  draft: string;
  voided: string;
  number: string;
  issueDate: string;
  dueDate: string;
  seller: string;
  buyer: string;
  description: string;
  quantity: string;
  unitPrice: string;
  tax: string;
  amount: string;
  subtotal: string;
  discount: string;
  taxBase: string;
  taxTotal: string;
  total: string;
  taxSummary: string;
  taxIn: (currency: string) => string;
  exchangeRate: string;
  rateSource: string;
  noTax: string;
  notes: string;
  categories: Record<
    "standard" | "zero_rated" | "exempt" | "reverse_charge" | "outside_scope",
    string
  >;
  salesTax: string;
  registration: (taxType: string, jurisdiction: string | null) => string;
  creditNoteTitle: string;
  creditStatementTitle: string;
  creditStatementNotice: string;
  creditNoteVoided: string;
  creditedInvoice: string;
  creditedStatement: string;
  creditReason: string;
};

const pt: BillingDocumentMessages = {
  invoiceTitle: "Fatura",
  statementTitle: "Documento de cobrança",
  statementNotice: "Este documento não é um documento fiscal.",
  draft: "Rascunho",
  voided: "Anulado",
  number: "Número",
  issueDate: "Emissão",
  dueDate: "Vencimento",
  seller: "Emitente",
  buyer: "Cliente",
  description: "Descrição",
  quantity: "Qtd.",
  unitPrice: "Unitário",
  tax: "Imposto",
  amount: "Valor",
  subtotal: "Subtotal",
  discount: "Desconto",
  taxBase: "Base",
  taxTotal: "Total de impostos",
  total: "Total",
  taxSummary: "Resumo dos impostos",
  taxIn: (currency) => `Total de impostos em ${currency}`,
  exchangeRate: "Câmbio",
  rateSource: "Fonte",
  noTax: "Sem imposto",
  notes: "Observações",
  categories: {
    standard: "Tributado",
    zero_rated: "Alíquota zero",
    exempt: "Isento",
    reverse_charge: "Autoliquidação",
    outside_scope: "Fora do campo de incidência",
  },
  salesTax: "Imposto sobre vendas",
  registration: (taxType, jurisdiction) =>
    `Registro ${taxType}${jurisdiction ? ` (${jurisdiction})` : ""}`,
  creditNoteTitle: "Nota de crédito",
  creditStatementTitle: "Documento de crédito",
  creditStatementNotice: "Este documento não é uma nota de crédito fiscal.",
  creditNoteVoided: "Anulada",
  creditedInvoice: "Fatura de origem",
  creditedStatement: "Documento de origem",
  creditReason: "Motivo",
};

const en: BillingDocumentMessages = {
  invoiceTitle: "Invoice",
  statementTitle: "Billing statement",
  statementNotice: "This document is not a tax invoice.",
  draft: "Draft",
  voided: "Void",
  number: "Number",
  issueDate: "Issue date",
  dueDate: "Due date",
  seller: "From",
  buyer: "Bill to",
  description: "Description",
  quantity: "Qty",
  unitPrice: "Unit price",
  tax: "Tax",
  amount: "Amount",
  subtotal: "Subtotal",
  discount: "Discount",
  taxBase: "Base",
  taxTotal: "Total tax",
  total: "Total",
  taxSummary: "Tax summary",
  taxIn: (currency) => `Total tax in ${currency}`,
  exchangeRate: "Exchange rate",
  rateSource: "Source",
  noTax: "No tax",
  notes: "Notes",
  categories: {
    standard: "Standard",
    zero_rated: "Zero-rated",
    exempt: "Exempt",
    reverse_charge: "Reverse charge",
    outside_scope: "Outside the scope",
  },
  salesTax: "Sales tax",
  registration: (taxType, jurisdiction) =>
    `${taxType} registration${jurisdiction ? ` (${jurisdiction})` : ""}`,
  creditNoteTitle: "Credit note",
  creditStatementTitle: "Credit statement",
  creditStatementNotice: "This document is not a tax credit note.",
  creditNoteVoided: "Void",
  creditedInvoice: "Original invoice",
  creditedStatement: "Original statement",
  creditReason: "Reason",
};

const fr: BillingDocumentMessages = {
  invoiceTitle: "Facture",
  statementTitle: "Relevé de facturation",
  statementNotice: "Ce document n'est pas une facture.",
  draft: "Brouillon",
  voided: "Annulée",
  number: "Numéro",
  issueDate: "Date d'émission",
  dueDate: "Échéance",
  seller: "Émetteur",
  buyer: "Client",
  description: "Désignation",
  quantity: "Qté",
  unitPrice: "Prix unitaire HT",
  tax: "Taxe",
  amount: "Montant HT",
  subtotal: "Total HT",
  discount: "Remise",
  taxBase: "Base",
  taxTotal: "Total des taxes",
  total: "Total TTC",
  taxSummary: "Récapitulatif des taxes",
  taxIn: (currency) => `Total des taxes en ${currency}`,
  exchangeRate: "Taux de change",
  rateSource: "Source",
  noTax: "Sans taxe",
  notes: "Remarques",
  categories: {
    standard: "Taux normal",
    zero_rated: "Taux zéro",
    exempt: "Exonéré",
    reverse_charge: "Autoliquidation",
    outside_scope: "Hors champ",
  },
  salesTax: "Taxe de vente",
  registration: (taxType, jurisdiction) =>
    `N° d'inscription ${taxType}${jurisdiction ? ` (${jurisdiction})` : ""}`,
  creditNoteTitle: "Avoir",
  creditStatementTitle: "Relevé d'avoir",
  creditStatementNotice: "Ce document n'est pas un avoir au sens fiscal.",
  creditNoteVoided: "Annulé",
  creditedInvoice: "Facture d'origine",
  creditedStatement: "Relevé d'origine",
  creditReason: "Motif",
};

const es: BillingDocumentMessages = {
  invoiceTitle: "Factura",
  statementTitle: "Documento de cobro",
  statementNotice: "Este documento no es una factura fiscal.",
  draft: "Borrador",
  voided: "Anulado",
  number: "Número",
  issueDate: "Fecha de emisión",
  dueDate: "Vencimiento",
  seller: "Emisor",
  buyer: "Cliente",
  description: "Descripción",
  quantity: "Cant.",
  unitPrice: "Precio unitario",
  tax: "Impuesto",
  amount: "Importe",
  subtotal: "Subtotal",
  discount: "Descuento",
  taxBase: "Base imponible",
  taxTotal: "Total de impuestos",
  total: "Total",
  taxSummary: "Resumen de impuestos",
  taxIn: (currency) => `Total de impuestos en ${currency}`,
  exchangeRate: "Tipo de cambio",
  rateSource: "Fuente",
  noTax: "Sin impuesto",
  notes: "Observaciones",
  categories: {
    standard: "General",
    zero_rated: "Tasa cero",
    exempt: "Exento",
    reverse_charge: "Inversión del sujeto pasivo",
    outside_scope: "No sujeto",
  },
  salesTax: "Impuesto sobre ventas",
  registration: (taxType, jurisdiction) =>
    `Registro ${taxType}${jurisdiction ? ` (${jurisdiction})` : ""}`,
  creditNoteTitle: "Nota de crédito",
  creditStatementTitle: "Documento de abono",
  creditStatementNotice: "Este documento no es una nota de crédito fiscal.",
  creditNoteVoided: "Anulada",
  creditedInvoice: "Factura de origen",
  creditedStatement: "Documento de origen",
  creditReason: "Motivo",
};

const de: BillingDocumentMessages = {
  invoiceTitle: "Rechnung",
  statementTitle: "Abrechnungsbeleg",
  statementNotice:
    "Dieses Dokument ist keine Rechnung im Sinne des Umsatzsteuerrechts.",
  draft: "Entwurf",
  voided: "Storniert",
  number: "Rechnungsnummer",
  issueDate: "Rechnungsdatum",
  dueDate: "Fällig am",
  seller: "Leistender Unternehmer",
  buyer: "Leistungsempfänger",
  description: "Leistung",
  quantity: "Menge",
  unitPrice: "Einzelpreis netto",
  tax: "USt.",
  amount: "Betrag netto",
  subtotal: "Nettobetrag",
  discount: "Nachlass",
  taxBase: "Bemessungsgrundlage",
  taxTotal: "Umsatzsteuer gesamt",
  total: "Gesamtbetrag brutto",
  taxSummary: "Aufschlüsselung der Umsatzsteuer",
  taxIn: (currency) => `Umsatzsteuer in ${currency}`,
  exchangeRate: "Umrechnungskurs",
  rateSource: "Quelle",
  noTax: "Ohne USt.",
  notes: "Bemerkungen",
  categories: {
    standard: "Regelsteuersatz",
    zero_rated: "Nullsatz",
    exempt: "Steuerfrei",
    reverse_charge: "Steuerschuldnerschaft des Leistungsempfängers",
    outside_scope: "Nicht steuerbar",
  },
  salesTax: "Umsatzsteuer",
  registration: (taxType, jurisdiction) =>
    `${taxType}-Registrierung${jurisdiction ? ` (${jurisdiction})` : ""}`,
  creditNoteTitle: "Rechnungskorrektur",
  creditStatementTitle: "Korrekturbeleg",
  creditStatementNotice:
    "Dieses Dokument ist keine Rechnungskorrektur im Sinne des Umsatzsteuerrechts.",
  creditNoteVoided: "Storniert",
  creditedInvoice: "Ursprüngliche Rechnung",
  creditedStatement: "Ursprünglicher Beleg",
  creditReason: "Grund der Korrektur",
};

export const BILLING_DOCUMENT_MESSAGES: Record<
  BillingDocumentLanguage,
  BillingDocumentMessages
> = { "pt-BR": pt, en, fr, es, de };
