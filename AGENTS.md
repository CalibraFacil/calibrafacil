# Repository Guidelines

Guidance for anyone — human or coding agent — changing this repository. `CLAUDE.md`
covers the big-picture architecture; `CONTRIBUTING.md` covers the contribution flow.

## Project Structure & Module Organization

- `apps/`: deployable services. Key apps: `apps/api` (Hono REST API), `apps/web` (lab app),
  `apps/portal` (client portal), `apps/worker` (background-job runtime; the handlers live in `packages/jobs-core`), `apps/desktop` +
  `apps/local-server` (offline desktop app), `apps/docs` (user documentation), `apps/site`
  (project website).
- `packages/`: shared libraries such as `db` (Drizzle schema + migrations), `schemas` (Zod),
  `auth`, `math-engine` (GUM uncertainty engine), `documents`, `shared`, `jobs-core`
  (background-job dispatcher and handlers). Apps never depend on other apps
  (`scripts/check-app-boundaries.mjs`): shared code goes in a package.
- `docs/`: architecture notes, audits and normative references.
- `validation/`: versioned validation dossiers of the math engine (LaTeX).
- Root config: `package.json`, `turbo.json`, `pnpm-workspace.yaml`, `.oxlintrc.json`,
  `docker-compose.yml`.
- Web architecture reference: `docs/architecture/web-frontend-architecture.md`.

## Build, Test, and Development Commands

- `pnpm setup:dev`: one-time local setup (env files, Docker services, migrations, demo seed).
- `pnpm dev`: run the API (:3000), lab app (:5173) and portal (:5174).
- `pnpm dev:all`: run every app with a `dev` script.
- `pnpm build`: build all apps/packages.
- `pnpm lint`: run oxlint across the monorepo.
- `pnpm format`: format `*.ts`, `*.tsx`, `*.md` with Prettier.
- `pnpm check-types`: TypeScript type checks with `tsrs` (Rust port of the TS 7 compiler), the only
  TypeScript compiler in the repo. It has binaries for Linux and macOS arm64 only; on Windows or
  Intel macOS the script stops with a message, so type-check in WSL or CI.
- `pnpm turbo test`: run all tests (use Node 24 and `TZ=UTC`).
- `pnpm knip`: unused files, dependencies, unlisted dependencies and unresolved imports fail
  (config in `knip.json`; unused exports and types are report-only). A file reached only through a
  variable `import()` specifier or a script path needs an `entry` there.
- `pnpm check:cycles`: `madge --circular` over every workspace's `src` (through `pnpm dlx`, with its
  own TypeScript 5). Break a new cycle by moving the shared piece into a third module and
  re-exporting it from the old one so public exports stay stable.
- `pnpm turbo dev --filter=@calibra-facil/api`: run a single app.
- `cd packages/db && pnpm db:bootstrap`: build a new database (schema push + `sql/schema-extras.sql`)
  or apply pending migrations to an existing one. It runs as the table owner (`DATABASE_OWNER_URL`,
  else `DATABASE_URL`) and gives the `calibra_app` login its password when `DATABASE_URL` names it. Migrations are hand-written SQL files
  in `packages/db/drizzle/` plus an entry in `drizzle/meta/_journal.json`.

## Coding Style & Naming Conventions

- Language: TypeScript. Indentation: 2 spaces.
- Prefer descriptive, domain-focused names (e.g., `calibration`, `uncertainty`, `certificate`).
- Use `camelCase` for variables/functions, `PascalCase` for components/types.
- Formatting: Prettier; linting: oxlint. Run `pnpm format` and `pnpm lint` before PRs.
- `as` type assertions and `useEffect` imports are lint errors — see `CLAUDE.md`.
- No comments, in any file: code, tests, SQL, config, scripts, styles, Markdown and MDX. No doc
  comments, no "why" comments, no TODOs, no commented-out code. Explain in names, commit
  messages, PR descriptions and the docs. Only the toolchain directives listed in
  `packages/oxlint-plugin-calibra/src/lib/comment-directives.ts` stay (`oxlint-disable-next-line`,
  `@ts-expect-error`, `@vitest-environment`, `/* @__PURE__ */`, Drizzle's `--> statement-breakpoint`,
  ...), with no reason after them. `calibra/no-comments` (oxlint) and `pnpm check:comments` (CI)
  enforce it; `pnpm strip-comments` removes them. The exceptions are permanent: `packages/math-engine`
  and `validation/`, which are pinned and keep theirs, and the generated `.env.example` files,
  which document each variable (the descriptions come from the `packages/config` schema).

## API / Client Architecture Rules

- Frontend apps must not import from `@calibra-facil/api` or from `apps/api/*`. Use
  `@calibra-facil/contracts` and `@calibra-facil/client-runtime`.
- `packages/contracts` must not import `apps/api/*`. Contracts are the stable client-facing
  boundary, not a type alias back to the server implementation.
- Raw Hono RPC calls should stay inside `packages/client-runtime`. Frontend code should prefer
  product-level methods such as `calibraClient.jobs.approve(...)`.
- See `docs/architecture/api-client-contract.md` before changing API/client package
  boundaries.

## Web Frontend Architecture Rules

- Keep TanStack route files in `apps/web/src/routes` thin. They should declare
  `createFileRoute`, route metadata, loaders, search validation, and small param adapters
  only.
- Put product UI, data hooks, forms, models, and table columns in
  `apps/web/src/features/<domain>`.
- Production feature modules must not call `createFileRoute`, `Route.use*`, `useParams`, or
  `useSearch`. Route params/search should be passed from route adapters as explicit props or
  normalized loader inputs.
