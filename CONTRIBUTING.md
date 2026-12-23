# Contributing to Calibra Fácil

Thanks for your interest! Calibra Fácil is maintained by volunteers in their spare time.
Contributions of every size are welcome: bug reports, fixes, calibration methods, documentation,
and translations of the UI and the docs.

## Expectations

- **Best effort, no SLA.** Issues and pull requests are reviewed when maintainers have time.
  There is no commercial support and no help with individual deployments.
- **Questions go to [Discussions](https://github.com/CalibraFacil/calibrafacil/discussions)**,
  not issues. Issues are for reproducible bugs and concrete proposals.
- **Security problems** are reported privately: see [`SECURITY.md`](./SECURITY.md).
- **Language.** Brazilian Portuguese is the UI's source language and fallback: write new UI
  strings in pt-BR and the translations follow ([`docs/architecture/i18n.md`](./docs/architecture/i18n.md)).
  Code, commit messages and technical docs are in English. Issues and discussions may be in
  Portuguese or English.

## 1. Get it running

| You want to…                      | Run                                          | You need                        |
| --------------------------------- | -------------------------------------------- | ------------------------------- |
| see the product, as a self-hoster | `./deploy/demo.sh`                           | Docker                          |
| change the code, with hot reload  | `pnpm install && pnpm setup:dev && pnpm dev` | Node 24, pnpm 11, Bun 1, Docker |
| skip the local setup              | open the repo in GitHub Codespaces           | a browser                       |

Both paths seed the same two demo laboratories. Sign in as `admin@laboratorio.test`; there is no
password, and every e-mail (sign-in links included) lands in Mailpit at http://localhost:8025.
`revisor@laboratorio.test` and `tecnico@laboratorio.test` exist so that review and approval, which
need two people, can be exercised; `compras@grupohorizonte.example` signs in to the portal.
`pnpm --dir apps/api seed:demo` reruns the seed (it resumes and is a no-op once done);
`pnpm setup:dev --reset` starts over.

## 2. Find your way

Read [`ARCHITECTURE.md`](./ARCHITECTURE.md) first: a request's path from a screen to PostgreSQL,
a calibration's path from request to certificate, and where each rule is enforced.
[`AGENTS.md`](./AGENTS.md) and [`CLAUDE.md`](./CLAUDE.md) list every rule in detail.

## 3. Conventions the build enforces

Most of these fail `pnpm lint` or a test, so you find out early:

- **No comments, in any file.** Explain in names, commit messages, PR descriptions and the docs.
  Only toolchain directives stay (`oxlint-disable-next-line`, `@ts-expect-error`, …), with no
  reason after them. `pnpm strip-comments` removes the rest. The exceptions are
  `packages/math-engine` and `validation/` (pinned) and the generated `.env.example` files.
- **No `useEffect`.** Use derived state, event handlers, data hooks, keyed remounts, or
  `@calibra-facil/ui/use-mount-effect` when something truly runs on mount.
- **No `as` type assertions.** Use type guards, `satisfies` or schema parsing (Zod).
- **Frontends never import the API.** `apps/web` and `apps/portal` call product methods from
  `@calibra-facil/client-runtime`; endpoints are defined once in `packages/contracts`.
- **Thin routes, feature modules.** `apps/web/src/routes/` holds route adapters only; UI, queries
  and forms live in `apps/web/src/features/<domain>/`.
- **Every lifecycle is a state machine.** Status columns change only through a command of the
  machine in `packages/schemas/src/machines/`; database triggers refuse anything else. Changing a
  machine needs a migration with the regenerated guard
  ([`docs/architecture/state-machines.md`](./docs/architecture/state-machines.md)).
- **Row-level security.** Application statements run as `calibra_app` inside
  `orgDb(lab).transaction(...)`; the owner connection (`systemDb`) is reserved for named system
  paths ([`docs/architecture/org-bound-db.md`](./docs/architecture/org-bound-db.md)).
- **Migrations by hand.** Write `packages/db/drizzle/NNNN_name.sql`, append it to
  `drizzle/meta/_journal.json` (increasing `idx` and `when`), keep `src/schema.ts` in sync, and put
  what schema.ts cannot express (extensions, partial indexes, CHECKs) in
  `packages/db/sql/schema-extras.sql`. Migrations are forward-only.
- **Regulated records are immutable.** Approved calibrations and issued certificates change only
  through an amendment; the GUM engine changes a result only with a new version and dossier.

## 4. Check before you push

These run in a few minutes on a laptop:

```bash
pnpm format:check        # Prettier (pnpm format fixes it)
pnpm lint                # oxlint, the architecture rules included
pnpm check:comments
pnpm check-types         # tsrs on Linux and macOS arm64; tsc elsewhere
pnpm knip                # unused files and dependencies
TZ=UTC pnpm turbo test --filter="[origin/main...HEAD]"   # unit tests of what you touched
```

Run a single package or test with `pnpm --dir apps/api test:run path/to/file.test.ts -t "name"`.

**Integration tests** (`*.int.spec.ts`) run against a real PostgreSQL, as the `calibra_app` role
under row-level security. Locally, run only the few specs your change touches, one at a time:

```bash
pnpm --dir apps/api test:integration src/domains/<domain>/routes/<file>.int.spec.ts
```

and let CI run the rest. On every pull request CI runs lint, types and unit tests; the **Safety
net** workflow adds, when the pull request touches their inputs, the integration suites (API
sharded in four, plus the worker), the development stack driven in a browser, the self-hosted
stack built from the Dockerfiles and checked with [`deploy/smoke.sh`](./deploy/smoke.sh), the
packaged desktop app, the web end-to-end suite and the site build. Dependency, lockfile, toolchain
and workflow changes run all of them, and so do pushes to `main` and a nightly run.

## 5. Open the pull request

1. Fork, branch from `main`, keep the change focused: one fix or feature per pull request.
2. Add or update tests; never weaken an existing test to make a change pass.
3. Commit with [Conventional Commits](https://www.conventionalcommits.org/) (`fix(portal): …`,
   `feat(math-engine): …`); releases and the [changelog](./CHANGELOG.md) are cut from them.
4. Describe **what** changed, **why**, and **how you tested it**. For UI changes, add screenshots
   of the demo laboratory (light and dark mode); never real customer data.

Looking for a place to start? Issues labelled
[`good first issue`](https://github.com/CalibraFacil/calibrafacil/labels/good%20first%20issue)
are small and self-contained.

## Areas that need extra care

Calibra Fácil produces regulated records. Changes here get a stricter review:

- **Math engine** (`packages/math-engine`): the client runs only the module whose SHA-256 is pinned
  in the package; a change to the Rust crates is rebuilt and re-pinned (`wasm:build`, then
  `wasm:check` and `wasm:reproduce`), and a change to a numeric result is a new engine version with
  a dossier under [`validation/math-engine/`](./validation/math-engine/) (`packages/math-engine/rust/README.md`).
- **Calibration methods** (`packages/method-templates`): cite the guide or standard each model and
  uncertainty component comes from.
- **Approval, signing and certificates**: approved records are immutable; corrections go through
  the amendment flow.
- **Access control and tenancy**: preserve organization and unit scoping and the RBAC layer in
  `packages/auth`.

## Releases and dependencies

`release-please` keeps a release pull request open on `main`. Merging it tags `vX.Y.Z`, publishes
the Docker images to GHCR (amd64 and arm64) and attaches the Windows installer and the Mac disk images.

Versions follow [Semantic Versioning](https://semver.org/). A change that breaks the public API
(`/api/v1`), the self-host configuration or the upgrade of an existing install is marked in its
commit with `!` (`feat(api)!: …`) or a `BREAKING CHANGE:` footer, so the release bumps the major
version.

[Dependabot](./.github/dependabot.yml) keeps Actions, base images, Compose services and the dev
container current, and opens a pull request when a security advisory hits an npm package. npm
version updates are made by hand in focused pull requests (`pnpm outdated -r`). Some versions are
held on purpose, with the reason next to the override in `pnpm-workspace.yaml`; lift a hold in its
own pull request.

## Historical references

Older commit messages and docs cite issue or pull-request numbers (for example `#423`) and
internal notes from before the project was open-sourced; they do not match issues here.

## AI-assisted contributions

Using coding assistants is fine. You are responsible for every line you submit: understand it,
test it and be ready to explain it during review.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](./LICENSE), the same license as the project.
