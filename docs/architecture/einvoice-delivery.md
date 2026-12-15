# E-invoice delivery and accounting hand-offs

The lab's billing document stays the commercial source of truth and is issued and numbered in
CalibraFácil. Where a country requires a channel for the legal e-invoice, the app hands the issued
document over; it never becomes an access point or an approved platform itself.

## Pieces

- **`packages/einvoice-delivery`** — adapters with no database: Billit and Storecove (Peppol),
  the AFNOR XP Z12-013 flow API (French approved platforms; Pennylane is a preset base URL, any
  other platform is configured by URL plus token or OAuth client credentials), Lexware Office
  (sales vouchers, the XRechnung attached) and the DATEV `EXTF` Buchungsstapel writer (format
  700 / category 21 / version 13, 125 columns, Windows-1252, zipped with the e-invoices). Every
  request goes through an injected `fetch`; the API passes the SSRF-guarded outbound fetch. The
  adapters map provider answers to one status vocabulary: Peppol response codes (AB, IP, UQ, CA,
  RE, AP, PD) and the French lifecycle codes (200–213) read from incoming CDAR flows.
- **Tables (migration 0177)** — `einvoice_connection`: one per unit and channel (`peppol`,
  `fr_platform`, `lexware_office`, `datev`), the integration lifecycle, the credential encrypted
  with `INTEGRATIONS_MASTER_KEY`, the SHA-256 of the per-connection webhook token.
  `einvoice_transmission`: one row per send of a billing document or credit note, the payload as
  sent with its SHA-256 (Lexware keeps a JSON envelope with the voucher and the XRechnung), the
  provider's reference and status, attempts and back-off, the last error with the provider's code.
  A partial unique index allows one open send per document and channel. Both are tenant tables
  under row-level security.
- **API (`apps/api/src/domains/finance/einvoice-delivery`)** — `plan.ts` decides, per channel,
  the format, the recipient (the buyer's Peppol endpoint from its identifiers), the French
  processing rule (B2B, B2BInt and B2C e-reporting, B2G) or what blocks the send.
  `transmissions.ts` queues a send in the request's transaction, then claims it with a lease and
  calls the provider outside any transaction; failures that are the provider's (outage, rate
  limit, network) retry with back-off for about a day, others fail at once, and a refused
  credential moves the connection to `ACTION_REQUIRED`. Every status change writes a
  `financial_audit_log` row (`document.einvoice_*` / `credit_note.einvoice_*`), which is the
  record's timeline. The `einvoice-delivery` cron (every ten minutes) retries due sends, polls
  open ones and reads the French lifecycle flows. The public webhook
  (`POST /api/einvoice-delivery/webhooks/:publicId/:token`) only triggers a poll, except a
  Storecove payload with a response code, which is applied directly once the token matches.
- **Client** — the endpoint group is `@calibra-facil/contracts/einvoice-delivery` and its client
  `@calibra-facil/client-runtime/einvoice-delivery`, created in
  `apps/web/src/utils/einvoice-delivery-api.ts`; only the lazy feature chunks import it, so the lab
  app's first load does not carry it (the group is not in `ENDPOINT_GROUPS`; the API's route test
  lists it explicitly). The transmission machine is `@calibra-facil/schemas/machines/einvoice-delivery`.
- **Web** — Settings → Integrações, "Fatura eletrônica e contabilidade" (lazy chunk), and the
  "Envio eletrônico" section on the billing document and credit note pages.

## QuickBooks Online and Xero (migration 0178)

Two bookkeeping channels, `quickbooks_online` and `xero`, ride on the same tables and flow.

