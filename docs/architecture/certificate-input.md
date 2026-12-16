# Frozen certificate input

ISO/IEC 17025 §7.8 asks the report to reflect the approved record. Before
migration 0120 the worker read the lab, signatory, customer, asset and standards
live when it rendered the certificate, so an edit between the approval and the
render (or on a later re-render: retries, dead-letter recovery) changed what the
certificate said.

## What is frozen

The approval command (`apps/api/src/domains/jobs/commands/approve-job.ts`) builds one
document, in the **same transaction** as the status change and its
`job_audit_log` row, and stores it in `certificate_input` (1:1 with the job,
`organization_id` + the composite `(job_id, organization_id)` tenant key of
migration 0118). The document type is `CertificateInput`
(`packages/certificate-data/src/certificate-input.ts`):

- `schemaVersion`, `layout` (`key`, `version`), `engineVersion`, `verificationUrl`
- `language`: the language the certificate is issued in, resolved at approval (the job's own
  choice, else the customer's, else the lab's default) and never re-decided; absent on inputs
  frozen before the certificate languages (pt-BR). Mirrored in `certificate_input.language`.
  See [certificate-languages.md](certificate-languages.md)
- `seal`: the accreditation-seal decision **as of `approved_at`** (`accredited`,
  `evaluatedAt`, `withheldReason`, `scopeEvaluation`), never re-evaluated at
  render or verification time. Since Q42 (P0-7) the seal needs a positive scope
  verdict: `decideAccreditationSeal` (`packages/shared/src/accreditation.ts`)
  seals only when the lab is accredited at `approved_at`, the method is in the
  accredited scope, no override or external result downgraded the issuance AND
  the frozen scope evaluation (`scopeEvaluation`: the job's
  `scope_compliance_status` and findings) is a `PASS` with no `not_evaluated`
  point. `OUT_OF_SCOPE`, `U_BELOW_CMC`, `PARTIALLY_EVALUATED`, `NOT_EVALUATED`,
  `NO_SCOPE_LINES` or no evaluation issue **without** the seal, and
  `withheldReason` says why (the job detail shows it as `accreditationSeal`).
  The public verification page, the portal and the job page read this decision;
  only a record approved before migration 0120 (no `certificate_input`) falls
  back to the rule it was issued under (lab and method eligibility at the
  emission date, `isAccreditationSealEligible`). Inputs frozen before Q42 lack
  `withheldReason` and `scopeEvaluation`.
- `job`: lab identity and accreditation, the technical manager's title, the
  approver's name, customer, asset, method snapshot (name,
  version, procedure, reference standards, formulas), standards snapshot,
  environmental and location snapshots, execution data and results, method
  deviations, the amendment link, and the service-order receipt data

### Country, address and identifiers

Since migration 0165 the laboratory, the calibrating body and the customer may carry their country
and identifiers (see [countries.md](countries.md)). All the new fields are optional, so
`schemaVersion` did not change and every input frozen before them is still valid:

