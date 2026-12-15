# Tax-aware billing documents

International Phase 3a (`/tmp/intl/synthesis/SPEC.md` §4.1–4.5, decision D2). Billing documents carry
tax lines, frozen party identifiers and legal mentions. No e-invoice format is produced yet: this is
the data an EN 16931 writer (Phase 3b) and the national hand-offs will read. Brazil is unchanged: ISS and
IBS/CBS stay on the NFS-e and a Brazilian document has no tax line.

## Where things live

| Piece                                                               | Location                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rates, rules, exact totals, mentions, per-item codes (pure, tested) | `packages/shared/src/tax/`                                                                                                                                                                                                              |
| Tables and columns (migration `0170_tax_aware_billing`)             | `billing_document` tax columns and snapshots, `billing_document_tax_line`, `organization_tax_registration`, `customer_tax_exemption`, `customer.party_kind` / `tax_treatment` / `tax_exemption_reason`, `organization.billing_mentions` |
| Resolve, recompute, freeze on issue                                 | `apps/api/src/domains/finance/billing-taxes.ts`                                                                                                                                                                                         |
| PDF template                                                        | `packages/documents/src/billing/`, rendered through Gotenberg by `GET /api/finance/documents/:id/pdf`                                                                                                                                   |
| Settings and exemption routes                                       | `apps/api/src/domains/finance/routes/tax-settings.ts`, `apps/api/src/domains/customers/routes/tax-exemptions.ts`                                                                                                                        |

## Money arithmetic

- Amounts are integer cents; rates are decimal strings with at most four places (`9.975`), parsed
  into scaled `bigint`s. No floating point touches money.
- The discount is spread over the items in proportion to their amounts (largest remainder).
- Tax is computed **per group** (tax type, category, rate, jurisdiction) on the sum of the item
  bases, rounded half away from zero to the cent, as EN 16931 sums VAT per category. The group's tax
  is spread back to the items by largest remainder, so the item taxes always add up to the
  document's.
- Taxes are never compounded: GST and QST (or PST) apply to the same pre-tax base.
- Converted tax totals (GB → GBP; IE, ES, BE → EUR) use an exchange rate typed on the document (up to
  ten decimal places) and its source; the document's own currency is never converted.

## Default treatment

`resolveTaxPlan({ seller, buyer, onDate })`. The seller is the unit (when it has its own country or
address) or the laboratory; a laboratory without a country is Brazilian. The customer's forced
treatment (`standard`, `reverse_charge`, `zero_rated`, `exempt`) wins over the rules.

| Seller                                            | Rule                                                                                                                                                                                                                                                                                | Source                            |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| BR                                                | No tax line; nothing changes                                                                                                                                                                                                                                                        | br.md §3                          |
| FR                                                | 20%; Guadeloupe, Martinique, La Réunion (postcodes 971/972/974) 8.5%; Guyane and Mayotte (973/976) outside VAT                                                                                                                                                                      | fr.md §3.2 (M)                    |
| DE                                                | 19%                                                                                                                                                                                                                                                                                 | de.md §3 (M)                      |
| AT                                                | 20%; customer VAT number warned above EUR 10,000                                                                                                                                                                                                                                    | at.md §3 (M)                      |
| BE                                                | 21%; tax total in EUR                                                                                                                                                                                                                                                               | be.md §3.2–3.3 (M)                |
| NL                                                | 21%                                                                                                                                                                                                                                                                                 | nl.md §3 (M)                      |
| IT                                                | 22%                                                                                                                                                                                                                                                                                 | it.md §3 (L)                      |
| PT                                                | 23%; Madeira (PT-30) 22%; Azores (PT-20) 16%                                                                                                                                                                                                                                        | pt.md §3 (L)                      |
| ES                                                | 21% (rate not stated in the research, confirm); Canarias, Ceuta, Melilla outside VAT; tax total in EUR                                                                                                                                                                              | es.md §3                          |
| IE                                                | 23% (13.5%, 9% offered); tax total in EUR                                                                                                                                                                                                                                           | ie.md §3 (H)                      |
| PL                                                | 23% (confirm)                                                                                                                                                                                                                                                                       | pl.md §3 (L)                      |
| EU seller, EU business buyer with a VAT number    | Reverse charge, 0%, `VATEX-EU-AE`, customer VAT number printed                                                                                                                                                                                                                      | international.md §a1–a2 (H)       |
| EU seller, EU business buyer without a VAT number | Seller's VAT, warning                                                                                                                                                                                                                                                               | ie.md §3 (H)                      |
| EU seller, business outside the EU                | Outside scope, `VATEX-EU-O`                                                                                                                                                                                                                                                         | international.md §a1 (H)          |
| Any seller, individual buyer                      | Seller's tax                                                                                                                                                                                                                                                                        | international.md §a1 (Art. 45)    |
| GB                                                | 20% (5%, 0% offered); foreign business buyer outside the scope of UK VAT; VAT total in GBP                                                                                                                                                                                          | gb.md §3 (H)                      |
| CA                                                | GST 5% or HST 13% (ON), 15% (NB, NL, PE), 14% (NS) by the customer's province; QST 9.975% only when the lab registered for QST; PST 7% (BC), 6% (SK), RST 7% (MB) only when registered and marked as applying to calibration; foreign buyer zero-rated (goods temporarily imported) | ca.md §3 (H rates, M zero-rating) |
| US                                                | No rate table: the lab's registration per state gives the rate and "is calibration taxable here?"; a valid exemption certificate for that state makes the line exempt; expired ones warn                                                                                            | us.md §3, §10                     |
| MX                                                | IVA 16% (8% northern border, 0% offered); foreign business zero-rated export (confirm)                                                                                                                                                                                              | mx.md §3 (M/L)                    |

