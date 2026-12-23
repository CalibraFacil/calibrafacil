# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Calibra Fácil is an ISO/IEC 17025 calibration-laboratory management system: calibration
workflows, GUM uncertainty calculations, PDF certificate generation, and a client portal.
A detailed contributor guide also exists at `AGENTS.md` — read it for coding style, commit
conventions, and the full architecture-rule list. This file focuses on commands and the
big-picture architecture.

## Commands

Turborepo + pnpm monorepo. Run these from the repo root unless noted.

```bash
pnpm setup:dev        # one-time: env files, Docker services, migrations, demo seed
pnpm dev              # api :3000, lab app :5173, portal :5174
pnpm dev:isolated     # web+api+portal on this worktree's own port slot (parallel-safe)
pnpm dev:all          # every app with a dev script (incl. email, worker, docs, site, desktop)
pnpm dev:desktop      # web + Electron desktop shell
pnpm services:up      # start the Docker services (Postgres, S3, Mailpit, Gotenberg)
pnpm build            # build all apps/packages
pnpm lint             # oxlint across the monorepo (incl. the no-useEffect rule)
pnpm format           # Prettier on **/*.{ts,tsx,md}
pnpm check-types      # type-check all packages
pnpm knip             # unused files/deps/unresolved imports (config: knip.json)
pnpm check:cycles     # madge --circular over every workspace's src
```

