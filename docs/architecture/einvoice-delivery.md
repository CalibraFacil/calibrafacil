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
