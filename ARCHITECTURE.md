# Architecture tour

A short walk through Calibra Fácil for a first contribution. Each stop links the note in
[`docs/architecture/`](./docs/architecture) that holds the details; [`CLAUDE.md`](./CLAUDE.md) and
[`AGENTS.md`](./AGENTS.md) list every enforced rule.

## The shape

```
 browser ─▶ apps/web (lab app)      apps/portal (client portal)     apps/desktop + apps/local-server
              │  @calibra-facil/client-runtime │  fetch /api/portal/*      │  SQLite, outbox, sync
              └──────────────┬─────────────────┴───────────────────────────┘
                             ▼
                  apps/api (Hono, Bun) ── domains/<domain>/ ── packages/*
                             │  queue (app_queue_job)
                             ▼
                  apps/worker ── packages/jobs-core (PDFs, signing, e-mail, integrations)
                             │
     PostgreSQL (RLS) · S3-compatible storage · Gotenberg (HTML → PDF) · SMTP or Resend
```

It is a Turborepo + pnpm monorepo. Apps never import other apps; shared code lives in a package
(`scripts/check-app-boundaries.mjs`).

## 1. A request from the lab app

1. A screen in `apps/web/src/features/<domain>/` calls a product method such as
   `calibraApi.jobs.approve(id)` from `@calibra-facil/client-runtime`. Route files in
   `apps/web/src/routes/` stay thin: params, loaders, `head`.
   → [web-frontend-architecture.md](./docs/architecture/web-frontend-architecture.md)
2. The method is one endpoint definition in `packages/contracts` (`ENDPOINT_GROUPS`): path, body
   schema, response schema, permission and offline policy. Frontends never import
   `@calibra-facil/api`. → [api-client-contract.md](./docs/architecture/api-client-contract.md)
3. `apps/api` mounts the same definition in `src/domains/<domain>/routes/`. Code is organised by
   domain; `lib/` keeps only cross-domain infrastructure.
   → [api-domains.md](./docs/architecture/api-domains.md)
4. The handler runs in an organization-bound transaction (`orgDb(lab).transaction`) as the
   low-privilege role `calibra_app`, which PostgreSQL row-level security binds to that
   laboratory. → [org-bound-db.md](./docs/architecture/org-bound-db.md),
   [tenancy.md](./docs/architecture/tenancy.md)

## 2. A calibration from request to certificate

1. **Lifecycle.** `calibration_job.status` (like every other status column) is owned by a state
   machine in `packages/schemas/src/machines/`. Writers name a command and compare-and-set;
   generated Postgres triggers refuse any other move (SQLSTATE `CF001`).
   → [state-machines.md](./docs/architecture/state-machines.md)
2. **Execution.** The technician fills the worksheet of a method compiled by
   `packages/method-definition` from a template in `packages/method-templates`; the GUM engine in
   `packages/math-engine` computes results and uncertainty: one WebAssembly module, built
   reproducibly from Rust and pinned by its SHA-256, versioned with a validation dossier in
   `validation/math-engine/`.
3. **Review and approval.** Two people: the technician submits, a reviewer approves. An approved
   record is immutable; corrections go through an amendment that supersedes it.
4. **Certificate.** Approval freezes the certificate input, queues a `CERTIFICATE` job, and the
   worker renders HTML through Gotenberg, signs it (`packages/signing`) and stores the PDF with a
   public verification QR. → [certificate-input.md](./docs/architecture/certificate-input.md),
   [certificate-languages.md](./docs/architecture/certificate-languages.md)
5. **Billing.** Issued work becomes billing documents with tax lines and, by country, credit
   notes or e-invoices. → [tax-aware-billing.md](./docs/architecture/tax-aware-billing.md),
   [credit-notes.md](./docs/architecture/credit-notes.md),
   [einvoice-delivery.md](./docs/architecture/einvoice-delivery.md)

## 3. The other surfaces

- **Client portal** (`apps/portal`): cloud-only, its own narrow `fetch` transport to
  `/api/portal/*`. → [portal-frontend.md](./docs/architecture/portal-frontend.md)
- **Desktop and offline** (`apps/desktop`, `apps/local-server`, `packages/local-db`): field
  capture and intake keep working offline and sync through an outbox; what may run offline is one
  registry, `packages/client-runtime/src/data-policy.ts`.
  → [sync-change-seq.md](./docs/architecture/sync-change-seq.md),
  [sync-push-rbac-attachments.md](./docs/architecture/sync-push-rbac-attachments.md)
- **Shared UI** (`packages/ui`): coss/ui primitives on Base UI and the status-tone vocabulary.
  → [shared-ui-package.md](./docs/architecture/shared-ui-package.md)
- **Languages and countries**: pt-BR is the source language, translated with Lingui; a
  laboratory's country picks its identifiers, address form, currency and billing rules.
  → [i18n.md](./docs/architecture/i18n.md), [countries.md](./docs/architecture/countries.md)
- **Labels**: ZPL/TSPL thermal printing. →
  [thermal-label-printing.md](./docs/architecture/thermal-label-printing.md)
- **Records retention**: regulated records are kept for ten years.
  → [records-retention.md](./docs/architecture/records-retention.md)

## 4. Where the rules are enforced

| Rule                                                      | Enforced by                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| No server imports in frontends, thin routes, no `as`      | `pnpm lint` (oxlint + `packages/oxlint-plugin-calibra`)       |
| No `useEffect` (use `@calibra-facil/ui/use-mount-effect`) | `pnpm lint`                                                   |
| No comments in any file                                   | `pnpm lint`, `pnpm check:comments`                            |
| Every endpoint definition is served                       | `apps/api/src/server/api-app-routes.spec.ts`                  |
| Status moves only through the machines                    | generated triggers, `status-guard-sql.test.ts`                |
| Every statement is scoped to a laboratory                 | RLS as `calibra_app`, the integration tier's tenant SQL guard |
| Migrations are hand-written and in order                  | `packages/db/src/migration-journal.test.ts`                   |
| The GUM engine does not change silently                   | the module's pinned SHA-256, `wasm:check`, `wasm:reproduce`   |

## 5. Running it

- One command, production images and two demo laboratories: `./deploy/demo.sh`
  ([`deploy/`](./deploy), [`DEPLOYMENT.md`](./DEPLOYMENT.md)).
- Development with hot reload: `pnpm setup:dev && pnpm dev`
  ([`CONTRIBUTING.md`](./CONTRIBUTING.md)).