Local development needs no cloud account: `docker-compose.yml` runs Postgres, an
S3-compatible store, Mailpit (the app sends over SMTP; every email, magic links included,
lands at http://localhost:8025) and Gotenberg. The seed
creates a demo lab; sign in as `admin@laboratorio.test` (passwordless). The app connects to
Postgres as the low-privilege role `calibra_app` (`DATABASE_URL`, which row-level security binds)
and keeps the table owner in `DATABASE_OWNER_URL` (system path, migrations, seeds);
`pnpm setup:dev` creates the login and writes both URLs.

Single app / package:

```bash
pnpm turbo dev --filter=@calibra-facil/api      # one app in dev
pnpm --dir apps/web check                        # prettier --write + oxlint --fix
pnpm --filter @calibra-facil/contracts check-types
```

Tests use **Vitest**. There is no root `test` script — run per package:

```bash
pnpm turbo test                                  # all tests
pnpm --dir apps/api test:run                     # one package, no watch
pnpm --dir apps/api test:run path/to/file.test.ts -t "name"   # one test
pnpm --dir apps/web test:e2e                     # Playwright (web e2e under apps/web/e2e)
```

Database (Drizzle, in `packages/db`):

```bash
cd packages/db
pnpm db:bootstrap     # new DB: push schema + sql/schema-extras.sql; existing DB: migrate
                      # (runs as the owner: DATABASE_OWNER_URL, else DATABASE_URL)
pnpm db:migrate       # apply pending migrations (as the owner: DATABASE_OWNER_URL, else DATABASE_URL)
pnpm db:studio        # Drizzle Studio on :4000
```

`drizzle-kit generate` does not produce usable migrations past the early snapshots:
write new migrations by hand (`packages/db/drizzle/NNNN_name.sql`) and append the entry
to `drizzle/meta/_journal.json`. New databases are built from `src/schema.ts` (the entry, which re-exports the per-area files in
`src/schema/`; a file there imports only the files before it in the list in `schema.ts`, so they form no cycle; the
historical chain is not replayable from scratch), so a migration that adds something schema.ts cannot
express — an extension, function, partial/expression index or CHECK constraint — must also be
added to `packages/db/sql/schema-extras.sql`. Each journal entry's `when` must be strictly larger than every entry before it
and its `idx` must continue the sequence (`packages/db/src/migration-journal.test.ts` enforces it; renumber yours when rebasing
over another migration).

## Tooling notes (non-obvious)

- **Linter is oxlint, not ESLint.** Config in `.oxlintrc.json`. `correctness` is an error.
  Architectural boundaries are lint rules too: the custom `calibra/*` plugin
  (`packages/oxlint-plugin-calibra`) blocks `@calibra-facil/api` imports in frontends,
  router coupling inside `apps/web/src/features`, `features/*` imports from the web/portal low layers (`components`, `lib`, `utils`, `hooks`), app-local re-creations of `@calibra-facil/ui`
  components, and new raw Tailwind palette colour classes (`text-red-500`...) in
  `apps/*/src/features` (a per-file ratchet that steers to `status-tone`).
- **`as` type assertions are banned** (`consistent-type-assertions: never`). Use type guards,
  `satisfies`, or schema parsing instead.
- **TypeScript is compiled by `tsrs` only**, the Rust port of the TypeScript 7 compiler
  (oxc-project; the `tsrs` npm package, pinned exactly in the root `package.json`; same flags,
  diagnostics and emit as `tsc`; on `apps/api` 2.9 s against 17.3 s for the Go `tsc` and 32.2 s
  for TypeScript 6). Every `check-types` and `typecheck` script, and each package `build` that
  ran `tsc` (some still emit `dist/`), runs `scripts/typecheck.mjs`, which runs `tsrs` and
  nothing else; there is no `tsc` fallback and no `typescript@7` in the repo. tsrs ships binaries for linux x64/arm64 and macOS arm64 only, so on
  Windows or Intel macOS those scripts fail with a message: type-check there in CI or WSL. Exit
  code on type errors is 2. One exception: `apps/docs` (Next.js) keeps `typescript@6.0.3` as a
  devDependency, because Next's setup check in `next build`/`dev`/`typegen` refuses to run
  without a `typescript` package that has the compiler API (or a `tsc` bin answering
  `--showConfig`, which tsrs lacks). Next only parses the tsconfig with it
  (`typescript.ignoreBuildErrors`); the docs are type-checked by tsrs. Editors use their own
  bundled TypeScript (VS Code's works without a workspace `typescript`), or the tsrs language
  server (`tsrs --lsp --stdio`).
  The API `dev`/`start` and worker run under **Bun**; the web/portal/local-server run under
  Node + Vite/tsx.
- The `overrides` in `pnpm-workspace.yaml` and `scripts/check-blocked-deps.mjs` pin/forbid specific dependency versions
  after supply-chain incidents (TanStack, axios). Don't loosen these; `check-blocked-deps`
  fails the build if a blocked version reappears in the lockfile.

## Architecture: cloud + desktop/offline

The same React frontend (`apps/web`) runs in two modes, and most of the architecture exists to
keep these in parity:

- **Cloud:** `apps/api` (Hono) → PostgreSQL + S3-compatible object storage (Cloudflare R2 in
  the original deployment), Gotenberg for PDFs and SMTP or Resend for email
  (`packages/email-sender/src/transport.ts`). Background work (PDF
  generation, compliance checks, syncs) is implemented in `packages/jobs-core` (the dispatcher and
  the per-type handlers) and driven by `apps/worker`, a thin runtime (queue poll loop, Bun entry):
  in-process in development (`BACKGROUND_JOBS_MODE=local`), via the database
  queue (`app_queue_job`) drained by the always-on worker in production (`BACKGROUND_JOBS_MODE=queue`).
  The worker polls two lanes of that queue (`apps/worker/src/lanes.ts`): Monte Carlo validations
  (`LONG_QUEUE_JOB_TYPES`) in one, everything else in the other, and a validation simulates on its own
  thread (`packages/jobs-core/src/monte-carlo-simulator.ts`), so a certificate never waits for one in either mode.
  The API is self-hosted only: `apps/api/src/bun.ts` serves the app plus the `/api/cron/*` handlers,
  and `apps/api/src/lib/cron-scheduler.ts` schedules them in-process (`CRON_SCHEDULER=internal`). The Hono app itself
  is wired in `apps/api/src/app.ts` and mounts each domain's routers (`apps/api/src/server/route-mounts.ts`); the code is organised
  by domain under `apps/api/src/domains/<domain>/`, with `lib/` keeping only cross-domain infrastructure
  (`docs/architecture/api-domains.md`, enforced by `calibra/no-api-domain-boundary-violations`). Deployment
  URLs, CORS and auth origins all come from environment variables (see `DEPLOYMENT.md`).
- **Desktop/offline:** `apps/desktop` (Electron) embeds the web UI and talks to `apps/local-server`,
  a local Hono server backed by SQLite via `packages/local-db`. `packages/local-db` keeps an
  **outbox** and conflict records; `apps/local-server/src/sync.ts` (with the API's
  `/api/sync` routes) reconciles local changes with the cloud when
  online. `apps/web/src/runtime/` holds the client-side cloud-vs-desktop logic (cloud-only route
  blocking, desktop auth, sync-conflict UI).

Offline mode is deliberately narrow (audit decision Q13): field capture (execute an assigned job from
a read-only pack of method and standards), intake (a service order or a minimal asset stub) and
reference reads (customers, assets, standards, methods). Everything else is online-only. The
data-policy registry (`packages/client-runtime/src/data-policy.ts`) is the single source of truth:
a method that is not `cloud-only` there needs a local implementation (`apps/local-server`,
`packages/local-db`, the desktop client). Desktop-available routes are one allowlist in
`apps/web/src/runtime/desktop-offline-routes.ts`; a route is available offline only if every method
it renders from is non-cloud-only, and a new route is online-only on the desktop by default.

## Architecture: the API/client contract boundary (enforced)

This is the most important rule in the repo. Frontend packages must not pull server runtime into
their type graph. See `docs/architecture/api-client-contract.md`.

- **Frontend code (`apps/web`, `apps/portal`) must never import `@calibra-facil/api` or `apps/api/*`.**
  Call product-level methods on the client from `@calibra-facil/client-runtime`
  (e.g. `calibraApi.jobs.approve(...)`), not raw Hono RPC paths.
- `packages/contracts` owns the stable client-facing DTOs and the endpoint definitions
  (`ENDPOINT_GROUPS`). It must **not** import `apps/api/*`. The client-facing routes are the
  definitions; `apps/api/src/server/api-app-routes.spec.ts` checks that every one is served.
- The HTTP transport (the generic endpoint client, `readJson`, `ensureOk`, form-data) stays inside
  `packages/client-runtime` (`src/modules/*` only for a domain whose client adds logic to its
  endpoint group, `src/transport/*` for shared helpers, including the cloud vs. desktop switch).

## Architecture: web frontend (feature-first, enforced)

See `docs/architecture/web-frontend-architecture.md`.

- **`apps/web/src/routes/`** holds thin TanStack route adapters only: `createFileRoute`, loaders,
  `head` metadata, search validation, and small param/search → props wrappers. No product UI,
  table columns, mutation workflows, or form schemas.
- **`apps/web/src/features/<domain>/`** holds the implementation (`*-page.tsx`, `queries.ts`,
  `forms.ts`, `types.ts`, `components/`, tests). Feature modules must **not** call
  `createFileRoute`, `Route.use*`, `useParams`, or `useSearch` — params/search are passed in as
  props from the route adapter.
- Do not add new route-local `-components`, `-index.data.ts`, or `-index.db.ts` files under
  dashboard routes; add a feature module instead.
- Every renderable dashboard page route must define `head` title metadata
  (`apps/web/src/app/router/dashboard-route-heads.test.ts` enforces this).
- Regulated workflows (NC/CAPA, calibration, certificates, billing) are schema-first: validate
  payloads with `@calibra-facil/schemas` and keep parsing in testable `forms.ts` functions, not in
  JSX handlers.

## Architecture: portal frontend (client portal)

See `docs/architecture/portal-frontend.md`. `apps/portal` is the cloud-only client portal.

- **Compose stock coss/ui** from `@calibra-facil/ui` (Card, Badge/StatusBadge,
  ListFrame/DataTable/TableFrame, StageTracker, Readout), the same look as the lab app, with status
  through the `SignalTone` vocabulary (ok/critical/warning/info/neutral). The older
  `instrument-panel` kit is legacy; do not start new screens on it.
- **Transport is its own narrow surface:** raw `fetch` to `/api/portal/*` with
  `credentials: "include"`, wrapped in TanStack Query — the portal does not use
  `@calibra-facil/client-runtime` and (like all frontend) must never import `@calibra-facil/api`.
- Partially feature-first: extract pages into `apps/portal/src/features/<domain>/` as they grow
  (`dashboard`, `service-orders` already are). Status maps through `lib/calibration-status.ts` +
  `lib/status-labels.ts`. Customer-facing ids should be opaque (service orders route by `public_id`).
- Page roots use the `.portal-shell` / `.portal-shell-sm` shells; copy is written in pt-BR and
  translated with Lingui (`docs/architecture/i18n.md`). Same `useEffect`/
  `as`-assertion bans apply.

## Other guards to be aware of

- **No comments.** No file carries comments (code, tests, SQL, config, scripts, styles, MDX): explain
  in names, commit messages, PR descriptions and the docs. Only the toolchain directives in
  `packages/oxlint-plugin-calibra/src/lib/comment-directives.ts` stay, with no reason after them.
  `calibra/no-comments` (oxlint, in `pnpm lint`) and `pnpm check:comments` (CI) enforce it;
  `pnpm strip-comments` removes them. Permanent exceptions: `packages/math-engine` and
  `validation/`, which are pinned and keep theirs, and the generated `.env.example` files, which
  document each variable.
- **`useEffect` is banned.** The oxlint `no-restricted-imports` rule (in `.oxlintrc.json`, part of
  `pnpm lint`) fails on any `useEffect` import from `react`, and `no-restricted-properties` fails on
  `React.useEffect` through the default import. A default import under another name
  (`import R from "react"`) still passes: closing that needs a rule in `oxlint-plugin-calibra`. Use
  derived state, event handlers, data hooks, keyed remounts, or the `@calibra-facil/ui/use-mount-effect` wrapper.
  Only `packages/ui/src/hooks/use-mount-effect.ts` may import raw `useEffect` (allowed via an
  `overrides` entry in `.oxlintrc.json`).
- **The math engine is one pinned WebAssembly module.** `packages/math-engine` is the engine, Rust
  in `packages/math-engine/rust` built reproducibly into one WebAssembly module, and its typed
  TypeScript client, the package's only entry (`@calibra-facil/math-engine`, plus `/worker` and
  `/wasm`). The module is pinned by its SHA-256 in the package (`wasm/calibra_math_engine.wasm.sha256`
  and `src/module-digest.generated.ts`, which the client verifies before it compiles the module):
  `pnpm --filter @calibra-facil/math-engine wasm:check` rebuilds it and compares, `wasm:reproduce`
  rebuilds it from another path, other homes and a hostile environment. Both need the pinned Rust
  toolchain, which the `Math engine` workflow (`.github/workflows/math-engine.yml`) installs: on a
  pull request or push that touches the engine it runs fmt, clippy, the Rust suite, the oracle,
  `wasm:check`, `test:runtimes`, the dossier-manifest test and the ledger of published worked
  examples (`test/ledger.test.ts`); weekly it adds the long proofs (sweeps checked by mpmath and by
  Arb, differentials, fuzzers, decTest, `wasm:reproduce`, the comparison with GTC,
  `test/differential/`) and a
  coverage floor and mutation testing (`rust/coverage-floor.json`, `rust/mutants-expected.txt`). The
  build refuses a module that uses a WebAssembly feature beyond the engine's set
  (`rust/wasm-features.mjs`). The other CI jobs have no Rust toolchain and
  use the committed module. Every result is exact, or correctly
  rounded to 34 significant digits, or refused (never a wrong digit); the second-order assessment (GUM Amendment 1) and Monte Carlo
  (JCGM 101) are the two results computed in binary64, deterministic and labelled as such. A release
  that changes the module's bytes is a new version: it changes the crates, bumps the version in
  `rust/Cargo.toml` and `package.json` together, adds its validation dossier under
  `validation/math-engine/v<version>/` (the dossier-manifest test fails while the pinned module is
  not the one its dossier records), runs `wasm:build` and commits `wasm/` with the digest
  constant. See `packages/math-engine/rust/README.md`.
- **Every lifecycle is a state machine.** Status columns are owned by machines in
  `packages/schemas/src/machines/` (`defineStateMachine`); writers name a command and compare-and-set
  the status; Postgres triggers generated from the machines (`packages/db/src/status-machines.ts`,
  `pnpm --filter @calibra-facil/db gen:status-guards-sql`) refuse any other move with SQLSTATE
  `CF001`. Changing a machine needs a new migration with the regenerated guard
  (`status-guard-sql.test.ts` enforces it). Fixtures that place rows mid-lifecycle use
  `withStatusRepair`. See `docs/architecture/state-machines.md`.
- **Row-level security is enforced.** Every tenant table has a `tenant_isolation` policy for
  `calibra_app`; the API and worker connect as that role (`DATABASE_URL`) and every application
  statement runs in an org-scoped transaction (`orgDb(lab).transaction` / `forOrg`) or on the named
  owner path (`systemDb`, `DATABASE_OWNER_URL`: identity, cross-laboratory lookups and sweeps, the
  CLI). `DATABASE_RLS_MODE` defaults to `enforced`; start-up refuses an owner as `DATABASE_URL` or a
  missing `DATABASE_OWNER_URL`; `shadow` is the diagnosis mode. The tables are deliberately not
  `FORCE`d (the owner path needs them unbound). The integration tier runs every request as
  `calibra_app` (`apps/api/test/integration/app-role-mode.ts`; `CALIBRA_API_DB_ROLE=owner` for
  debugging), so a statement that forgets its organization fails the suite. See
  `docs/architecture/org-bound-db.md` and `DEPLOYMENT.md`.
- **No third-party error tracking.** Nothing is reported off the device or the server. Server errors
  go through `createLogErrorReporter` (`packages/shared/src/telemetry`) as one redacted JSON line on
  stderr; browser route errors go to the console. Do not add an error-tracking SDK, replay or
  default PII collection.

## Packages quick reference

`db` (Drizzle schema + migrations + seeds), `schemas` (Zod), `contracts` (client-facing DTOs +
endpoint definitions), `client-runtime` (frontend SDK + transport), `auth` (Better-Auth), `math-engine` (GUM
uncertainty engine: a pinned WebAssembly module built from Rust, and its typed client; versioned with dossiers in `validation/`), `method-definition` (method
compiler), `method-templates` (catalog of calibration methods), `certificate-data` +
`documents` (certificate/label data and templates), `signing` (PAdES / ICP-Brasil),
`nfse` (the laboratory's own NFS-e: DPS builder and XMLDSig signer, the national-system client behind `NfseProvider`, DANFSe fields; see `docs/integrations/nfse.md`),
`jobs-core` (background-job dispatcher + handlers, shared by `apps/api` and `apps/worker`),
`label-rendering` (ZPL/TSPL thermal labels), `ui` (shared coss/ui primitives on Base UI,
instrument-panel and status-tone for web and portal; see `docs/architecture/shared-ui-package.md`), `email` (React Email), `email-sender` (transport + mail-header helpers; no database), `lab-email-domain` (a lab's own sending-domain state and its audit),
`notifications`, `i18n` (UI locales, Lingui catalog activation, the shared vocabulary catalog; see `docs/architecture/i18n.md`), `interval-analysis` (calibration intervals), `local-db` (SQLite offline
store), `shared` (domain vocabularies, units, public URLs, storage endpoints), `oxlint-plugin-calibra`
(architecture lint rules).
