# Deploying Calibra Fácil

This guide covers running your own production instance. For local development, see the
[Develop](./README.md#develop) section of the README instead.

> Whoever operates an instance is responsible for it: infrastructure, backups, updates,
> data protection (LGPD) and any terms or privacy notice owed to its users. The software
> comes without warranty (see [`LICENSE`](./LICENSE)).

## One server with Docker

The [`deploy/`](./deploy) directory runs everything on a single machine: the lab app, the client
portal, the API, the background worker, PostgreSQL, file storage, PDF rendering, and Caddy for
HTTPS.

You need:

- a Linux server with Docker and the Compose plugin (2 vCPUs and 4 GB of RAM are plenty for a
  lab; x86-64 or ARM64);
- three DNS names pointing at it, e.g. `calibra.example.com` (lab app),
  `portal.example.com` (client portal) and `files.example.com` (file downloads), with ports 80
  and 443 open;
- an SMTP account to send e-mail from (your mail provider, Amazon SES, Brevo, Mailgun…).
  Sign-in is passwordless, so the app cannot work without e-mail.

```bash
git clone --depth 1 https://github.com/CalibraFacil/calibrafacil.git
cd calibrafacil/deploy
./setup.sh                 # writes .env with fresh secrets
nano .env                  # APP_URL, PORTAL_URL, FILES_URL, EMAIL_FROM, SMTP_*
docker compose up -d
docker compose exec api bun src/cli/create-lab.ts \
  --name "Laboratório Exemplo" --email voce@laboratorio.com.br --owner "Seu Nome"
```

`create-lab` prints a link (and e-mails it): open it, create a passkey, and you are in as the
laboratory's administrator. Invite the rest of the team from the app. Run `create-lab` again
for each further laboratory.

Caddy obtains the HTTPS certificates on its own. On every start, the `init` service brings the
database schema up to date, loads the reference catalogs and creates the storage buckets, and only
then do the API and the worker start. The API runs the scheduled
jobs itself (`CRON_SCHEDULER=internal`).

| Service     | What it does                                                            |
| ----------- | ----------------------------------------------------------------------- |
| `caddy`     | HTTPS for the three names; `/api` on the app and portal goes to the API |
| `api`       | REST API and authentication; runs the scheduled jobs                    |
| `worker`    | certificate and document PDFs, signing, queued e-mails, syncs           |
| `web`       | the lab app                                                             |
| `portal`    | the client portal (also the public certificate-verification page)       |
| `postgres`  | the database (volume `postgres-data`)                                   |
| `s3`        | file storage, S3-compatible (volume `s3-data`)                          |
| `gotenberg` | HTML → PDF                                                              |
| `backup`    | optional (`COMPOSE_PROFILES=backup`): daily database dump + file mirror |

The compose file is hardened for unattended running: container logs rotate, every service has a
memory limit and a restart policy, the app images run as an unprivileged user, the API, worker, web,
portal, PostgreSQL and Gotenberg have healthchecks, Caddy sends a Content-Security-Policy and the
other browser security headers and does not expose `/api/cron/*`, and the application's database role
has statement and idle-transaction timeouts. The details and the settings are in
[`docs/operations/compose-hardening.md`](./docs/operations/compose-hardening.md).

### Trying it on your own computer

From the repository root, one command builds the images, starts the stack and fills two demo
laboratories:

```bash
./deploy/demo.sh
```

It prints the addresses and who to sign in as; `./deploy/smoke.sh --demo` checks every part. For an
empty laboratory of your own instead:

```bash
cd deploy
./setup.sh --local
docker compose up -d
docker compose exec api bun src/cli/create-lab.ts --name "Laboratório Teste" --email voce@example.com
```

The addresses become `http://app.localhost`, `http://portal.localhost` and
`http://files.localhost`, and every e-mail lands in a test inbox at <http://localhost:8025>
instead of being delivered. A local trial publishes Caddy on 127.0.0.1 only: HTTP on port 80 and,
since the trial addresses are plain `http://` and never use it, HTTPS on 8443, so a taken port 443
(a CI runner, another proxy) does not get in the way.

### Images

Each release publishes the images to the GitHub Container Registry
(`ghcr.io/calibrafacil/calibrafacil-{api,worker,web,portal}`), for x86-64 and ARM64.
`CALIBRA_VERSION` in `.env` picks the version. To build them from your checkout instead (to
run unreleased code, or a fork):

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Images are published only after the post-merge Safety net passed on the release commit. Each one
carries an SBOM and a SLSA provenance attestation, is scanned with Trivy (a CRITICAL
vulnerability with a fix stops the release), and is signed keyless with cosign. To check that an
image was built by this repository's release workflow:

```bash
cosign verify ghcr.io/calibrafacil/calibrafacil-api:<version> \
  --certificate-identity-regexp 'https://github.com/CalibraFacil/calibrafacil/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
docker buildx imagetools inspect ghcr.io/calibrafacil/calibrafacil-api:<version> \
  --format '{{ json .SBOM }}'
```

The base images are pinned by digest, and the runtime Bun is the one in `.bun-version`, the same
Bun that CI runs.

### Updating

Read the [changelog](./CHANGELOG.md), back up (below), set the new `CALIBRA_VERSION` in `.env`,
then:

```bash
docker compose pull
docker compose up -d
```

`init` applies the new migrations before the new API starts.

The API and the worker stop gracefully on `SIGTERM` (what `docker compose stop` and an upgrade send): the
API stops taking requests and the worker claims no further job, both wait up to `SHUTDOWN_GRACE_MS`
(default `25000`) for the work under way, such as a certificate render, then close their database
connections and exit. `stop_grace_period` in `deploy/compose.yaml` (40 s) is above it; raise both if
your renders take longer. A job still running at the deadline is not lost: its lease expires and a
worker reclaims it.

After changing the storage settings, check them end to end (health probe, a write/read/delete in both
buckets, and the certificate-drift job) with
`docker compose exec -T api bun src/cli/check-storage.ts`.

### Backups

Three things hold all the state: the database, the stored files, and `.env`, whose master keys
encrypt the signing certificates and integration tokens. **Without `.env`, a database backup
cannot be fully restored.**

Turn on the scheduled backups with `COMPOSE_PROFILES=backup` in `deploy/.env` and
`docker compose up -d`: the `backup` service takes a checked `pg_dump` (custom format, optionally
encrypted with age) every day at 02:30 UTC, mirrors the file buckets right after it, keeps the dumps
for 14 days (never fewer than the newest three) and can copy everything to an off-site bucket. Default
targets: **RPO 24 hours, RTO 4 hours**. Restore with `deploy/restore.sh`, which refuses to
overwrite a database that has data (without `--force`), restores in one transaction, applies the
migrations and verifies the audit-trail hash chains. A restore drill runs in CI every week
([`.github/workflows/restore-drill.yml`](./.github/workflows/restore-drill.yml)).

```bash
docker compose --profile backup run --rm backup once        # a backup now, e.g. before an update
sudo ./restore.sh backups/dumps/latest                      # restore into an empty database
docker compose --profile backup run --rm backup restore-files   # then the files
```

Keep copies off the server, keep `.env` in a password manager, and put the issued-certificate bucket
under object versioning or lock. Everything (what is backed up, why the order matters, encryption,
off-site copies, tighter RPO with WAL archiving, the full restore procedure, the manual drill, and
how to enable versioning or lock on S3, R2 and MinIO) is in
[`docs/operations/backup-restore.md`](./docs/operations/backup-restore.md).

### Logs and errors

There is no error-tracking service to configure and no DSN: nothing leaves your server. The API
and the worker write to stdout/stderr, and every unhandled error (a failed request, a failed job,
a failed cron or queue run) is also reported as one JSON line on stderr:

```json
{
  "level": "error",
  "message": "relation \"x\" does not exist",
  "name": "Error",
  "stack": "...",
  "tags": { "surface": "api" },
  "service": "api",
  "environment": "production",
  "release": "abc123",
  "timestamp": "2026-01-01T12:00:00.000Z"
}
```

The message and stack are scrubbed of credentials, tokens and connection-string passwords; request
bodies, headers, cookies and environment values are never included. `service` is `api` or `worker`.
`environment` comes from `NODE_ENV` and `release` from `APP_RELEASE` (the commit or the image tag) when set.

With Docker, read them with `docker compose logs`:

```bash
docker compose logs -f api worker                                          # follow
docker compose logs --no-log-prefix api worker | grep '"level":"error"'    # errors only
```

To keep or alert on them, point the Docker logging driver at your collector (journald, Loki,
Fluent Bit, CloudWatch, ...) or ship `docker compose logs` to it, and match on `"level":"error"`.
The compose file already rotates container logs (`json-file`, `LOG_MAX_SIZE` and `LOG_MAX_FILE`; see
[`docs/operations/compose-hardening.md`](./docs/operations/compose-hardening.md)); with another
setup, set `max-size`/`max-file` on the `json-file` driver (or use the `local` driver) so they
cannot fill the disk. The browser apps send nothing off the device: a route error is written to
the browser console only.

### Health, alerts and metrics

- **`GET /api/health`** is the readiness probe. It answers 503 when Postgres, the object store
  or the queue can't be reached. When it is ready but something needs an operator, its
  `status` is `degraded` and `alerts` lists the problems:
  - a scheduled job that stopped succeeding (`staleCrons`: last success older than twice its
    interval plus ten minutes);
  - a job that failed three times in a row (`failingCrons`);
  - background jobs that ran out of attempts (`deadLetters`).
- **`GET /api/health/alerts`** answers 503 while any alert is open. Point an uptime monitor at
  it.
- **`GET /api/metrics`** serves Prometheus text to a scraper sending
  `Authorization: Bearer $METRICS_TOKEN`, and answers 404 when `METRICS_TOKEN` is unset. It
  exposes:
  - requests by method and status class;
  - a latency histogram;
  - queue jobs by status;
  - seconds since each scheduled job last succeeded.
- **Access log.** Every API response carries `X-Request-Id`: the caller's own, when it is a
  plain token, otherwise a new one. The API writes one access-log line per request on stdout:
  `{"level":"info","event":"http_request","requestId":...,"method":...,"path":...,"status":...,"durationMs":...}`.
  The path is logged without its query string.

### Using hosted services instead

Each dependency can move out of the compose file: delete its service and point the variables
in the `x-app-env` block of `compose.yaml` elsewhere (`DATABASE_URL` and `DATABASE_OWNER_URL` for a managed
PostgreSQL, see "Row-level security" below,
`R2_*` for Cloudflare R2 or S3, `GOTENBERG_URL`). With a hosted object store, remove
`R2_PUBLIC_ENDPOINT` and the `FILES_URL` site in the `Caddyfile`. Resend works instead of
SMTP: set `RESEND_API_KEY` and leave `SMTP_HOST` empty.

## Other ways to host

### What the pieces need

| Component      | Requirement                                                                  |
| -------------- | ---------------------------------------------------------------------------- |
| API + worker   | [Bun](https://bun.sh) 1.x                                                    |
| Web apps       | Static hosting for `apps/web` and `apps/portal` (SPA fallback to index.html) |
| Database       | PostgreSQL 15+ with the `pg_trgm` and `unaccent` extensions available        |
| Object storage | Any S3-compatible store (Cloudflare R2, AWS S3, MinIO, …) — two buckets      |
| PDF rendering  | [Gotenberg](https://gotenberg.dev) 8 reachable from the API/worker           |
| E-mail         | An SMTP server, or a [Resend](https://resend.com) account                    |
| Optional       | Conta Azul (ERP)                                                             |

The simplest layout serves the API under `/api` on the app's and the portal's own hosts (what
the Docker setup does). The API can also live on a host of its own, e.g. `api.example.com`:
then set `AUTH_COOKIE_DOMAIN` and build the frontends with `VITE_API_URL`. The build adds that
origin to `connect-src` in the `_headers` it writes to `dist/`, so the policy it ships lets the
app reach its API; a `VITE_API_URL` that is neither an absolute `http(s)` address nor a path
stops the build.

| Host                 | Serves                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------- |
| `app.example.com`    | lab app (`apps/web`)                                                                     |
| `portal.example.com` | client portal (`apps/portal`), including the `/v/:token` page that verifies certificates |
| `api.example.com`    | API (`apps/api`), when not served under `/api`                                           |

### Configuration

Every environment variable the API, the worker, the local server and the frontends read is
declared once, with its type, default, whether production requires it and a one-line description,
in [`packages/config`](./packages/config/src). **That schema is the source of truth**; the tables
below are a summary.

- Each process validates its configuration when it starts (the API's Bun entry,
  the worker, the local server). A bad deploy fails immediately with one error that
  lists every problem, by variable name and reason, never with a value:

  ```text
  Invalid api configuration (2 problems):
    - DATABASE_URL: is required in production (PostgreSQL connection string)
    - BETTER_AUTH_SECRET: must be at least 32 characters in production
  ```

- Outside production only the types are checked, so `pnpm dev` and the tests keep working with
  the defaults of `apps/api/.env.example`.
- `apps/api/.env.example` and `deploy/.env.example` are generated from the schema: change a
  variable in `packages/config`, then run `pnpm config:env-example` and commit the result. A test
  fails when a committed example differs from the schema.

### API (`apps/api`) and worker (`apps/worker`)

`apps/api/.env.example` lists every variable with its description. The essentials for production:

| Variable                                                                                            | Notes                                                                                                          |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV=production`                                                                               |                                                                                                                |
| `DATABASE_URL`                                                                                      | PostgreSQL connection string of the `calibra_app` role (row-level security binds it)                           |
| `DATABASE_OWNER_URL`                                                                                | The table owner: the system path and the migrations. Required while `DATABASE_RLS_MODE=enforced` (the default) |
| `API_URL`, `APP_URL`, `PORTAL_APP_URL`                                                              | Public URLs (`API_URL` = `APP_URL` when the API is served under `/api`)                                        |
| `VERIFY_URL`                                                                                        | Optional; host of the verification page (defaults to `PORTAL_APP_URL`)                                         |
| `BETTER_AUTH_SECRET`                                                                                | ≥ 32 random characters                                                                                         |
| `PORTAL_AUTH_SECRET`                                                                                | Optional; the client portal's own session secret, ≥ 32 characters (else derived from `BETTER_AUTH_SECRET`)     |
| `AUTH_COOKIE_DOMAIN`                                                                                | e.g. `.example.com` when the API and the apps are on different subdomains                                      |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`                               | Outgoing e-mail; or `RESEND_API_KEY` for Resend (`EMAIL_TRANSPORT` picks when both)                            |
| `EMAIL_FROM`                                                                                        | Sender, e.g. `"Laboratório <calibra@example.com>"`                                                             |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                                                          | Object-storage credentials                                                                                     |
| `R2_BUCKET_NAME`, `R2_MEDIA_BUCKET_NAME`                                                            | Documents bucket (regulated records) and media bucket (logos, etc.)                                            |
| `R2_ACCOUNT_ID` **or** `R2_ENDPOINT` (+ `R2_REGION`)                                                | Cloudflare R2 account, or the endpoint of any S3-compatible store                                              |
| `R2_PUBLIC_ENDPOINT`                                                                                | Optional; the store's public address when `R2_ENDPOINT` is internal (download links)                           |
| `GOTENBERG_URL` (+ `GOTENBERG_TOKEN`)                                                               | PDF rendering                                                                                                  |
| `SIGNING_MASTER_KEY`, `INTEGRATIONS_MASTER_KEY`, `PUBLIC_API_MASTER_KEY`, `EMAIL_DOMAIN_MASTER_KEY` | 32 random bytes each, base64 (`openssl rand -base64 32`); never reuse one key twice                            |
| `SIGNING_TSA_URL` (+ `SIGNING_TSA_AUTH`, `SIGNING_TSA_ICP_CONFORMANT`, `SIGNING_TSA_TIMEOUT_MS`)    | Optional RFC 3161 time-stamping of certificates: see _Certificate time-stamping_                               |
| `SIGNING_MASTER_KEY_ID`, `SIGNING_MASTER_KEY_PREVIOUS`, `SIGNING_TRUST_STORE_FILE`                  | Optional: key rotation and the upload trust store: see _Signing certificate custody_                           |
| `QUOTE_APPROVAL_CODE_PEPPER`, `CRON_SECRET`                                                         | Random strings                                                                                                 |
| `BACKGROUND_JOBS_MODE`                                                                              | `local` (inside the API process, development) or `queue` (a separate worker)                                   |
| `STUCK_RENDER_AFTER_MS`                                                                             | Optional, default `3600000` (60 min): see _Certificates stuck in generation_ below                             |
| `QUEUE_RECEIPTS_MODE`                                                                               | Optional, default `enforce`; `shadow`/`off` opt out: see _Queue idempotency_ below                             |
| `SHUTDOWN_GRACE_MS`                                                                                 | Optional, default `25000`: how long the API and the worker wait for running work on `SIGTERM`/`SIGINT`         |
| `CRON_SCHEDULER=internal`                                                                           | Run the scheduled jobs inside the API (see below)                                                              |
| `RECORDS_PURGE_ENABLED`                                                                             | Optional, default `false`: enables the `records-purge` cron (see _Records retention_)                          |
| `RECORDS_PURGE_MODE`                                                                                | Optional, default `dry-run`; only `execute` deletes (see _Records retention_)                                  |
| `SYNC_MIN_DESKTOP_VERSION`                                                                          | Optional, raises the built-in floor `0.3.0`: see _Minimum desktop version_                                     |
| `SYNC_CHANGE_LOG_RETENTION_DAYS`                                                                    | Optional, default `90` (at least `7`): see _Desktop change log (sync protocol 3)_                              |

**NFS-e.** A laboratory that issues its own NFS-e (Finance → a billing document → NFS-e) needs
nothing set here: the addresses of the national NFS-e API are built in, and each laboratory
configures its fiscal data and chooses its e-CNPJ in Settings → NFS-e. What the server must have:

- outbound HTTPS from the API and the worker to `sefin.nfse.gov.br` (production) and
  `sefin.producaorestrita.nfse.gov.br` (the national test environment), with the laboratory's
  certificate as the TLS client certificate (no proxy that terminates TLS in between);
- the worker running (`BACKGROUND_JOBS_MODE=queue`): it transmits the notes and draws the DANFSe;
- `SIGNING_MASTER_KEY`, which already protects the certificate wallet, and Gotenberg for the DANFSe.

The built-in addresses were derived from the official documentation addresses. If the national
system answers elsewhere, set `NFSE_NATIONAL_PRODUCTION_URL` and/or `NFSE_NATIONAL_RESTRICTED_URL`
(API and worker). Migrations 0152 and 0153 add the NFS-e tables; the start-up applies them.
Migration 0160 adds the IBS/CBS settings (from competence 2027-01-01 every Simples note declares
the group). `NFSE_DPS_SIMPLES_FIELDS` and `NFSE_DPS_EMPTY_IBSCBS_GROUP` (`auto`, `on`, `off`; API)
decide when an ME/EPP's declaration carries the NT 009 Release 4 fields: `auto` follows the
published date, 2026-12-24; switch them if the national system moves that date.

An installation that serves one laboratory can make that laboratory's SSO provider one button on
the sign-in page ("Entrar com Microsoft", with no organization slug or e-mail): set
`SSO_DEFAULT_ORGANIZATION` to the laboratory's slug (in `deploy/.env` for the Docker setup). The
provider must have its domain verified. Leave it unset when the installation serves several
laboratories: the sign-in page then asks for the slug, and no anonymous request learns which
laboratories or providers exist.

Extra origins for CORS and auth can be listed in `CORS_ALLOWED_ORIGINS` and
`AUTH_TRUSTED_ORIGINS`. The Conta Azul ERP integration needs no server setup: each laboratory
registers its own application on Conta Azul's developer portal and pastes the Client ID and
Secret in **Configurações → Integrações**, which shows the redirect URL to register
(`API_URL` + `/api/integrations/conta-azul/oauth/callback`). To supply one application to every
laboratory instead, set `CONTA_AZUL_CLIENT_ID` and `CONTA_AZUL_CLIENT_SECRET`
(`CONTA_AZUL_OAUTH_REDIRECT_URI` overrides the redirect URL).

QuickBooks Online and Xero (Settings → Integrações → E-invoicing and accounting) use one application
per server, registered by the operator with each provider, because both sign their webhooks with an
application-level secret:

- **Intuit (QuickBooks Online):** create an app on the Intuit developer portal with the
  `com.intuit.quickbooks.accounting` scope. Register the redirect URI
  `API_URL` + `/api/einvoice-delivery/oauth/quickbooks_online/callback` and set
  `QUICKBOOKS_CLIENT_ID` and `QUICKBOOKS_CLIENT_SECRET`. Development keys reach sandbox companies
  only: set `QUICKBOOKS_ENVIRONMENT=sandbox` with them. For webhooks, point the app's endpoint at
  `API_URL` + `/api/einvoice-delivery/webhooks/quickbooks` (CloudEvents payload, Invoice,
  CreditMemo and Payment entities) and set `QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN`.
- **Xero:** create a web app with the `offline_access accounting.invoices accounting.contacts
accounting.settings.read accounting.attachments` scopes. Register the redirect URI
  `API_URL` + `/api/einvoice-delivery/oauth/xero/callback` and set `XERO_CLIENT_ID` and
  `XERO_CLIENT_SECRET`. For webhooks, subscribe to invoice events at
  `API_URL` + `/api/einvoice-delivery/webhooks/xero` and set `XERO_WEBHOOK_KEY`.

Fatture in Cloud (Italy) and Moloni (Portugal) issue the legal invoice for the laboratory and also use
one application per server:

- **Fatture in Cloud:** create an OAuth 2.0 application in the Fatture in Cloud developer area with
  the scopes `entity.clients:a issued_documents.invoices:a issued_documents.credit_notes:a
settings:r`, register the redirect URI `API_URL` + `/api/einvoice-delivery/oauth/fatture_in_cloud/callback`
  and set `FATTURE_IN_CLOUD_CLIENT_ID` and `FATTURE_IN_CLOUD_CLIENT_SECRET`. The webhook
  subscription (`API_URL` + `/api/einvoice-delivery/webhooks/fatture-in-cloud`) is created per
  company when a laboratory connects and is verified with the provider's published key; it needs
  HTTPS and a public API.
- **Moloni:** activate a developer account, set the redirect URI to `API_URL` +
  `/api/einvoice-delivery/oauth/moloni/callback` and set `MOLONI_CLIENT_ID` (the developer id) and
  `MOLONI_CLIENT_SECRET`. Moloni has no webhooks; the delivery cron reads the status and keeps the
  14-day refresh token alive.
- **Holded** (Spain) needs no server application: each laboratory pastes its own API key, and the
  per-connection webhook is registered in Holded automatically.

Without the webhook secrets the integrations still work: the e-invoice delivery cron reads payment
status once a day. While an application is missing, its card on the integrations page shows the redirect address to register.

#### Outbound requests to customer-configured URLs (webhooks, ERP)

Public-API webhooks and the generic HTTP ERP integration call URLs a laboratory types in, so the
server treats them as untrusted (SSRF). Every such call goes through one helper
(`safeOutboundFetch`, `packages/shared/src/net`) that:

- allows `https:` only in production (`NODE_ENV=production`). `OUTBOUND_ALLOW_INSECURE_HTTP=true`
  reopens plain `http:`; outside production it is always allowed;
- resolves the host once and refuses the call when **any** address is private, loopback,
  link-local (the cloud metadata address included), carrier-grade NAT, unique-local, multicast,
  unspecified or reserved, or an IPv6 form wrapping one of those (`::ffff:10.0.0.1`), and then
  connects to the address it checked, so a DNS answer that changes between the check and the
  connection cannot redirect it;
- does not follow redirects (a 3xx counts as a failed delivery); the ERP integration follows up to
  three, checking each hop like the first;
- gives up after 10 seconds and reads at most 64 KiB of a webhook answer (a few MiB for an ERP).

**Reaching a host on your own network.** A self-hosted laboratory whose ERP lives on its LAN has to
say so: list the host in `OUTBOUND_ALLOW_PRIVATE_HOSTS` (comma-separated, **off by default**). An
entry is a host name (`erp.lan`), a `*.suffix` wildcard (`*.corp.example`), an IP address or a
CIDR range (`10.20.0.0/24`).

**An allow-listed host name permits ANY address it resolves to**, including `127.0.0.1`, the
database, the object store and the cloud metadata address: the guard trusts the name, not the
address, and whoever controls that name's DNS controls where the call goes. List a host name only
if you control its DNS; prefer an IP address or a CIDR range, which permits exactly those addresses
and nothing else. A `*.suffix` wildcard permits every name under it, with the same consequence. Every
laboratory of the instance can then point a webhook or an ERP integration at what you listed, so
list what you mean to reach and nothing broader. An entry that cannot be read is ignored and
logged.

Refusals are deliberately vague to the caller ("destino não permitido ou não encontrado", the same
text as an unknown host, so a laboratory cannot use a webhook to probe your network); the address
class that was refused is written to the server log (`[outbound] refused ...`).

Webhook deliveries are queued (`BACKGROUND_JOBS_MODE=queue`: the worker sends them, five attempts
with exponential backoff, and disables a subscription after 10 deliveries in a row fail). The
worker needs the same `PUBLIC_API_MASTER_KEY` as the API (it falls back to
`INTEGRATIONS_MASTER_KEY` when that is unset, as the API does) and the same `OUTBOUND_*`
settings. With `BACKGROUND_JOBS_MODE=local` (development) a delivery runs once, in the API
process, without retries.

#### Certificate time-stamping (RFC 3161)

Set `SIGNING_TSA_URL` to the endpoint of a time-stamp authority and every signed certificate gets
a carimbo do tempo (PAdES-T). The other variables are optional: `SIGNING_TSA_AUTH` is the full
`Authorization` header value of a contracted authority (`Basic ...` or `Bearer ...`),
`SIGNING_TSA_TIMEOUT_MS` the request timeout (1000 to 60000, default 30000; capped at 60000 so the worst case, 4 × 60 s + 7 s = 247 s, stays under the 10-minute queue lease), and
`SIGNING_TSA_ICP_CONFORMANT=true` is to be set **only** for a credentialed ICP-Brasil authority:
otherwise the signature records `icpBrasilConformant: false`, so a generic authority is never
presented as legally conformant. The settings are validated at start-up (the address must be an
`http://` or `https://` URL).

They take effect on **every worker path**: the cron handlers, the `local`
(`BACKGROUND_JOBS_MODE=local`) runner in the API process and the always-on Bun worker
(`bun src/bun.ts`, the `worker` service of the Docker setup). All of them build the
signing part of the worker environment from one function, `workerSigningEnv` in
`packages/config`.

With `SIGNING_TSA_URL` unset nothing changes: no time-stamp is requested and the signed PDF is
byte-identical to what earlier releases produced.

**With a TSA configured, time-stamping fails closed.** A certificate is never issued unstamped:

- Each delivery makes one request to the authority and retries it up to three more times (four in
  all; the retry count is not configurable) when the request fails: connection error, no answer
  within `SIGNING_TSA_TIMEOUT_MS`, or any non-2xx HTTP status. It waits 1, 2 and 4 seconds after
  the first, second and third failure (doubling from 1 second; nothing after the last). The
  timeout covers the wait for the response headers. An answer that arrives but is unusable (not a
  valid time-stamp response, a rejection status, or no token) is not retried: the delivery fails at
  once. When no stamp is obtained the render fails before anything is uploaded: no PDF is stored,
  no certificate snapshot is written and no "certificate ready" e-mail is sent.
- Keep the worst case inside the queue lease. An unreachable authority that hangs costs
  up to `4 × SIGNING_TSA_TIMEOUT_MS + 7 seconds` per delivery (127 seconds at the default 30000),
  on top of the render itself. A worker that holds a row for longer than `QUEUE_STALE_AFTER_MS`
  (default 10 minutes) loses it to another worker; the timeout is therefore capped at 60000
  (247 seconds worst case), and the validation refuses anything larger.
- While the row still has attempts left (`max_attempts`, default 3), the job stays
  `GENERATING_PDF` and the row is re-queued, so a short outage of the authority heals itself.
- On the final delivery the job is `RENDER_FAILED` ("Falha na emissão"), with the reason `Falha
na assinatura digital do certificado: Falha ao obter carimbo do tempo RFC 3161 ...`; the approval
  stands, and a manager retries the issuance once the authority is back. The `local` runner never
  redelivers, so it treats the first failure as final.

Laboratories that sign certificates therefore depend on the authority being available: monitor
it, or leave `SIGNING_TSA_URL` empty until you have a contracted one.

#### Signing certificate custody (envelope encryption, key rotation)

Each laboratory's A1 certificate (the PKCS#12 and its password) is stored as an **envelope**: a
random AES-256-GCM data key per field, wrapped by the key encryption key (KEK) that is
`SIGNING_MASTER_KEY`. The additional authenticated data of both the wrap and the data binds the
organization, the unit and the certificate serial, so a stored credential copied to another row does
not decrypt. Every record carries the id of its KEK (`kek_id`) and the envelope format version
(`custody_format_version`, 2).

| Variable                      | Meaning                                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `SIGNING_MASTER_KEY`          | The **current** KEK, 32 random bytes, base64. Required in production (API and worker).                   |
| `SIGNING_MASTER_KEY_ID`       | Id of the current KEK (letters, digits, `_`, `.`, `-`, up to 64). Unset: `k1`.                           |
| `SIGNING_MASTER_KEY_PREVIOUS` | Previous KEKs as comma-separated `id:base64key`. Needed while any credential is still sealed under them. |
| `SIGNING_TRUST_STORE_FILE`    | Path of a PEM bundle that **replaces** the bundled ICP-Brasil roots for upload validation. Optional.     |

The API **and** the worker must receive the same three key variables (Docker Compose passes them to
both).

**Rotating the KEK.**

1. Generate a new key (`openssl rand -base64 32`). Set `SIGNING_MASTER_KEY` to it and
   `SIGNING_MASTER_KEY_ID` to a new id (e.g. `k2`). Move the old key to
   `SIGNING_MASTER_KEY_PREVIOUS=k1:<old key>`. For a deployment that never set the id, the old key's
   id is `k1`. Restart the API and the worker. Nothing breaks: every credential still opens.
2. Run `docker compose exec api bun src/cli/reencrypt-signing-credentials.ts --dry-run`: it opens
   every credential and lists what it would change, writing nothing.
3. Run it without `--dry-run` (or `pnpm --dir apps/api reencrypt-signing-credentials`). It moves
   every credential sealed under an older KEK to the current one, with a fresh
   data key, one audit row per credential, on the owner connection (`DATABASE_OWNER_URL`). It is
   idempotent: run it again and nothing changes. It exits non-zero if any credential cannot be
   opened (that credential is left untouched).
4. Once it reports `failed 0` and nothing is left under the old key, remove
   `SIGNING_MASTER_KEY_PREVIOUS` and restart. Keep the old key until then: a credential still sealed
   under a key that is not configured makes certificate issuance fail closed for that unit.

**Upload validation.** A P12 is refused with HTTP 422 and a pt-BR reason when it is expired, not valid
yet, allows neither `digitalSignature` nor `nonRepudiation`, or its chain does not build to the trust
store (the bundled ICP-Brasil roots, or `SIGNING_TRUST_STORE_FILE`). Nothing is stored in that case.

**Audit.** Credential create / default replaced / delete, the "emitir sem assinatura" switch, the
"assinatura obrigatória" policy and accreditation-profile changes (number, body, active toggle,
vigência, scope-guard mode) are written to the append-only `organization_compliance_audit_log` in the
same transaction as the change, with the actor and the before/after values (never a secret). The
application role cannot UPDATE or DELETE it.

### Frontends

| App            | Variables                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`     | `VITE_API_URL`, `VITE_PORTAL_APP_URL`                                                                                        |
| `apps/portal`  | `VITE_API_URL`, `VITE_WEB_URL`                                                                                               |
| `apps/desktop` | `VITE_DESKTOP_AUTH_API_URL`, `VITE_DESKTOP_AUTH_ORIGIN` (see [`docs/desktop-auto-update.md`](./docs/desktop-auto-update.md)) |

Vite bakes these in at build time. The Docker images also read them when the container starts
(the static server answers `/runtime-env.js` with the container's `VITE_*` variables), so one
image serves any domain; `VITE_API_URL` is the exception and stays a build argument.

Review the content-security policy in `apps/web/public/_headers` before going live. The build
writes it to `dist/_headers` with the origin of `VITE_API_URL` added to `connect-src` when the
API lives on another origin (`packages/config/src/content-security-policy.ts`); serve the built
file, not the one in `public/`. (The Docker setup's Caddy sends the same policy, widened for the
file-storage address: `deploy/Caddyfile`. That setup serves the API on the app's own origin and
its images are built without `VITE_API_URL`; an image built for an API on another origin needs
that origin in the `connect-src` of `csp_web` and `csp_portal`.)
The certificate preview fetches the signed PDF from object storage with pdf.js:
`_headers` lists Cloudflare R2's S3 endpoint (`https://*.r2.cloudflarestorage.com`) in
`connect-src` and `frame-src`; with another store or a custom `R2_PUBLIC_ENDPOINT`, add its
origin to both. The bucket needs a CORS rule allowing `GET` from the app's origin (and
`app://calibra-facil` for the desktop app); without it the preview falls back to the
browser's PDF frame.

### Database and first laboratory

```bash
pnpm --dir apps/api init        # schema, catalogs, buckets
pnpm --dir apps/api create-lab --name "Laboratório Exemplo" --email voce@laboratorio.com.br
```

Both read the API's environment (Bun loads `apps/api/.env`). `init` is idempotent: run it
before every deploy. `create-lab` takes `--country` (ISO 3166-1 alpha-2): the country is then
confirmed and fills the currency and time zone unless `--currency` or `--time-zone` is given; without
it the owner picks the country at setup. `create-lab` is the only way to open a laboratory (there is no public
self-service sign-up); its people then join by invitation. Every laboratory gets every feature:
there are no plans or limits to configure.

### Scheduled jobs

The API serves its scheduled jobs at `/api/cron/<job>`, protected by
`Authorization: Bearer $CRON_SECRET`. The simplest option is `CRON_SCHEDULER=internal` on the API:
it runs the schedule below in-process (the Docker setup turns it on; the list is `CRON_ENTRIES` in
`apps/api/src/lib/cron-scheduler.ts`), and a lease keeps two replicas from running a job twice.
Or trigger them with your scheduler of choice. (In the Docker setup, Caddy answers 404 for
`/api/cron/*` from outside: the in-process scheduler never uses the network. To call them from an
external scheduler, remove the two `import block_cron` lines of `deploy/Caddyfile`, or call the API
from inside the compose network.)

| Job                          | Schedule (UTC) |
| ---------------------------- | -------------- |
| `integrations`               | `*/30 * * * *` |
| `service-order-emails`       | `*/30 * * * *` |
| `oot-emails`                 | `*/30 * * * *` |
| `queue-backstop`             | `*/30 * * * *` |
| `automatic-send`             | `*/5 * * * *`  |
| `spc-recompute`              | `0 3 * * *`    |
| `approval-effects-reconcile` | `45 3 * * *`   |
| `email-domain-health`        | `30 3 * * *`   |
| `portal-domain-reverify`     | `15 3 * * *`   |
| `certificate-drift`          | `0 6 * * *`    |
| `scheduled-emails`           | `0 * * * *`    |
| `auth-maintenance`           | `30 4 * * 1`   |
| `records-purge`              | `0 5 * * 0`    |
| `sync-change-log-purge`      | `15 4 * * *`   |
| `audit-chain-verify`         | `45 4 * * *`   |
| `retention-sweep`            | `30 5 * * 0`   |

`scheduled-emails` sends the scheduled e-mails at each laboratory's local hour
(`organization.time_zone`): every hour it runs, for each laboratory, the recipes whose local send
hour the laboratory's clock has reached that day: the due and compliance reminders at 05:00 and the
client-portal digest at 06:00 (the hours they had in São Paulo, so a Brazilian laboratory sees no
change; the tick runs at the top of the UTC hour, so a half-hour zone such as India's gets them at
05:30 and 06:30; the weekly digest goes out on the laboratory's Monday). Each run claims a
`scheduled_email_run` row keyed by laboratory, recipe and local day (migration 0155) before it sends
and marks it completed after: a retried or doubled tick never sends twice, a missed tick is caught
up by the next one the same local day, a skipped daylight-saving hour sends at the next tick and a
repeated one sends once. A run that fails is released and retried by the next tick of the day; one
that dies mid-way keeps its claim for 50 minutes, then the next tick retries it. It runs inside the
API process in both `BACKGROUND_JOBS_MODE`s. An external scheduler calls `/api/cron/scheduled-emails`
every hour.

`retention-sweep` queues one background job that, for each laboratory, counts the records each
retention class holds past its period (Settings → Retention) and records the report. Only for a class
the laboratory switched on, and only for the classes that may be altered (customer contacts, portal
accounts, notifications and service-order e-mail logs, the contact snapshot on closed service orders,
the approver's name on decided quotes), it anonymises or deletes what is not under a legal hold.
Calibration records, certificates, raw data, issued billing documents and the audit trail are only
counted, never altered.

`approval-effects-reconcile` (ISO/IEC 17025 7.10) repairs what an approval can still be missing: the
asset out-of-tolerance event, the asset calibration-date advance and the customer alert. New
approvals write the event and the date advance in their own transaction and stage the notifications
as queue jobs, so the sweep mostly finds approvals committed before that change. It only looks at
approvals from the last 30 days (older gaps are counted and logged, never repaired, so the first run
does not notify customers about old calibrations) and is idempotent.

`automatic-send` fires the automatic send on "Certificado aprovado": for each certificate the worker
issued in the last two days, in a laboratory with an active rule on that milestone, it evaluates each
non-canceled service order of the calibration (one `automatic_send_audit_log` row per order and
calibration outcome; one send per order for all its calibrations). The certificate is usually issued
before the order is ready for pickup: such an order (or one with another calibration pending, a quote
that may repeat the calibration, data a person must fix: the customer's CNPJ, a price, a currency, or a
transient database error: a deadlock, a lock timeout, a dropped connection) is deferred, not failed, and
stays open (`automatic_send_open_order`, migrations 0145 and 0146, written in the transaction of its
audit rows). The same cron evaluates the open orders that are billable with every calibration issued or
canceled, least recently evaluated first (so one order waiting for review, or one whose evaluation
fails, never holds the others back), and runs an order's send again only when what it reads changed
since the last evaluation (a stored fingerprint), after a transient error, or a day after its send last
ran (a safety net), however long after the issuance; a final outcome (sent, already sent, failed)
closes the pair and the order, so the order's document is written once. "Enviar" and a close with
billing settle the order's open automatic send in their own transaction; an open order canceled or
closed with no revenue is settled by the cron (`skipped_blocked`), and if it is reopened, "Enviar" bills
it. In-process (`BACKGROUND_JOBS_MODE=local`) the
evaluation also runs right after the render; the cron covers the worker, retried renders, restarts and
the orders that become billable later.

Example crontab line:

```cron
*/30 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://api.example.com/api/cron/queue-backstop
```

### Runbooks

One-off upgrade steps and operational procedures live in `docs/operations/`, one file each:

- [Records retention (purge of soft-deleted laboratories)](./docs/operations/records-purge.md)
- [Applying migration 0118 (organization on every tenant table)](./docs/operations/migration-0118-organization.md)
- [Job status guard (migration 0119) and audited status repair](./docs/operations/migration-0119-job-status-guard.md)
- [Evidence immutability: privileges and the owner-only hatch (migration 0130)](./docs/operations/evidence-immutability.md)
- [Row-level security (migration 0123) and the role split](./docs/operations/row-level-security.md)
- [Queue idempotency and lease fencing](./docs/operations/queue-idempotency.md)
- [Minimum desktop version](./docs/operations/minimum-desktop-version.md)
- [Desktop push permissions and offline attachments (sync protocol 4)](./docs/operations/desktop-push-permissions.md)
- [Desktop change log (sync protocol 3)](./docs/operations/desktop-change-log.md)
- [Certificates stuck in generation](./docs/operations/certificates-stuck-in-generation.md)

### A server with Bun

```bash
pnpm install --frozen-lockfile
NODE_ENV=production bun apps/api/src/bun.ts            # API on $PORT (default 3000)
VITE_API_URL=https://api.example.com pnpm turbo build --filter=@calibra-facil/web --filter=@calibra-facil/portal
# serve apps/web/dist and apps/portal/dist as static SPAs
```

With `BACKGROUND_JOBS_MODE=local` the API process also renders PDFs and runs the background
jobs. To move that work to a separate process, set `BACKGROUND_JOBS_MODE=queue` on the API and
run the worker (`bun apps/worker/src/bun.ts`), which polls the database job queue. It needs the
API's database, storage, Gotenberg, e-mail and encryption settings (see
`apps/worker/.env.example`).

### Individual Docker images

The repository root has one Dockerfile per process, which `deploy/compose.build.yaml` also
uses. Build each from the root, e.g. `docker build -f Dockerfile.api -t calibrafacil-api .`,
and pass the environment above with `--env-file`.

- `Dockerfile.api`: the API, on port 3000. `bun src/cli/init.ts` and
  `bun src/cli/create-lab.ts` run from the same image.
- `Dockerfile.worker`: the polling worker, for `BACKGROUND_JOBS_MODE=queue`.
- `Dockerfile.static`: the lab app (`--build-arg APP_NAME=web`) or the client portal
  (`APP_NAME=portal`) on port 8080. `--build-arg VITE_API_URL=https://api.example.com` bakes in
  the API's address; leave it out when a reverse proxy serves the API under `/api` on the same
  origin. The server sets cache headers only, so add the security headers from the built
  `_headers` (`/app/dist/_headers` in the image, with the API's origin already in its policy) in
  the proxy.

### Updating

Pull the new version, run `pnpm --dir apps/api init` **before** deploying the new code (new
columns are read as soon as the code ships), then deploy the API, worker and frontends
together.