- Do not add new route-local `-components`, `-index.data.ts`, or `-index.db.ts` modules under
  dashboard routes. Add the equivalent feature module instead.
- Shared primitives and cross-domain helpers belong in `apps/web/src/shared`,
  `apps/web/src/components/ui`, `apps/web/src/lib`, or `apps/web/src/app`, not inside a
  feature.
- Runtime constants, telemetry flags, and dashboard storage keys belong in
  `apps/web/src/app/config/runtime.ts` and
  `apps/web/src/lib/dashboard-scope-storage.ts`.
- Route navigation, cloud-only state, sidebar visibility, and role rules should use
  `apps/web/src/app/router/route-meta.ts` where possible.
- Forms for regulated workflows should be schema-first. Prefer `@calibra-facil/schemas` for
  domain payloads and feature `forms.ts` files for UI-to-payload parsing.
- No third-party error tracking, replay or default PII collection. Server errors are written
  as one redacted JSON line on stderr (`createLogErrorReporter`); browser route errors go to the
  console. Keep secrets, bodies, headers and cookies out of those lines.

## Guardrails for Regulated Code

- Preserve tenant, organization, and unit scoping in every query. Route handlers query through the
  org-bound handle `orgDb(organizationId)` (`apps/api/src/lib/org-db.ts`), which adds the
  organization predicate itself; the raw `db` is a lint error in `apps/api/src/domains/*/routes` beyond the
  grandfathered per-file counts (`docs/architecture/org-bound-db.md`). The application connects as
  the role `calibra_app` (`DATABASE_URL`), which Postgres row-level security binds
  (`DATABASE_RLS_MODE=enforced`, the default); only the named `systemDb` path uses the table owner
  (`DATABASE_OWNER_URL`). A new statement runs in `orgDb(lab).transaction(...)` or is a reviewed
  system-path entry; the tables are deliberately not `FORCE`d.
- Preserve Better Auth patterns and RBAC permission boundaries.
- The math engine (`packages/math-engine`) is one WebAssembly module built reproducibly from
  `packages/math-engine/rust` and pinned by its SHA-256 in the package (`wasm/`,
  `src/module-digest.generated.ts`); the client refuses any other bytes. Any change to a numeric
  result needs a new version (`rust/Cargo.toml` and `package.json` together) and its dossier under
  `validation/math-engine/`; a change to the crates is rebuilt with
  `pnpm --filter @calibra-facil/math-engine wasm:build`, and `wasm:check` and `wasm:reproduce`
  must pass. CI installs the pinned Rust toolchain only in `.github/workflows/math-engine.yml`, which
  runs the engine's proofs (and `wasm:check`) on every change to the engine and the long ones weekly;
  `packages/math-engine/test/dossier.test.ts` fails when the module, the version or the oracle's
  counts differ from the current version's `manifest.json`. Never reformat it as part of a sweep.
- Approved calibrations and issued certificates are immutable records; changes go through the
  amendment flow, never through in-place edits.
- Keep changes scoped; avoid broad rewrites mixed with feature work.

## Testing Guidelines

- Test runner: Vitest (see package-level scripts).
- Place tests alongside code when practical (e.g., `*.test.ts`) or in package test folders.
- Run focused tests with package scripts, e.g., `cd apps/api && pnpm test:run`.
- Real-database integration tests (`*.int.spec.ts`) run with
  `pnpm --dir apps/api test:integration` against a disposable local Postgres.
- The integration tier also runs a **tenant SQL guard** (`apps/api/test/integration/tenant-sql-guard.ts`):
  every statement application code issues against a tenant table (any table with
  `organization_id`/`lab_organization_id`) must carry an organization predicate, or the test fails.
  A legitimately unscoped access needs an entry with a reason in
  `apps/api/test/integration/tenant-sql-allowlist.ts`. `TENANT_SQL_GUARD=report` (plus
  `TENANT_SQL_GUARD_REPORT=<file>` for JSON lines) or `=off` helps when debugging locally.
- The integration tier runs every HTTP request of a spec as the database role `calibra_app`, under
  the real row-level-security policies (`apps/api/test/integration/app-role-mode.ts`); the specs'
  own seeding and assertions, and `systemDb`, stay on the owner. A statement that forgets its
  organization sees no row and fails the spec. `CALIBRA_API_DB_ROLE=owner` runs the requests as the
  owner when you need to tell an RLS refusal from a bug. The worker tier (`apps/worker`) builds its
  handlers' env the same way (`makeTestEnv`; `CALIBRA_WORKER_DB_ROLE=owner` to debug).

## Commit & Pull Request Guidelines

- Commit messages follow Conventional Commits: `type(scope): subject` (e.g.,
  `feat(auth): add session revoke`).
- A change that breaks the public API (`/api/v1`), the self-host configuration or the upgrade of an
  existing install is marked with `!` (`feat(api)!: …`) or a `BREAKING CHANGE:` footer: releases
  follow semver and release-please bumps the major version from it.
- Keep subjects imperative and concise; include scope when useful.
- PRs should include a clear summary, testing notes, and linked issues.
- Include screenshots or recordings for UI changes in `apps/web` or `apps/portal`.

## Configuration & Environment

- Local secrets live in gitignored `.env` files created by `pnpm setup:dev`
  (`apps/api/.env`, `packages/db/.env`). Templates: the matching `.env.example` files.
- The API and worker run with Bun; the web apps and local server run with Node 24.
- Never commit secrets, `.env` files, production credentials or customer data.
