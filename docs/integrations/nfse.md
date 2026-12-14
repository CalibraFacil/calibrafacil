# NFS-e: how the issuing is built

The laboratory's own NFS-e (Brazilian service invoice), issued straight into the national NFS-e
system. The user guide is `apps/docs/content/docs/financeiro/nfse.mdx`; the research behind the
choices is [nfse-research.md](./nfse-research.md). This page is for whoever changes the code.

## The pieces

| Where                                                    | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| :------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/nfse`                                          | Pure code, no database: the DPS builder (`dps.ts`), the canonical XML writer and the enveloped XMLDSig signer (`xml.ts`, `signature.ts`), the cancellation event (`event.ts`), the planner that turns billing lines into notes (`plan.ts`), the reader of an authorised NFS-e (`nfse-xml.ts`) and of its DANFSe fields (`danfse.ts`), the `NfseProvider` interface (`provider.ts`) and its national implementation (`national/`). The official XSD v1.02 is vendored in `schemas/`, the IBGE municipality table in `data/`. |
| `packages/schemas/src/nfse.ts`, `machines/nfse.ts`       | Vocabularies, input schemas, the frozen draft (`NfseDpsDraft`) and `NFSE_DOCUMENT_MACHINE`.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/schema/nfse.ts`                         | `nfse_fiscal_profile` (one per unit, with the DPS counter), `service_fiscal_code`, `nfse_document`, `nfse_document_line`. Migrations 0149 and 0150.                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/api/src/domains/finance/nfse/`                     | Settings, linking, the read-only import, prepare / confirm / resend (`issue.ts`), cancellation. Routes in `routes/nfse.ts`.                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/jobs-core/src/nfse-issue.ts`, `nfse-danfse.ts` | The `NFSE_ISSUE` and `NFSE_DANFSE` queue handlers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/documents/src/DanfseHtml.tsx`                  | The DANFSe page (NT 008 v1.03, Anexo I).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/src/features/nfse/`, `features/settings/nfse/` | The screens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## One interface to the issuing service

Everything outside `packages/nfse/src/national/` talks to `NfseProvider` (`issue`, `findByDpsId`,
`fetchByAccessKey`, `fetchRemoteState`, `registerEvent`). An aggregator would be a second
implementation, chosen in `apps/api/src/domains/finance/nfse/provider-factory.ts` and in
`defaultNfseIssueDeps` of the worker handler; the records, the machine and the screens would not
change.

A call that produced no business answer throws `NfseProviderError` (`transport`, `credential`,
`unavailable`, `unexpected_response`, with `retryable`). **An answer the client does not understand
is an error, never a refusal and never a note**: only a 4xx that names at least one rule code is a
`rejected` outcome.

## What is official and what is not

The routes, the XML layouts (validated against the vendored XSD in the specs), the DPS identity,
rule E0014 and the DANFSe layout come from official documents. What does not:

- the **base URLs** and the **JSON property names** of the national API (its Swagger answers 403
  without a client certificate). They live in ONE module, `packages/nfse/src/national/wire.ts`, which reads tolerantly (a property under any of the spellings seen, in any letter case). The names came from open-source clients (github.com/heviane/nfse-nacional-api, github.com/viniciusstosti/emissor-nfse-nacional and the others listed in the research report); the base URLs were derived from the official documentation addresses by dropping `/docs/index`. The fixtures in
  `packages/nfse/fixtures/national/` are hand-written from those sources, not recorded;
- the **signature algorithms**: one constant, `DPS_SIGNATURE_PROFILE` in `signature.ts` (SHA-256;
  `XMLDSIG_SHA1` is the documented fallback if the system answers E0714).

`packages/nfse/src/national/client.live.spec.ts` is skipped unless `NFSE_LIVE_P12_FILE`,
`NFSE_LIVE_P12_PASSWORD` and `NFSE_LIVE_ACCESS_KEY` are set (a real e-CNPJ in produção restrita);
`NFSE_LIVE_RECORD_DIR` records the answers, to replace the hand-written fixtures with facts.
Whatever turns out to differ is corrected in `wire.ts` (and the constant), nowhere else.

## Never two notes for one billing line

1. `nfse_document_line_live_item_uidx`: a partial unique index on the billing line while
   `released_at` is null. A line belongs to at most one live record (draft, sent or authorised),
   whatever the application does.
2. The DPS is built **once**, in `confirmNfseDraft`: one transaction locks the unit's counter,
   takes the number, builds and signs the DPS, stores it (`dps_xml`, `dps_id`), moves the record
   DRAFT → SENT by compare-and-set and stages the `NFSE_ISSUE` job. All or nothing.
3. The handler only ever sends the stored bytes. The national system refuses a second DPS with the
   same identity (E0014): the handler then finds the note by the DPS identity and settles with it.
4. Every write of the handler is a compare-and-set on `status = 'SENT'`.
5. Only a refusal **by rule** releases the lines (SENT → REJECTED). A lost, cut or unreadable
   answer leaves the record SENT with `last_error`; "send again" re-queues the same DPS.

`apps/worker/src/nfse-issue.int.spec.ts` proves these against a simulator that keeps one note per
DPS identity; `apps/api/src/domains/finance/routes/nfse-issue.int.spec.ts` covers the requests.

## Rules that are deliberate

- No fiscal code has a default. A line without codes, a material line, a discount over mixed
  codes, a non-BRL document and a provider outside the Simples Nacional are refused with a message
  that sends the person to the accountant (`plan.ts`, `issue.ts`).
- There is no path to the national system that skips `confirm`.
- A draft is sent only in the environment it was shown for; production needs
  `production_enabled_at` (set by an owner or admin, with an explicit confirmation).
- The DANFSe is drawn from the authorised XML alone (NT 008 forbids printing what the XML does not
  carry) and never decides whether a note is authorised.

## Retaking the docs screenshots

`apps/docs/scripts/capture-nfse.mjs` retakes the images of the user guide (nine screens per
language and one rendered DANFSe) from this branch's own dev stack. The shared dev database does
not have to carry the NFS-e tables, and must not be written to: run the stack on a throwaway
Postgres (and object store) built from this schema.

```bash
docker run -d --name nfse-docs-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=calibra -p 0:5432 <the postgres image of docker-compose.yml>
docker run -d --name nfse-docs-s3 -e ROOT_ACCESS_KEY=calibra -e ROOT_SECRET_KEY=calibra-dev-secret -v /data -p 0:7070 versity/versitygw:v1.11.0 --port :7070 posix /data
# in apps/api/.env (a local copy): DATABASE_OWNER_URL, DATABASE_URL (calibra_app), R2_ENDPOINT and
# R2_PUBLIC_ENDPOINT pointing at the two containers; the runner does not pass these from the shell
pnpm --dir packages/db db:bootstrap
(cd packages/db && bun src/seed-asset-types.ts && bun scripts/seed-dev-lab.ts)
pnpm --dir apps/api seed:demo
pnpm dev:isolated
node apps/docs/scripts/capture-nfse.mjs --web http://localhost:<web> --portal http://localhost:<portal>
docker rm -f -v nfse-docs-pg nfse-docs-s3
```

The script aborts every request that is not a GET (the sign-in calls aside) and answers the NFS-e
GETs with fixtures parsed by the contracts: a fictitious laboratory and customer, no certificate,
no call to the national system. The portal shot signs in as the demo customer's contact
(`--portal-email`) and uses one of its real service orders. The DANFSe image is the page the worker
would print, rendered by `buildDanfseHtml` under Bun from a fictitious production note.