- `job.lab` and `job.calibratingBody` (`FrozenPartyIdentity`): `country` (ISO 3166-1 alpha-2 or null),
  `address` (a `PostalAddress`: `country`, `street`, `number`, `unit`, `complement`, `locality`,
  `city`, `cityCode`, `subdivision` as ISO 3166-2, `postalCode`, `addressLanguage`) and `identifiers`,
  an ordered list of `{ scheme, label, display }`, primary first. `label` is the scheme's local name
  resolved at approval (`CNPJ`, `SIREN`, `USt-IdNr.`; for `EU_VAT` the member state's own name), so a
  later rename in the registry does not change an issued certificate. A unit with no country of its
  own is frozen with the laboratory's.
- `job.customer`: `country` and `identifiers` (same shape). Its `address` stays the customer address
  object, which now may also hold the postal keys (`country`, `postalCode`, `locality`,
  `subdivision`, `cityCode`, `unit`, `addressLanguage`) next to `cep`, `neighbourhood` and `state`.

The Brazilian print fields stay in every input: `cnpj`, `cep`, `neighbourhood`, `state` on the
laboratory and the calibrating body, `taxId` on the customer (and `cep`, `neighbourhood`, `state` in
the customer address). They are part of the document format, not database columns: the builder fills
them from `party_identifier` (the `BR_CNPJ` display; the customer's primary identifier) and the postal
columns (`postal_code`, `locality`, the subdivision's short form). The renderer uses the new fields
when they are present and falls back to the print fields otherwise, which is the only path for an
input frozen before 0165 (or by a laboratory with no country). A Brazilian laboratory renders exactly as before: the golden
`every-block.html` files are byte-identical. **Frozen JSON is never rewritten** to add the new
fields; an amendment of an old certificate carries the original's frozen record as it is.

What a certificate prints from these fields follows the laboratory's country
([countries.md, "Documents"](countries.md#documents)).

The logo and the accreditation marks are embedded as `data:` URIs: the logo object is
deleted when the lab uploads another one. They are read from object storage
BEFORE the approval opens its transaction (no network I/O while the job row is
locked), each read under a 10 s timeout. A storage failure or timeout aborts the
approval (retryable), and so does a missing storage configuration in production
when an image key exists; only a key that no object backs is frozen as absent
(and, in development and test, an unconfigured storage). If the lab changed an
image between the read and the lock, the transaction refuses it and the approval
answers `concurrent_approval` (409): retry.

Inputs frozen before migration 0181 may also carry `job.approverSignatureUrl`, the
approver's signature image, since removed. Such an input stays valid and keeps its
hash; the layout ignores the field, so the certificate prints without the image.

`certificate_input.sha256` is the SHA-256 of the canonical JSON of the document
(keys sorted, since `jsonb` does not keep their order). The approve audit event
records it as `changes.certificateInputSha256`.

## One assembly, two loaders

`assembleCertificateJobData` (pure) turns the already-read rows into the
`CertificateJobData` the layout consumes. Its callers read the rows:

- `@calibra-facil/jobs-core/certificate-input` (drizzle, on the approval transaction,
  every read scoped by the job's organization) — the **frozen** path;
- `packages/jobs-core/src/certificate/fetch-job-data.ts` (SQL) — the **legacy** path,
  for jobs approved before migration 0120.

`apps/worker/src/certificate-input.int.spec.ts` (the real-database tier for
`packages/jobs-core` lives in `apps/worker`) asserts both produce the same
document and the same render data on a seeded job.

## The worker

`processJob` renders from the frozen input when there is one and logs
`Rendering from the frozen certificate input (sha256 …)`, for the first issuance
and for the SUPERSEDED watermark re-render alike. The legacy live read is used
only when the job's latest `approve` audit event records no
`certificateInputSha256` (an approval made before migration 0120): it logs
`LEGACY render path`, and the issued snapshot's
`render_metadata.certificateInput.source` says `legacy_live` (`frozen`
otherwise, with the input's `sha256`). An approval that DID record a hash whose
`certificate_input` row is missing fails permanently
(`certificate_input missing for a post-0120 approval`), like a stored document
whose hash no longer matches its content or the hash the approval recorded: it
is never replaced by a live read.

`render_metadata.certificateInput.layoutDataSha256` is the hash of exactly what
the template was handed. The same frozen input and layout version give the same
hash on any later render (the PDF bytes may differ: they embed timestamps and
the signature).

## Immutability

`calibra_certificate_input_guard` (trigger `certificate_input_immutable_guard`,
migration 0120 and `sql/schema-extras.sql`): UPDATE is always refused; DELETE is
allowed only while the job is back in `REVIEW` (an approval whose dispatch
failed is reverted, or a rejected job is approved again — the approval command
removes the stale row before the status moves). The seed escape hatch
`calibra.allow_audit_rewrite` lifts it for one transaction, for the table owner
only (migration 0130: the application role cannot lift it, and has no UPDATE
privilege on the table; it keeps DELETE for the revert above). That is also how
the records purge job, on the owner connection, erases an organization.

An amendment is a new job: it is approved on its own and freezes its own input.