## Legal mentions

Printed on the PDF and frozen in `billing_document.legal_mentions` at issue. Each lab may replace a
default (Settings → Taxes). None cites an article or clause number (a test enforces it).

| Mention           | Default text                                                                                                                                                                                                                                                                                                                                                                             | Source                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Reverse charge    | Seller-country wording + "Reverse charge": PL _Odwrotne obciążenie_, ES _Inversión del sujeto pasivo_, BE _Autoliquidation / Verlegging van heffing_, NL _Btw verlegd_, FR _Autoliquidation_, DE _Steuerschuldnerschaft des Leistungsempfängers_, AT _Übergang der Steuerschuld auf den Leistungsempfänger_, IT _Inversione contabile_, PT _Autoliquidação_, IE _Reverse charge applies_ | international.md §a2; pl, es, be, nl, fr, de, ie §3 |
| Outside scope     | FR: plain mention without the tax-code article (the invoice rule allows "any other mention"); GB: "Outside the scope of UK VAT"; others: English fallback                                                                                                                                                                                                                                | fr.md §3.1, gb.md §3                                |
| Zero-rated export | CA, MX                                                                                                                                                                                                                                                                                                                                                                                   | ca.md §3, mx.md §3                                  |
| France            | Operation category (services), no early-payment discount, late-payment penalty (ECB rate + 10 points) and the EUR 40 recovery indemnity                                                                                                                                                                                                                                                  | fr.md §3.1                                          |

Identifiers printed per country follow `CountryProfile.printing.invoice` (Phase 1), plus any EU or UK
VAT number; the lab's tax registration numbers (QST, PST, US permits) print beside them.

## Freezing on issue

Issuing (route, `issueDraftBillingDocument`, the service-order paths) recomputes the totals from the
stored lines, then writes `seller_snapshot` and `buyer_snapshot` (name, address, identifiers, tax
registrations) and `legal_mentions`. The receivable installment is the total **with** tax. Issuing is
refused only when a tax total must appear in another currency and no exchange rate was given; the
service-order paths that issue on their own do not block and leave the warning.

The finance state machine is unchanged (no status was added), so no guard SQL was regenerated.

## Deferred

- EN 16931 / UBL / CII / Factur-X generation, Peppol, and the national hand-offs (Phase 3b–3e).
- A tax engine or QBO hand-off for US sales tax by address.
- Document series and numbering per series; invoice deadlines as reminders; VIES evidence on the
  document.
- German §19 small-business and Dutch KOR notes; Italian _bollo_; legal-form, capital and register
  footers (no fields for them yet).
- PDF in German, Dutch, Italian, Polish and Portuguese (pt-PT): those labs get English labels with
  their own legal mentions.
- fr-CA labels for GST/HST/QST (TPS/TVH/TVQ) in the app.
