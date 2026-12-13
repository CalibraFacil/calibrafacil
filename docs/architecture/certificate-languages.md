# Certificate languages

A calibration certificate can be issued in **Brazilian Portuguese (pt-BR, the default), English
(en), Canadian French (fr-CA) or Spanish (es)**. The certificate is regulated output (ISO/IEC
17025 §7.8): its language is decided once, frozen with the rest of the certificate input, and
never re-decided. This page records the decisions; the code paths are named at the end.

## How the language is chosen

The simplest rule that covers the labs we know (a Brazilian lab with a foreign customer, a
Montreal lab with English and French customers):

1. **The job's own choice**, when it has one. Today only an amendment sets it: it copies the
   language the original was issued in, or the one the amendment named (see below).
2. **The customer's preference** (customer record, "Idioma dos certificados"; empty = follow the
   lab).
3. **The laboratory's default** (Settings › Certificados › Idioma; pt-BR until changed).
4. pt-BR.

`resolveCertificateLanguageWithSource` (`packages/shared/src/certificate-language.ts`) is the
rule; the approval command calls it on the rows it already reads under the job lock
(`freezeCertificateInput`, `packages/jobs-core/src/certificate/certificate-input.ts`). The
approval screen shows the outcome before anyone approves ("Idioma do certificado: English
(preferência do cliente)").

No per-service-order override: a customer that wants one certificate in another language is rare
enough to be an amendment, and every extra place to choose is a place to forget. If labs ask for
it, the job column already exists (`calibration_job.certificate_language`); the order form would
set it on the jobs it creates.

## How it is frozen

- At approval, in the same transaction as the status change: `CertificateInput.language`
  (inside the hashed document, so the approve audit row's `certificateInputSha256` covers it) and
  `certificate_input.language` (a column, for lists, verification and the portal without parsing
  the document).
- The worker renders from the frozen input only (`processJob`, `certificate-render.ts`): it never
  reads the lab's or the customer's current preference. A re-render years later (a retry, the
  SUPERSEDED watermark) prints the same language.
- An input frozen before this change has no `language`: it is pt-BR, and its column reads
  `pt-BR` (the migration's default). An input naming a language the running build does not know
  is refused as corrupt (`isCertificateInput`), never rendered as pt-BR.
- **Amendments** keep the language the original was issued in (read from the original's frozen
  input, not from today's preferences) unless the amendment names another; the
  `create_amendment` event records the language, and `originalCertificateLanguage` when it
  changed.
- `render_metadata.certificateInput.language` records the language of every issued snapshot.

## Bilingual certificates (fr-CA/en): later

Quebec's Charter of the French Language requires French in commercial documents, and many
Canadian labs issue bilingual (English/French) certificates. We issue **one language per
certificate now**, and a bilingual layout later, because:

- a monolingual fr-CA certificate already satisfies the French requirement, and an English one
  serves the customers who ask for English;
- a bilingual layout is a different document, not a translation: every label doubled (stacked or
  side by side), the statements twice, and the page budget of the identity page broken. It needs
  its own layout version, its own golden files and a reviewer who reads both columns;
- the frozen-language mechanism extends to it without change (a fifth value such as
  `fr-CA+en`), so nothing built now is thrown away.

Open question for the owner: whether ATEK (or another Canadian lab) needs bilingual now.

## Numbers, dates, units

The rounding rules do not depend on the language: U at two significant digits, the value on U's
last digit, k at two decimals, ν(eff) truncated, ∞ above 10⁶ (`@calibra-facil/shared/
measurement-report`, NIT-DICLA-021 A.6.3, ILAC P14 §5). Only the decimal separator and the
date follow the language. The layout builds the certificate inside one synchronous
`withFormatLocale` scope (`packages/shared/src/format.ts`), so every number and date goes through
the same formatters as before, in the certificate's language (`CERTIFICATE_FORMAT_LOCALES`):

| Language | Number    | Date         | Place and date                   |
| -------- | --------- | ------------ | -------------------------------- |
| pt-BR    | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 de junho de 2026` |
| en       | `1,013.3` | `2026-06-26` | `Canoas/RS, June 26, 2026`       |
| fr-CA    | `1 013,3` | `2026-06-26` | `Canoas/RS, le 26 juin 2026`     |
| es       | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 de junio de 2026` |

- **en**: decimal point; dates in ISO 8601 (the `en-CA` numeric date) so no reader takes 06/07
  for the wrong month, whatever English-speaking country they are in.
- **fr-CA**: decimal comma, narrow space for thousands, ISO 8601 dates (the Canadian numeric
  date, CAN/CSA-Z234.4); OQLF typography (non-breaking space before `:` and `%`).
- **es**: decimal **comma**. The Spanish VIM and SI brochure of the Centro Español de Metrología
  use it, and so do the national metrology institutes and legal units of Spain, Argentina,
  Chile, Colombia, Peru, Uruguay and most of South America. Mexico, Central America and the
  Caribbean write a point (CLDR's `es-419` follows them), and the RAE's 2010 Ortografía
  recommends the point while accepting the comma. One Spanish certificate with the comma now; an
  `es-MX` variant with the point is a one-line addition when a lab asks.
- Units and symbols are SI and do not change: U, k, ν(eff), ∞, g, °C, hPa, %. pt-BR keeps
  printing "ºC" with the ordinal indicator (U+00BA) it always printed, byte for byte; the other
  languages print the SI degree sign "°C" (U+00B0). Fixing pt-BR needs a layout version.
- Lists ("A, B e C", "A, B and C", "A, B et C", "A, B y C", "A e Inés") use `Intl.ListFormat`
  through `formatList`.
- **Time zone**: dates are written in the lab's zone, as before. The lab time zone is becoming a
  setting (separate work); when it is frozen in the input, the layout takes it from there, inside
  the same scope.

## How the text is translated on the server

The certificate renders in the worker under Bun, with no Lingui macro transform. We use **typed
dictionaries per language**, not Lingui's runtime:

- `packages/documents/src/certificate/messages/{pt-BR,en,fr-CA,es}.ts`: one object per language,
  keyed by meaning (`coverageStudentDof`, `fieldConditionOnReceipt`, …). pt-BR is the source and
  is exactly what certificates printed before languages existed.
- A translation is typed `Record<CertificateMessageKey, string>`: a missing key does not compile.
  `messages.spec.ts` fails when a language lacks a string, leaves one empty, changes the
  `{placeholders}`, drops a symbol that must stay (k, ν(eff), SI, Cgcre, ABNT NBR ISO/IEC 17025)
  or is a copy of the pt-BR source.
- A translator reviews four files side by side, each sentence whole: the coverage statement is
  eight complete sentences per language, not fragments glued together. `{probability}` is the
  only noun phrase slotted into a sentence.
- Why not Lingui: the certificate's text is regulated output reviewed as a document, not UI
  strings; its catalog changes only with a layout decision, never on `i18n:extract`; and the
  worker would need compiled catalogs and a per-render activation of the global `i18n` (racy
  across concurrent renders). The UI's own text keeps using Lingui.

The terms come from the official vocabularies: JCGM 200:2012 (VIM) and JCGM 100:2008 (GUM) in
English, their official French versions (Vocabulaire international de métrologie, Guide pour
l'expression de l'incertitude de mesure), and the Spanish VIM of the Centro Español de
Metrología. The glossary is [`docs/i18n-glossary.md`](../i18n-glossary.md#certificate-terms).

What is **not** translated: everything the lab writes (method name, item description, condition
on receipt, deviations, amendment reason, signatory title, remarks) prints as typed; identifiers
(CNPJ, Inmetro, Cgcre, standard names); the Cgcre seal artwork.

## pt-BR is byte-identical

Golden files written from the tree before this change pin the full HTML Gotenberg receives (the
page, the running header and footer) for an amendment under the current rules, a k = 2
unaccredited certificate, the eccentricity diagram and a legacy re-render
(`packages/jobs-core/src/certificate/__golden__/pt-BR`), plus the template with every optional
block (`packages/documents/src/certificate/__golden__/pt-BR`). They still match. A pt-BR
certificate's layout data carries no `language` key, so `layoutDataSha256` of a re-render is
unchanged. The other languages have their own golden files beside them.

## The accreditation seal

The Cgcre seal artwork is a mark, not text: it is the same in every language. The running header
(NIE-Cgcre-009 §11.5.2), the ILAC MRA sentence (§11.5.8.1) and the "not covered by the
accreditation" sentence are translated; the standard's designation (ABNT NBR ISO/IEC 17025) and
the body's name stay as written. Open question for the owner: whether Cgcre accepts its
§11.5.8.1 sentence translated on a foreign-language certificate (the norm gives the pt-BR
wording only). The per-body seal (other accreditation bodies) is separate work; its fixed text
goes through the same catalog.

## Code

| What                         | Where                                                                    |
| ---------------------------- | ------------------------------------------------------------------------ |
| Languages, formats, the rule | `packages/shared/src/certificate-language.ts`                            |
| Scoped formatting, lists     | `withFormatLocale`, `formatList` in `packages/shared/src/format.ts`      |
| Certificate text             | `packages/documents/src/certificate/messages/`                           |
| Frozen field                 | `CertificateInput.language` (`packages/certificate-data`)                |
| Freeze at approval           | `freezeCertificateInput` (`packages/jobs-core/src/certificate`)          |
| Layout in a language         | `buildCertificateLayoutData(job, { language })`                          |
| Render                       | `processJob` (`packages/jobs-core/src/certificate-render.ts`)            |
| Columns                      | migration `0147_certificate_language.sql`                                |
| Lab default endpoint         | `GET/PUT /api/certificate-language`                                      |
| Amendment                    | `amendJob` (`apps/api/src/domains/jobs/commands/amend-job.ts`)           |
| Shown on                     | job record and approval screen, customer form, portal, verification page |
