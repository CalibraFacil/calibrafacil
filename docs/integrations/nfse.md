# NFS-e: how the issuing is built

The laboratory's own NFS-e (Brazilian service invoice), issued straight into the national NFS-e
system. The user guide is `apps/docs/content/docs/financeiro/nfse.mdx`; the research behind the
choices is [nfse-research.md](./nfse-research.md). This page is for whoever changes the code.

## The pieces

| Where                                                    | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| :------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/nfse`                                          | Pure code, no database: the DPS builder (`dps.ts`), the canonical XML writer and the enveloped XMLDSig signer (`xml.ts`, `signature.ts`), the cancellation event (`event.ts`), the planner that turns billing lines into notes (`plan.ts`), the reader of an authorised NFS-e (`nfse-xml.ts`) and of its DANFSe fields (`danfse.ts`), the `NfseProvider` interface (`provider.ts`) and its national implementation (`national/`). The official XSD v1.02 is vendored in `schemas/`, the IBGE municipality table in `data/`. |
| `packages/schemas/src/nfse.ts`, `machines/nfse.ts`       | Vocabularies, input schemas, the frozen draft (`NfseDpsDraft`) and `NFSE_DOCUMENT_MACHINE`.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/db/src/schema/nfse.ts`                         | `nfse_fiscal_profile` (one per unit, with the DPS counter), `service_fiscal_code`, `nfse_document`, `nfse_document_line`. Migrations 0152 and 0153.                                                                                                                                                                                                                                                                                                                                                                         |
| `apps/api/src/domains/finance/nfse/`                     | Settings, linking, the read-only import, prepare / confirm / resend (`issue.ts`), cancellation. Routes in `routes/nfse.ts`.                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/jobs-core/src/nfse-issue.ts`, `nfse-danfse.ts` | The `NFSE_ISSUE` and `NFSE_DANFSE` queue handlers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `packages/documents/src/DanfseHtml.tsx`                  | The DANFSe page (NT 008 v1.03, Anexo I).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `apps/web/src/features/nfse/`, `features/settings/nfse/` | The screens.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## What the screens read

The NFS-e section of a billing document (`nfse-section.tsx`) runs the issue check with the list of
notes and offers only what the check allows: "Emitir NFS-e" when `canIssue`, the blockers as a list
(each code mapped to the place that fixes it by `blockerFix` in `forms.ts`; an unknown code is shown
without a link) when it does not, and one state with "Vincular NFS-e" when the blocker is
`erp_issues_notes`. The screen reads the code and shows the API's message as it comes, so the rule
behind that blocker can change without the screen changing. `nothing_to_invoice` is not shown: the
note that holds the lines is on the page.

What a note is doing is one function, `noteSituation` (draft, waiting, a send that did not finish,
a number held by another note, authorised, refused, closed without a note, cancelled, substituted),
and the card, the stages (`sendStages`) and the window that follows a send all read it. The review
renders `draftPreview` group by group, so a row added there appears in the sheet. After the
confirmation the window stays open and follows the note through the section's query, polled faster
while it is open; nothing about the send lives in the window. The five dialogs load on demand.

## One interface to the issuing service

Everything outside `packages/nfse/src/national/` talks to `NfseProvider` (`issue`, `findByDpsId`,
`fetchByAccessKey`, `fetchRemoteState`, `registerEvent`). An aggregator would be a second
implementation, chosen in `apps/api/src/domains/finance/nfse/provider-factory.ts` and in
`defaultNfseIssueDeps` of the worker handler; the records, the machine and the screens would not
change.

A call that produced no business answer throws `NfseProviderError` (`transport`, `credential`,
`server_trust`, `unavailable`, `unexpected_response`, with `retryable`). **An answer the client
does not understand is an error, never a refusal and never a note**: only a 4xx that names at least
one rule code in the national form (`isRuleCode` in `wire.ts`: `E` and three or four digits) is a
`rejected` outcome. A message list whose codes are anything else (a gateway's `WAF_BLOCK`, a bare
HTTP status) is `unexpected_response`. A TLS failure on the server's own certificate chain is
`server_trust` and is never reported as a problem with the laboratory's certificate; an answer is
unpacked up to a fixed size and no further.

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
5. Whatever the answer to the POST was, short of the note itself, the handler asks `findByDpsId`
   before it writes anything. A note found settles the record as authorised, even when the answer
   was a refusal (an earlier send had produced it). The lines are released (SENT → REJECTED) only
   by a refusal **by rule** of a DPS the national system says produced no note. A lost, cut or
   unreadable answer, or a lookup that fails, leaves the record SENT with `last_error`; "send
   again" re-queues the same DPS.
6. A note found by the DPS identity is recorded only when it **is this declaration's**:
   `compareNoteWithDps` (`dps-match.ts`) compares the provider, the customer's id, `vServ` and
   `dhEmi` with the stored DPS. A note that differs belongs to another issuer using the same
   series; the record stays SENT with a `last_error` that names the note found and
   `held_note_access_key` set to its key. The exit is a person's: `close-held.ts` (owner or admin,
   a mandatory reason) asks `findByDpsId` again and closes the record (SENT → REJECTED by the
   `close_held` command, lines released, audit `nfse.held_closed` with the reason and the found
   note's key) only while the note found is still not this declaration's. A note that turns out
   to be ours, or no note at all, refuses the closing and sends the person to "send again": with
   the identity free or ours, the stored DPS can still become a note, so the lines must stay held.
7. The DPS identity is unique per laboratory before anything is signed: `resolveDpsNumbering`
   (`guards.ts`) refuses a series another unit with the same CNPJ and municipality uses and never
   lets a series go back below its last used number; `confirmNfseDraft` looks the identity up
   before signing and answers 409 `nfse_dps_number_taken` (the unique index
   `nfse_document_org_dps_id_uidx` is the backstop, mapped to the same 409).
8. The billing document is part of the guarantee. `confirmNfseDraft`, `prepareNfseDrafts` and the
   link lock the billing document row first; the void route calls `settleNfseBeforeVoid` under the
   same lock (409 `billing_document_has_nfse` for a note in transit or a standing note, drafts
   discarded); the handler reads the billing document's status again and never transmits for one
   that is no longer issued (it looks the DPS up instead, and rejects locally when no note
   exists).
9. An imported **cancellation** releases the lines; an imported **substitution** does not (the
   substitute covers the service) and blocks a new issue with `substitute_not_linked`. The
   substitution chain is not followed: later notes for that document are issued elsewhere and
   linked.
10. Linking and issuing exclude each other in both directions, each checked again inside its own
    transaction: `refuseLinkOverIssuedNfse` (409 `nfse_issue_in_progress`) and the linked-note
    check of `confirmNfseDraft` (409 `nfse_already_linked`).
11. A unit whose ERP issues the notes does not issue here: `erpIssuesServiceInvoices`
    (Omie in `service_order` mode, Conta Azul in every export mode but `receivable_event`) gives
    the blocker `erp_issues_notes`, checked at the issue check, at prepare and at confirm. The rule
    is per unit (`loadErpIssuingNotes(o, org, unitId)` in `nfse/erp-issuing.ts`): it looks only at
    the active integrations that serve the billing document's unit, the ones scoped to that unit
    and the ones for all units (`organization_integration.unit_id` null). A unit with another CNPJ
    and no ERP issues normally. The issue check and the unit's NFS-e settings both return the
    structured `erpIssuingNotes` (`provider`, `erpName`, `integrationId`, `integrationName`,
    `scope: "unit" | "all_units"`, `unitId`, `unitName`, or `null`), so a screen renders the block
    without parsing the message.

`apps/worker/src/nfse-issue.int.spec.ts` proves these against a simulator that keeps one note per
DPS identity; `apps/api/src/domains/finance/routes/nfse-issue.int.spec.ts` covers the requests.

## Rules that are deliberate

- No fiscal code has a default. A line without codes, a material line, a discount over mixed
  codes, a non-BRL document and a provider outside the Simples Nacional are refused with a message
  that sends the person to the accountant (`plan.ts`, `issue.ts`).
- IBS/CBS (from competence 2027-01-01, `NFSE_IBSCBS_REQUIRED_FROM`): the DPS carries
  `IBSCBS(cIndOp, valores/trib(CST, cClassTrib, gIBSCBS?))` after `valores`, built per note from the
  service's fiscal codes (`ibs_cbs_operation_at_lab` / `_on_site` chosen by the place of service,
  `ibs_cbs_cst`, `ibs_cbs_class_code`) and NBS (now required, rule E0322). No amounts are sent: the
  Sefin computes them. A note whose unit or service lacks any of these is refused at prepare with
  `ibscbs_settings_incomplete`, naming what is missing (`nfseIbsCbsGaps`); `issue-check` returns
  the gaps per place so the dialog says it before anything is prepared. Without the group a 2027
  DPS is refused by `findDpsProblems` (`competence_requires_ibscbs`), at prepare and at confirm.
- NT 009 Release 4 fields: for an ME/EPP, `regTrib/regApIBSCBSSN` (unit setting
  `ibs_cbs_simples_regime`) and `cServ/cAtvSN` (service setting `simples_activity_code`), emitted
  when `resolveDpsReadings` says so: `NFSE_DPS_SIMPLES_FIELDS=auto` (default) from 2026-12-24 in
  Brasília, the published release date; `on`/`off` override. `NFSE_DPS_EMPTY_IBSCBS_GROUP` decides
  the empty `gIBSCBS` for CST 000 (rule E0960 of Anexo VI), `auto` following the first. The
  published XSD v1.02 lacks both elements, so tests validate them against the official XSD with the
  two elements inserted in memory at the Anexo VI positions (`xsd.testing.ts`,
  `v1.02+nt009-release4`); vendor the Release 4 package as `schemas/vX` once it is published.
- With `regApIBSCBSSN` 2 or 3 the national system adds IBS (and CBS) to `vTotNF` from 2027, so the
  note total exceeds the billed value. Confirm refuses such a draft with
  `nfse_ibscbs_on_top_not_accepted` unless the body says `acceptIbsCbsOnTop: true`; the web
  asks for an explicit tick. The billing document is never changed; the audit row records the
  acceptance.
- Settings writes keep an omitted IBS/CBS field as stored (`undefined` = keep, `null` = clear), so
  an older client cannot wipe them.
- There is no path to the national system that skips `confirm`.
- A draft is sent only in the environment it was shown for; production needs
  `production_enabled_at` (set by an owner or admin, with an explicit confirmation).
- The DANFSe is drawn from the authorised XML alone (NT 008 forbids printing what the XML does not
  carry) and never decides whether a note is authorised.
- Fiscal help never fills anything by itself. The suggestions of
  `apps/web/src/features/settings/nfse/code-suggestions.ts` (calibration under 17.09, maintenance
  under 14.01, training under 8.02, each with its source) only fill the form when a person clicks,
  and the research behind them is the user guide `financeiro/nfse-guia-fiscal`
  ([what it changes in the code](./nfse-fiscal-guide.md)).
- Retention by a customer in another municipality is stopped before a number is spent
  (`retention_outside_incidence` in `dps.ts`) for the codes whose ISS is due at the provider's
  establishment (`PROVIDER_INCIDENCE_TAX_CODES`, read off the national incidence table): the
  national system would refuse the DPS with E0031.
- A negative service line is refused (`negative_lines`), and so is a plan whose notes do not add up
  to the document's total (`total_mismatch`). Netting a credit into `vServ` would change the tax
  base, which is the accountant's decision; the document discount is the declared way.
- An uploaded XML is not trusted for being well-formed. `verifyNfseSignature`
  (`nfse-signature.ts`) checks the enveloped XMLDSig (digest, signature, the signer's chain up to
  ICP-Brasil, and that the signer is not the emitter itself) and sets `signature_verified_at`.
  It proves integrity and who signed, not that the national system holds the note: that is the
  import (`verified_at`).
- The portal query names the laboratory and the billed customer itself and does not lean on
  row-level security: a note is shown only for the billing document of the order's own customer,
  in production, authorised, and with `verified_at` or `signature_verified_at` set.

## Retaking the docs screenshots

`apps/docs/scripts/capture-nfse.mjs` retakes the images of the user guide (fourteen screens per
language and one rendered DANFSe) from this branch's own dev stack. The shared dev database does
not have to carry the NFS-e tables, and must not be written to: run the stack on a throwaway
Postgres (and object store) built from this schema.

```bash
docker run -d --name nfse-docs-pg -e POSTGRES_PASSWORD=test -e POSTGRES_DB=calibra -p 0:5432 <the postgres image of docker-compose.yml>
docker run -d --name nfse-docs-s3 -e ROOT_ACCESS_KEY=calibra -e ROOT_SECRET_KEY=calibra-dev-secret -v /data -p 0:7070 versity/versitygw:v1.11.0 --port :7070 posix /data
# in apps/api/.env (a local copy): DATABASE_OWNER_URL, DATABASE_URL (calibra_app), R2_ENDPOINT and
# R2_PUBLIC_ENDPOINT pointing at the two containers; the runner does not pass these from the shell
pnpm --dir packages/db db:bootstrap
(cd packages/db && bun src/seed-asset-types.ts && DATABASE_URL="$DATABASE_OWNER_URL" bun scripts/seed-dev-lab.ts)
pnpm --dir apps/api seed:demo
pnpm dev:isolated
node apps/docs/scripts/capture-nfse.mjs --web http://localhost:<web> --portal http://localhost:<portal>
docker rm -f -v nfse-docs-pg nfse-docs-s3
```

The script aborts every request that is not a GET (the sign-in calls aside, and the confirmation of
the followed send, which a fixture answers) and answers the NFS-e GETs with fixtures parsed by the
contracts: a fictitious laboratory and customer, no certificate,
no call to the national system. The portal shot signs in as the demo customer's contact
(`--portal-email`) and uses one of its real service orders. The DANFSe image is the page the worker
would print, rendered by `buildDanfseHtml` under Bun from a fictitious production note.
