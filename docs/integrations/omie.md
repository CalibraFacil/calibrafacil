# Omie integration: design note

Omie (omie.com.br) is the second dedicated financial ERP, a peer of Conta Azul. It
plugs into the same shared core (`apps/api/src/domains/finance/integrations/`):
`organization_integration` + `integration_connection` rows, `integration_object_link`
for the local↔remote ids, `integration_sync_run`/`_item` for the runs, the
`integration_event_log` for activity, the cursor table for the polls and the drift
queue. Only the transport, the mappers and the poll are Omie's own (`omie-*.ts`).

## Omie's API in short (public docs only)

- One JSON-RPC style endpoint per resource: `POST https://app.omie.com.br/api/v1/<resource>/`
  with the body `{"call": "<Method>", "app_key": "…", "app_secret": "…", "param": [ {…} ]}`.
  The credentials travel in the body, not in a header. A lab creates them in the Omie
  developer portal (Meus aplicativos) for its own company; each company has its own pair.
- Errors are SOAP-style faults: HTTP 500 with `{"faultstring": "ERROR: …", "faultcode": "SOAP-ENV:Client-…"}`.
  Business errors are pt-BR sentences ("… não cadastrado para o código de integração …",
  "O preenchimento da tag [x] é obrigatório…").
- Limits (help article "Limites de Consumo da API do Omie"): 960 req/min per IP,
  240 req/min per IP + app key + method, 4 simultaneous per IP + app key + method, no
  simultaneous writes to the same record, a repeated identical request inside 60 s is
  refused as "consumo redundante", and the 10th failing request for the same IP + key +
  method blocks that method for 30 min (HTTP 425). Trial/FIT apps: 60 req/min. HTTP 406
  / 204 mean the API add-on is not contracted / not active. "Too many requests" when a
  rate limit is hit.
- Dates are `dd/mm/aaaa`. Pages are at most 100 records (`registros_por_pagina`), 50 for
  services and companies.
- Webhooks exist (configured per app in the developer portal, topics like
  `Financas.ContaReceber.BaixaRealizada`), but they need a public HTTPS endpoint the
  lab registers by hand and their payload/signature is not documented publicly. We
  poll instead (like Conta Azul); webhooks are a later improvement.

## What syncs, which way, when

| Ours                                            | Omie resource / call                                                                                                                     | Direction | Idempotency key                                                |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------- |
| Customer (`customer:<id>`)                      | `geral/clientes` `UpsertCliente`                                                                                                         | push      | `codigo_cliente_integracao = cf-customer-<id>`                 |
| Service of the catalog (`service:<id>`)         | `servicos/servico` `UpsertCadastroServico`                                                                                               | push      | `intEditar.cCodIntServ = cf-service-<id>`                      |
| Billing document, mode **receivable** (default) | `financas/contareceber` `UpsertContaReceber`, one per installment                                                                        | push      | `codigo_lancamento_integracao = cf-bd-<docId>-<n>`             |
| Billing document, mode **service order**        | `servicos/os` `IncluirOS` (stage chosen by the lab; stage 50 "Faturar" lets Omie invoice it, issue the NFS-e and create the receivables) | push      | `Cabecalho.cCodIntOS = cf-bd-<docId>`                          |
| Installment status / receipt                    | `financas/contareceber` `ListarContasReceber` (changed since the watermark)                                                              | poll      | matched by our integration code, or by `nCodOS` of a linked OS |
| Connection test                                 | `geral/empresas` `ListarEmpresas`                                                                                                        | read      | —                                                              |
| Defaults pickers                                | `geral/categorias` `ListarCategorias`, `geral/contacorrente` `ListarContasCorrentes`                                                     | read      | —                                                              |

Materials (products) are not pushed: Omie's product catalog is stock-oriented and the
labs bill services; the catalog run skips them with a note.

