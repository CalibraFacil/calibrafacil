# Calibra Fácil

Open-source management software for calibration laboratories working under **ISO/IEC 17025**:
the calibration workflow from request to signed certificate, GUM uncertainty, legal metrology,
billing, a client portal and a desktop app that keeps working offline.

> **Em português:** o Calibra Fácil é um software de código aberto (licença MIT) para
> laboratórios de calibração sob a ISO/IEC 17025 e oficinas permissionárias do Inmetro: fluxo
> de calibração, incerteza pelo GUM, certificados revisados, aprovados e assinados em ICP-Brasil,
> metrologia legal, faturamento, portal do cliente e um aplicativo desktop que funciona offline.
> A interface tem dez idiomas, com o português do Brasil como origem; o código e a documentação
> técnica são em inglês. Para experimentar: `./deploy/demo.sh`.

![The lab's home: decisions waiting, calibrations in review and the latest portal requests](./docs/readme/dashboard.png)

| A calibration record with its issued certificate                | The client portal, for a buyer who follows two companies  |
| --------------------------------------------------------------- | --------------------------------------------------------- |
| ![Calibration record](./docs/readme/calibration.png)            | ![Client portal](./docs/readme/portal.png)                |
| **A legal-metrology repair: seal removed, repair mark applied** | **A German laboratory: invoice and credit note in euros** |
| ![Service order with marks](./docs/readme/service-order.png)    | ![German invoice](./docs/readme/invoice-de.png)           |

All screenshots come from the demo laboratories below; every name, document and number in them
is made up.

## Try it

You need Docker with the Compose plugin and port 80 free. From a clone:

```bash
git clone https://github.com/CalibraFacil/calibrafacil.git
cd calibrafacil
./deploy/demo.sh
```

It generates secrets, builds the images from the checkout (10 to 20 minutes the first time),
creates the database, fills two demo laboratories (about a minute) and starts everything. When it
finishes it prints:

```
Calibra Fácil is running.

  Lab app        http://app.localhost
  Client portal  http://portal.localhost
  Inbox          http://localhost:8025   (every e-mail lands here, sign-in links included)

Sign-in is passwordless: type an address below, then open the link from the inbox.

  Laboratório Modelo (Curitiba, Brazil)
    admin@laboratorio.test           owner
    revisor@laboratorio.test         reviewer (approves what the technician submits)
    tecnico@laboratorio.test         technician
  Kalibrierlabor Rheinland GmbH (Köln, Germany)
    leitung@kalibrierlabor.test      owner
  Client portal
    compras@grupohorizonte.example   a buyer who sees two customers
```

Everything answers on this computer only. `./deploy/smoke.sh --demo` checks every part;
`docker compose down` (in `deploy/`) stops it.

### What the demo shows

**Laboratório Modelo**, a lab in Curitiba, has six customers (a dairy, a metal works,
a clinical lab, a pharma plant, a cooperative and a machine shop) and 229 of their instruments,
some overdue and some due this month. About 80 calibrations sit in every state: drafted, in
progress, waiting for review, rejected, and approved with an issued certificate and its
verification QR. One certificate was amended and reissued in English for a foreign auditor.
Service orders carry quotes with optional lines; a shop scale went through a legal-metrology
repair, with the old seal removed and an Inmetro repair mark applied. Customers have filed
requests and booked on-site visits through the portal, and invoices are paid, open, overdue and
in draft.

**Kalibrierlabor Rheinland GmbH** in Cologne shows the international side: euros, English
certificates, German customers with VAT ids, and an invoice with its Rechnungskorrektur.

## Features

- **Calibration workflow**: request → execution → technical review → approval, with distinct
  roles, an immutable approved record and amendments that keep the history.
- **GUM uncertainty** ([`packages/math-engine`](./packages/math-engine)): one WebAssembly module
  built reproducibly from Rust, the same bytes on every runtime: exact formula evaluation and
  derivatives, results exact or correctly rounded to 34 digits, Type A/B, correlated inputs,
  Welch–Satterthwaite with Student-t coverage, the GUM second-order terms and Monte Carlo,
  reproducible calculation fingerprints and versioned [validation dossiers](./validation/math-engine).
- **Methods**: a catalog of method templates (weighing, force, frequency, electrical, volume,
  humidity…) compiled from declarative definitions with dimensional checks; each one enters a lab
  as a draft for its metrologist to review and publish.
- **Certificates**: PDF certificates in seven languages (bilingual where a country asks for it),
  PAdES signatures (ICP-Brasil and EU seals), a public verification page and QR codes.
- **Quality**: reference standards with validity control, personnel competence, non-conformities
  and CAPA, proficiency tests, control charts and calibration-interval analysis.
- **Legal metrology**: Inmetro regulations and model approvals, repair and sealing marks with
  their accountability, delivery receipts for "oficinas permissionárias".
- **Operations and billing**: customers, instruments, service orders with quotes, on-site visits,
  thermal labels (ZPL/TSPL), invoices with country tax rules, credit notes, NFS-e and e-invoices,
  and optional ERP integrations (Conta Azul, Omie).
- **Ten UI languages**: Brazilian Portuguese is the source; English, French (Canada and France),
  Spanish, German, Italian, Dutch, Polish and European Portuguese follow from it.
- **Client portal**: customers see their instruments, due dates and certificates, request
  calibrations and approve quotes, under the lab's own brand and domain.
- **Desktop app**: an Electron shell with a local SQLite server, so field work and intake continue
  offline and sync later.

## Quick start

To work on the code, with hot reload.

Requirements: **Node.js 24**, **pnpm 11** (`corepack enable`), **Bun 1.x** and **Docker** with
the Compose plugin.

```bash
git clone https://github.com/CalibraFacil/calibrafacil.git
cd calibrafacil
pnpm install
pnpm setup:dev   # env files, Docker services, migrations, the same two demo laboratories
pnpm dev         # API :3000, lab app :5173, portal :5174 (e-mails at http://localhost:8025)
```

Or skip the local setup: [![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/CalibraFacil/calibrafacil)
The dev container ([`.devcontainer/`](./.devcontainer)) installs everything and seeds the demo
laboratories. [`CONTRIBUTING.md`](./CONTRIBUTING.md) has the checks to run before a pull request
and the project's conventions.

## Architecture at a glance

```
 browser ─▶ apps/web (lab app)     apps/portal (client portal)    apps/desktop + local-server
                    │                       │                         (SQLite, offline sync)
                    └───────────┬───────────┴─────────────┬───────────────┘
                                ▼                         ▼
                      apps/api (Hono, Bun) ──queue──▶ apps/worker (PDFs, signing, e-mail)
                                │                         │
        PostgreSQL with row-level security · S3-compatible storage · Gotenberg · SMTP/Resend
```

A Turborepo + pnpm monorepo in TypeScript. Frontends talk to the API only through
`packages/contracts` and `packages/client-runtime`; every status column is a state machine
enforced in PostgreSQL; every statement runs as a role that row-level security binds to one
laboratory. [`ARCHITECTURE.md`](./ARCHITECTURE.md) is the guided tour.

## Self-hosting

One server with Docker runs the whole system, HTTPS included:

```bash
cd deploy
./setup.sh               # .env with fresh secrets; then set your domains and SMTP in it
docker compose up -d
docker compose exec api bun src/cli/create-lab.ts --name "Meu Laboratório" --email voce@example.com
```

Images for x86-64 and ARM64 are published with every
[release](https://github.com/CalibraFacil/calibrafacil/releases). [`DEPLOYMENT.md`](./DEPLOYMENT.md)
covers updates, backups, hosted databases and storage.

> **No warranty.** Calibra Fácil is provided "as is". Each laboratory validates it for its own use
> and answers for the results and certificates it issues; the validation dossiers are technical
> references, not approvals.

## Community

Bug reports, fixes, calibration methods, translations and documentation are welcome: start with
[`CONTRIBUTING.md`](./CONTRIBUTING.md). Questions go to
[Discussions](https://github.com/CalibraFacil/calibrafacil/discussions); security problems to
[`SECURITY.md`](./SECURITY.md).

## License

[MIT](./LICENSE).
