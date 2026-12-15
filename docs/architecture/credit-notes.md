# Credit notes

A credit note credits a customer on an issued billing document, in full or in part. It is its own
record (`billing_credit_note`, `billing_credit_note_item`, `billing_credit_note_tax_line`, migration
`0175_credit_notes`), never a negative `billing_document`: receivables, revenue and the ERP exports
keep reading only billing documents.

## Where things live

| Piece                                       | Location                                                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Rule per country (instrument, series, void) | `packages/shared/src/country/credit-notes.ts`                                                                |
| Balance and plan of a credit (pure, exact)  | `packages/shared/src/tax/credit-notes.ts`                                                                    |
| Lifecycle                                   | `BILLING_CREDIT_NOTE_MACHINE` (`packages/schemas/src/machines/billing.ts`)                                   |
| Routes, locks, numbering, audit             | `apps/api/src/domains/finance/credit-notes.ts`, `routes/credit-notes.ts`                                     |
| PDF and EN 16931 source                     | `apps/api/src/domains/finance/credit-note-documents.ts`, the billing PDF template with `kind: "credit_note"` |
| Lab app                                     | `apps/web/src/features/finance/credit-notes/`                                                                |

## Rules per country

| Seller                                | Instrument                                                                                                 | Series                 | Void an issued one              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------- |
| FR                                    | Avoir (tax credit note)                                                                                    | AV                     | No                              |
| DE, AT                                | Rechnungskorrektur                                                                                         | RK                     | No                              |
| GB, IE, NL                            | Credit note                                                                                                | CN                     | No                              |
| CA                                    | Credit note                                                                                                | CN                     | Yes                             |
| US                                    | Credit note                                                                                                | CM                     | Yes                             |
| BE, ES, IT, PT, PL, any other country | Credit statement (not a tax document); in PL with KSeF connected, its FA(3) correction is the tax document | CN, R, NC, NC, KOR, CN | Yes, unless sent to KSeF        |
| BR                                    | Refused: an NFS-e is cancelled or substituted                                                              | —                      | —                               |
| MX                                    | Credit statement; the fiscal document is the CFDI de egreso sent through the PAC                           | NC                     | Yes, once its CFDI is cancelled |

The tax credit note is issued exactly where the app issues the tax invoice
(`IN_APP_INVOICE_COUNTRIES`); a test in `packages/documents` keeps the two lists equal. Elsewhere the
app's PDF is a billing statement, so the credit is a statement too. The country is the frozen seller
country of the original (a lab without a country is Brazilian).

## Arithmetic

- **Full** copies the original's items, discount, tax lines and totals. It is offered only while the
  document has no live credit note (draft or issued).
- **Partial** credits lines by quantity (at the line's net price after its share of the document
  discount) or by amount (up to what is left on the line). The credited lines carry the original
  line's tax specs (category, rate, jurisdiction, exemption code and text), and tax is computed per
  group on the summed bases with `computeBillingTotals`.
- A tax group never credits more than the original carried; the credit note that uses up every line
  of a group takes exactly what is left of its tax, so partial credits add up to the original to the
  cent (a randomized test checks 400 documents).
- A credited net that does not split evenly over the quantity is printed as one unit at the credited
  amount, so quantity × price equals the line amount, as the e-invoice rules require; the credited
  quantity is kept apart for the balance.

## Lifecycle and guards

`create → DRAFT`, `issue: DRAFT → ISSUED`, `void: DRAFT → VOID` (discard) and `ISSUED → VOID`; the
route refuses voiding an issued one where the rule says so. Creation and issue lock the original
`FOR UPDATE`; writes compare-and-set the status, and the generated trigger refuses any other move
with `CF001`. Numbers are `<series>-<year>-<NNNN>` under an advisory lock per laboratory, series and
year. Every step is audited on the credit note (`entity_type = 'credit_note'`) and on the original.
An original with a live credit note cannot be voided.

The credit note freezes the original's party snapshots, exchange rate and its legal mentions minus
the payment terms (the French late-payment and early-payment-discount mentions).

## Deferred

- Netting credits against receivables, the overview, cash forecast and revenue analytics.
- Sending credit notes to the ERPs (Omie, Conta Azul) and to Peppol or a French PA.
- The portal does not show credit notes.
- National channels still outside the app: SdI, certified software in Portugal, VERI\*FACTU.
  KSeF corrections and the CFDI de egreso are sent from the credit note's "Envio eletrônico"
  section (see [einvoice-delivery.md](einvoice-delivery.md)); a credit note with a live clearance
  (sent to KSeF, or a CFDI not yet cancelled) is not voided.