- **When**: the same three triggers as Conta Azul. Manual sync per target (Settings →
  Integrations), a per-target schedule (daily/weekly, the core's `schedules`), and the
  billing document's own "send to ERP" / the automatic send after approval
  (`exportBillingDocumentToPrimaryIntegration` → `pushBillingDocument`, which now has an
  Omie branch). The receivables poll runs every 30 min from the integrations cron
  (`runIntegrations`) and on demand.
- **Customer first**: before pushing a billing document the customer is pushed if it has
  no link yet (Omie refuses a receivable for an unknown `codigo_cliente_fornecedor_integracao`).
- **Upsert everywhere it exists**: customers, services and receivables use Omie's
  `Upsert*` calls keyed by our integration code, so a retried or repeated push updates
  the same record instead of duplicating it. An OS has no upsert: once linked it is not
  pushed again (it may already be invoiced); an `IncluirOS` refused with "já cadastrado
  para o código de integração" is recovered with `ConsultarOS` by `cCodIntOS`.
- **Poll → our records**: `RECEBIDO` → installment `PAID` + a `payment_receipt`
  (reference `omie:<codigo_lancamento_omie>`, idempotent), `CANCELADO` → `VOID`,
  `ATRASADO` → `OVERDUE`, `A VENCER` / `VENCE HOJE` / `EM ABERTO` → `OPEN`,
  `PAGTO PARCIAL` → kept open with a warning for review. The document status follows
  its installments with `sync_remote`, exactly as the Conta Azul poll does (same machines,
  never for a document the lab voided), and certificate releases are recomputed.
  The watermark is a day (Omie filters by date), so each poll re-reads the last day;
  reconciliation is idempotent.
- **Drift**: a linked receivable that `ConsultarContaReceber` reports as not registered
  is flagged `remote_missing` on its link, which feeds the shared drift queue
  (Settings → Integrations → Divergências).

## Failures

- Every push is a sync item (`RUNNING → SUCCEEDED/FAILED/DEAD_LETTER`), the run ends
  COMPLETED/PARTIAL/FAILED, the event log carries the Omie message, the billing document's
  export status turns FAILED — the core's behaviour.
- The client classifies Omie's answers: `rate_limited` ("too many requests", "aguarde")
  and `unavailable` (HTTP 5xx without a fault, `PROTO_BYEBYE` excluded) are retried twice
  with backoff; `redundant` is not retried (it clears after 60 s; the next run picks it
  up); `blocked` (HTTP 425, "bloqueada", "consumo indevido") aborts the whole run so we do
  not extend Omie's block; `auth` (invalid app key/secret) aborts and moves the
  integration to `ACTION_REQUIRED` ("update the app key and secret"); `addon_missing`
  (HTTP 406/204) explains the API add-on must be contracted; `validation` is the item's
  error.
- Pacing: one call at a time per app key in this process, at least 350 ms apart
  (≈170/min, under the 240/min per-method limit, and Omie refuses simultaneous writes).

## Credentials

App key and app secret are sealed together (JSON) with `INTEGRATIONS_MASTER_KEY` into
`integration_connection.encrypted_secret` — the core's `encryptIntegrationSecret`.
The config keeps only the key's last four characters for display, the connected
company's name/CNPJ (from `ListarEmpresas`) and the lab's defaults. Saving new
credentials validates them against Omie first; a different company wipes the links and
cursors, as a Conta Azul reconnect to another account does.

## What a lab configures

1. In Omie: Configurações → Aplicativos / developer portal (`developer.omie.com.br`,
   "Meus aplicativos"), copy the app key and app secret of the company. The API add-on
   must be active.
2. In CalibraFácil (Settings → Integrations → Omie): paste both, connect (the test call
   runs), then in **Padrões**: the revenue category (required for receivables), the
   bank account (optional), the billing mode (receivable or service order), for the OS
   mode the stage and the municipal service code / LC 116 item used for lines whose
   service is not synced.
3. Sync customers and services once, then billing documents flow on send/approval and
   payments come back every 30 min.

## One financial ERP per unit

An integration is scoped to one unit (`organization_integration.unit_id`) or to all units
(`unit_id` null, what every integration created before migration 0162 keeps). Every
outbound path routes by the record's unit: the export of a billing document picks the
active financial ERP serving the document's unit (a unit-scoped one first, else an
all-units one; none means `not_configured` and nothing is sent), and a sync run of an
integration loads only its unit's billing documents, service orders, payables, services
and materials, agreements without a unit scope or scoped to it, and the customers with a
billing document, service order or calibration in it (`integrations/unit-scope.ts`; the
worker's generic HTTP path does the same in SQL). Inbound receivables (Omie and Conta
Azul polls) only settle documents of the integration's unit.

At most one active financial ERP serves a unit, whatever the provider: connecting,
enabling, creating or moving an integration is refused (409
`integration_erp_already_active`, naming the other integration and its scope) when an
active one covers the same unit, and an all-units integration overlaps every unit. The
checks run under one advisory lock per laboratory (`integration:financial_erp:<org>`);
the partial unique index `organization_integration_unit_active_uidx` backs the per-unit
case. Rows that already overlapped before 0162 (two all-units integrations) are left
alone. The Conta Azul OAuth state carries the unit, and a callback that would overlap
redirects with `reason=scope_taken`. `PUT /api/integrations/:id/unit` moves an
integration; a provider keeps at most one row per scope, so the upsert of a reconnect
stays unambiguous.

Omie reports the account's CNPJ (`ListarEmpresas`, stored as `connectedCompanyCnpj`).
The list returns `companyCheck` per integration (each covered unit's effective CNPJ,
the unit's own or the laboratory's, against the account's), and connecting with a
mismatch writes an `integration.company_mismatch` warning event. Nothing is blocked.
Conta Azul and the generic connector expose no account CNPJ (`unavailable`).

## Not verified without an Omie account

The exact fault strings for auth/limit errors, whether `UpsertContaReceber` accepts
`codigo_cliente_fornecedor_integracao` for a client upserted with that code (the docs say
so), `nCodOS` on receivables generated by an invoiced OS, and the codes of
`codigo_tipo_documento` used to guess the payment method. The live contract spec
(`omie-contract.live.spec.ts`, skipped unless `OMIE_APP_KEY`/`OMIE_APP_SECRET` are set)
exercises the read calls and one customer upsert.