- **Connecting is OAuth 2.0 (authorization code).** One application per server, from the
  `QUICKBOOKS_*` / `XERO_*` settings (`accounting-auth.ts`). `POST
/api/einvoice-delivery/oauth/:provider/start` signs a ten-minute state (HMAC with a key derived
  from `INTEGRATIONS_MASTER_KEY`: provider, organization, user, session, unit, return path). The
  public callback (`GET /api/einvoice-delivery/oauth/:provider/callback`) accepts it only from the
  same browser session and user, for an admin or owner of a laboratory, exchanges the code, reads
  the company (QuickBooks: the realm from the callback and `companyinfo`; Xero: `/connections`
  filtered by the token's `authentication_event_id`) and saves the connection
  (`saveOAuthConnection`). The token bundle (access, refresh, both expiries) is the connection's
  encrypted credential; `remote_account_id` holds the realm or tenant id and
  `authorization_expires_at` the refresh token's expiry. Access tokens are refreshed under a
  `SELECT … FOR UPDATE` on the connection when they are within two minutes of expiry, so two
  workers never spend the same rotating refresh token. A refused refresh (`invalid_grant`) moves
  the connection to `ACTION_REQUIRED`. Disconnect revokes the refresh token.
- **Plan (`accounting-plan.ts`).** Each line's taxes become a tax key (`VAT:standard:20`,
  `GST:standard:5+QST:standard:9.975@CA-QC`, `US_SALES_TAX:standard:4.75@US-NC`; the jurisdiction
  is the document's and is kept only for PST, QST and US sales tax), mapped in the connection's
  config to the provider's code. QuickBooks needs a service item, Xero a revenue account; US
  QuickBooks companies on automated sales tax only mark lines `TAX` or `NON`. Anything unmapped
  blocks the channel with `mapping_missing` and the keys. The document discount is spread over
  the lines (largest remainder) for Xero's `DiscountAmount`; QuickBooks gets one discount line
  with `ApplyTaxAfterDiscount`. The stored payload is the JSON input (`quickbooks-json`,
  `xero-json`).
- **Send (`accounting-send.ts`).** Before the adapter runs, the API adds the remembered contact
  (`accounting_contact_link`, per connection and customer), the provider id of the credit note's
  original invoice on the same connection, and the PDF (rendered as for the download; a failed
  render posts without it and says so). The adapters find or create the customer, adopt a
  document already there with the same number, post with an idempotency key (QuickBooks
  `requestid`, Xero `Idempotency-Key`: the transmission's public id), attach the PDF and, for
  Xero credit notes, allocate them to the open invoice. The provider's computed tax is kept in
  `provider_tax_cents` and the record page warns when it differs.
- **Status.** Bookkeeping sends are `DELIVERED` once posted; the poll (daily) reads `PAID`,
  partial payment (provider status only), and voided or deleted (`REJECTED`). The app-level
  webhooks (`POST /api/einvoice-delivery/webhooks/quickbooks` with `intuit-signature`, CloudEvents;
  `…/webhooks/xero` with `x-xero-signature`, intent-to-receive included) are checked with HMAC
  before any read and only move the next poll of the changed documents forward; a QuickBooks
  payment event is resolved to the invoices it settles. Audit actions are
  `document.accounting_*` / `credit_note.accounting_*`. Accounting channels show on a record only
  once its unit has connected them.

## Legal invoice in Italy, Portugal and Spain (migration 0179)

In these countries the legal invoice has to come from software connected to the SdI (Italy),
certified by the AT (Portugal) or conforming to VERI\*FACTU / TicketBAI (Spain), so the billing
document is a statement and the hand-off asks the national tool to issue the legal invoice. The
providers are `fatture_in_cloud` (OAuth 2.0 code flow, token request as a JSON body), `moloni`
(OAuth 2.0 code flow, grant by `GET` with the developer credentials in the query; 14-day refresh
token) and `holded` (API key, v2 API). Each is its own channel and, like the bookkeeping
providers, shows on a record only once the unit connected it (`isConnectFirstProvider`).

- **Plan (`legal-plan.ts`).** The lines' tax keys map to the issuer's code: a Fatture in Cloud VAT
  type (whose nature carries N2/N4/N6), a Holded tax id, a Moloni tax id for taxable keys and an
  exemption reason (M01–M99) for the others. Moloni also needs the series and the service item
  (`productReference`, resolved to `productId` with `products/getByReference` when the settings are
  saved). The buyer's national tax number (`IT_PIVA`, `PT_NIF`, `ES_NIF`) wins over the EU VAT
  number; `IT_CF` is the codice fiscale; the customer's `einvoiceEndpoint` holds the Codice
  Destinatario or the PEC. Split payment applies to Italian public bodies with VAT; the €2 stamp
  duty to domestic Italian documents with no VAT line above €77.47. Fatture in Cloud and Moloni
  only take euro. The stored payload is `{ accounting, legal }` (`*-json` formats).
- **Send.** The adapters reuse the accounting contact link and, for credit notes, the original
  invoice's provider id and legal number. Idempotency: a marker on the document (Fatture in Cloud
  `subject = 'CF <tracking id>'`, Holded `notes = 'CF:<tracking id>'`, Moloni `our_reference` =
  our number) is looked up before anything is created, so a retry adopts the earlier document;
  a discarded Fatture in Cloud document is sent to the SdI again on retry. Moloni credit-note lines
  are tied to the invoice lines (`related_id`) by position, or all to a single invoice line.
- **Legal reading.** `einvoice_transmission.legal_number`, `legal_status` (`LEGAL_INVOICE_STATUSES`,
  checked in SQL), `legal_status_code` (the SdI receipt: RC, MC, NS, EC01, EC02, DT), `legal_detail`
  (the SdI error, the ATCUD, the VERI\*FACTU series flag) and `legal_status_at`. A change of legal
  status without a transmission status change writes `legal_invoice_legal_updated`. Audit actions
  are `document.legal_invoice_*` / `credit_note.legal_invoice_*`. The issuer's PDF (and the
  FatturaPA XML) are fetched on demand by `GET /api/einvoice-delivery/transmissions/:id/legal/:file`;
  no copy is stored.
