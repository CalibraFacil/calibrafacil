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