- **Webhooks.** Fatture in Cloud: one app-level endpoint (`/webhooks/fatture-in-cloud`, GET for the
  verification challenge, POST for CloudEvents), each request's `Authorization` JWT checked with
  ES256 against the published key, the issuer, the expiry and the audience; the subscription is
  created per company on connect and removed on disconnect. Holded: the per-connection URL is
  registered in Holded on connect, and its `whsec_` secret (stored with the API key in the
  encrypted credential) checks `x-holded-webhook-signature`. Moloni is polled. The cron also
  refreshes OAuth authorizations within three days of expiry.

## Verified only against public documentation

None of the providers was called. What the code assumes from their public docs, to confirm in a
sandbox before production:

- Billit: `POST /v1/peppol/sendxml` returns an id usable with `GET /v1/orders/{id}`; the account
  check uses `GET /v1/account/accountInformation` (a 404 is tolerated).
- Storecove: the ISO 6523 → Storecove scheme table (`BE:EN`, `BE:VAT`, `FR:SIRET`…), the discovery
  scheme in lower case, and the webhook body fields (`guid`, `event`, `responseCode`).
- XP Z12-013: the CDAR element names read for the referenced invoice and the status code.
- Lexware Office: the category ids for domestic and third-country services; the reverse-charge and
  exempt categories are chosen by the lab from the account's posting categories.
- DATEV: the default SKR03/SKR04 revenue accounts are suggestions for the accounting firm to
  confirm.
- QuickBooks Online: minor version 75; `requestid` idempotency on POST; the query language's
  backslash escape; `DocNumber` at most 21 characters; the `610` fault for a deleted entity; a
  void read as `TotalAmt` 0 with "Voided" in `PrivateNote`; `PrimaryTaxIdentifier` on customers;
  the Attachable upload with `IncludeOnSend`; the CloudEvents webhook (`intuitaccountid`,
  `intuitentityid`, `qbo.<entity>.<event>.v1`).
- Xero: the granular scopes for apps created after March 2026; `Idempotency-Key` on PUT; the
  `where` filters on `ContactNumber`, `Name` and `CreditNoteNumber`; `InvoiceNumbers` on
  `/Invoices`; line `TaxAmount` and `DiscountAmount` overrides; the credit-note allocation body;
  the `/Date(…)/` date format; 404 for a deleted document; the webhook signature and
  intent-to-receive.
- Fatture in Cloud: the `q` filter syntax (`subject = '…'`, `vat_number = '…'`); the mapping of
  `ei_status` to SdI receipts (`sent` read as delivered, RC; `not_delivered` as MC; `no_response` as
  DT); `use_split_payment`, `stamp_duty` and `ei_data.invoice_number` on credit notes; the temporary
  `url` of the PDF; a 403 with `Retry-After` meaning a quota, not refused credentials.
- Moloni: JSON bodies with `json=true`; field errors returned as `["<code> <field>", …]`; `getOne` by
  `our_reference`; `status` 0/1 for draft/closed; `reconciled_value` for payment; `document_product_id`
  on the original's lines; `atcud` read only when present; the `state` parameter echoed by the
  authorization page; the PDF link from `documents/getPDFLink`.
- Holded: the v2 API (`/api/v2/invoices`, `/credit-notes`, `/approve`, `/pdf`, `/numbering-series`,
  `/taxes`, `/webhooks`); `tax_operation` values (`general`, `intra`, `exento`); finding an earlier
  document by contact and date and the `notes` marker; the webhook body carrying the document `id`.

## National clearance: KSeF and CFDI (migration 0180)

The same framework carries the two clearance systems, where the invoice counts only once the tax
authority registers it:

- **KSeF (`ksef` channel, direct).** `packages/einvoice-delivery/src/ksef/` writes the FA(3)
  (`fa3.ts`, schema `FA (3)` 1-0E, a KOR correction cites the original's KSeF number) and talks to
  KSeF 2.0 (`client.ts`): a challenge, the KSeF token encrypted with RSA-OAEP under the Ministry's
  `KsefTokenEncryption` key, the authentication status, the access token, an online session with an
  AES-256-CBC key wrapped under `SymmetricKeyEncryption`, the encrypted invoice, the session closed.
  The send ends in `SUBMITTED` with the KOD I verification link; the poll (a minute later, then the
  cron) reads the KSeF number and the UPO into `CLEARED`; a duplicate (440) is read as its original
  number. A KSeF document is never voided.
- **CFDI (`cfdi` channel, SW Sapien).** `src/cfdi/` builds the CFDI 4.0 ingreso, egreso (related 01
  to the original UUID) and the Pagos 2.0 complement from the billing source (`draft.ts`, `model.ts`);
  the plan stores the draft, and at send time the adapter writes the XML with the date in the lab's
  zone, builds the cadena original in TypeScript, seals it with the unit's CSD (`csd.ts`) and stamps it
  (`sw.ts`, `POST /cfdi33/stamp/v4`); the stamped XML replaces the payload and is kept as the receipt.
  Cancellation (`POST /cfdi33/cancel/csd`, reasons 01–04) moves the send to `CANCEL_REQUESTED`; the
  SAT status service (`sat-status.ts`) settles it to `CANCELLED`, or back to `CLEARED` when the
  receiver refuses. A document or credit note with a live CFDI is not voided.
- **Tables.** `einvoice_connection` keeps the CSD: the certificate and its number in clear, the
  private key and its password sealed with the signing keyring (`sealSigningCredential`, bound to the
  organization, unit and certificate number). `einvoice_transmission` gains the clearance number and
  time, the receipt (UPO or stamped XML), the verification link, the CFDI send options, the
  cancellation (reason, replacement UUID, times, acuse) and `payment_receipt` as a third subject for
  the payment complement. The machine gains `CLEARED`, `CANCEL_REQUESTED` and `CANCELLED`.
- **Tests.** The FA(3) and CFDI XML are validated against the vendored official schemas, and the
  cadena original is compared with the SAT stylesheet run in SaxonJS
  (`packages/einvoice-delivery/validation/README.md`).

### Verified only against documentation

- KSeF 2.0: the flow, the field names and the status codes come from the Ministry's documentation
  repository and OpenAPI (`CIRFMF/ksef-docs`); nothing was sent to the test or demo environment.
  The sandbox environment of a connection is the pre-production (DEMO) environment.
- SW Sapien: the stamp, cancel, authenticate and balance endpoints and their JSON come from SW's
  public Postman collection; the 307 "timbre previo" reply carrying the previous stamp is from SW's
  error list.
- The SAT status service (`ConsultaCFDIService.svc`, `Consulta`): the SOAP action and the response
  element names follow public descriptions, not a live call.
