# Certificate languages

A calibration certificate can be issued in **Brazilian Portuguese (pt-BR, the default), English
(en), Canadian French (fr-CA), Spanish (es), Mexican Spanish (es-MX), German (de), the French of
France (fr-FR), Italian (it), Dutch (nl), Polish (pl), European Portuguese (pt-PT), or bilingual
French/English (fr-CA+en, fr-FR+en), German/English (de+en), Italian/English (it+en), Dutch/English
(nl+en), Polish/English (pl+en) and European Portuguese/English (pt-PT+en)**. The certificate is regulated output (ISO/IEC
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

## The bilingual certificates (fr-CA+en, fr-FR+en, de+en, it+en, nl+en, pl+en, pt-PT+en)

Many Canadian labs issue bilingual certificates. `fr-CA+en` ("Français / English (Canada)") is a
certificate language of its own, chosen and frozen like the others. `de+en` ("Deutsch / English",
the DAkkS sample certificate is bilingual), `fr-FR+en` ("Français / English (France)"), `it+en`,
`nl+en`, `pl+en` and `pt-PT+en` use the same layout, the first language on top and English under it, with the first language's number and
date format in both.

- **French first.** Quebec's Charter of the French Language wants French at least as prominent
  as any other language; French first is accepted everywhere in Canada (federal documents and the
  other provinces included), so one order serves every Canadian lab. The language model is a
  (first, second) pair (`certificateLanguageParts`), so an `en+fr-CA` certificate is one more
  entry if a lab outside Quebec asks for English first.
- **Layout.** Every fixed label and sentence prints in French with its English directly under it,
  smaller and grey (`.l2`): field labels, table headers, the title, the statements, the
  declarations, the verification block, the diagram's caption. Section titles and the end mark
  keep one line, the English after a slash ("1. Client / Customer"), so the rule-topped bands do
  not double in height. The running footer reads "Page 1 de 2 / Page 1 of 2".
- **One number format, the first language's (fr-CA).** Decimal comma, narrow space for
  thousands, ISO dates, in the English sentences too ("k = 2,00"): the table and the sentence
  cannot print the same quantity two ways, and ISO 80000-1 accepts the comma in English text.
  What is written in words follows each language: the month of the place and date ("le 26 juin
  2026" / "June 26, 2026") and a list's conjunction ("et" / "and").
- **Page 1.** Doubled labels make the identity page taller. The bilingual rules (in the
  stylesheet only non-pt-BR certificates include) use a slightly smaller body (7.8 pt), a tighter
  second line under each label and tighter rows, and let the closing statements split between
  items. Rendered and checked: a certificate with every block filled keeps the identity page
  through the standards and traceability on page one, the results and statements on page two; a
  short one fits the results on page one.
- The texts the layout data builds (results table titles, the coverage and traceability
  sentences, the amendment line, place and date) are built again in English into
  `data.secondary`; the template takes the fixed labels from both catalogs (`certificateText`,
  `packages/documents/src/certificate/certificate-text.tsx`). On a one-language certificate the
  helper returns the catalog string itself, so no other certificate's bytes change.
- What the lab types prints as typed: a bilingual lab types its method name, item description
  and signatory title in both languages ("Balance de précision / Precision balance").

## Numbers, dates, units

The rounding rules do not depend on the language: U at two significant digits, the value on U's
last digit, k at two decimals, ν(eff) truncated, ∞ above 10⁶ (`@calibra-facil/shared/
measurement-report`, NIT-DICLA-021 A.6.3, ILAC P14 §5). Only the decimal separator and the
date follow the language. The layout builds the certificate inside one synchronous
`withFormatLocale` scope (`packages/shared/src/format.ts`), so every number and date goes through
the same formatters as before, in the certificate's language (`CERTIFICATE_FORMAT_LOCALES`):

| Language | Number    | Date         | Place and date                                                |
| -------- | --------- | ------------ | ------------------------------------------------------------- |
| pt-BR    | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 de junho de 2026`                              |
| en       | `1,013.3` | `2026-06-26` | `Canoas/RS, June 26, 2026`                                    |
| fr-CA    | `1 013,3` | `2026-06-26` | `Canoas/RS, le 26 juin 2026`                                  |
| es       | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 de junio de 2026`                              |
| es-MX    | `1,013.3` | `26/06/2026` | `Canoas/RS, 26 de junio de 2026`                              |
| fr-CA+en | `1 013,3` | `2026-06-26` | `Canoas/RS, le 26 juin 2026` / `Canoas/RS, June 26, 2026`     |
| de       | `1.013,3` | `26.06.2026` | `Canoas/RS, 26. Juni 2026`                                    |
| fr-FR    | `1 013,3` | `26/06/2026` | `Canoas/RS, le 26 juin 2026`                                  |
| de+en    | `1.013,3` | `26.06.2026` | `Canoas/RS, 26. Juni 2026` / `Canoas/RS, June 26, 2026`       |
| fr-FR+en | `1 013,3` | `26/06/2026` | `Canoas/RS, le 26 juin 2026` / `Canoas/RS, June 26, 2026`     |
| it       | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 giugno 2026`                                   |
| nl       | `1.013,3` | `26-06-2026` | `Canoas/RS, 26 juni 2026`                                     |
| pl       | `1 013,3` | `26.06.2026` | `Canoas/RS, 26 czerwca 2026`                                  |
| pt-PT    | `1 013,3` | `26/06/2026` | `Canoas/RS, 26 de junho de 2026`                              |
| it+en    | `1.013,3` | `26/06/2026` | `Canoas/RS, 26 giugno 2026` / `Canoas/RS, June 26, 2026`      |
| nl+en    | `1.013,3` | `26-06-2026` | `Canoas/RS, 26 juni 2026` / `Canoas/RS, June 26, 2026`        |
| pl+en    | `1 013,3` | `26.06.2026` | `Canoas/RS, 26 czerwca 2026` / `Canoas/RS, June 26, 2026`     |
| pt-PT+en | `1 013,3` | `26/06/2026` | `Canoas/RS, 26 de junho de 2026` / `Canoas/RS, June 26, 2026` |

- **en**: decimal point; dates in ISO 8601 (the `en-CA` numeric date) so no reader takes 06/07
  for the wrong month, whatever English-speaking country they are in.
- **fr-CA**: decimal comma, narrow space for thousands, ISO 8601 dates (the Canadian numeric
  date, CAN/CSA-Z234.4); OQLF typography (non-breaking space before `:` and `%`).
- **es**: decimal **comma**. The Spanish VIM and SI brochure of the Centro Español de Metrología
  use it, and so do the national metrology institutes and legal units of Spain, Argentina,
  Chile, Colombia, Peru, Uruguay and most of South America. Mexico, Central America and the
  Caribbean write a point (CLDR's `es-419` follows them), and the RAE's 2010 Ortografía
  recommends the point while accepting the comma.
- **es-MX** ("Español (México)"): the same Spanish text as es, with Mexico's number format
  (decimal point, comma for thousands: `1,013.3`, `k = 2.00`), as Mexico and Central America
  write numbers. Mexican dates are day/month/year, as in es, so only the numbers differ; a golden
  test requires every word of es-MX to equal es.
- Units and symbols are SI and do not change: U, k, ν(eff), ∞, g, °C, hPa, %.
- **The degree sign (layout 1.2.0).** pt-BR certificates printed "ºC" with the masculine ordinal
  indicator (U+00BA). From layout 1.2.0 every certificate prints the degree sign "°C" (U+00B0).
  An input frozen under an earlier layout keeps that layout's typography: the render
  reads the typography from the frozen layout version (`certificateTypographyFor`) and records
  the revision it actually produced (`renderedLayoutVersionFor`: 1.2.0; 1.1.0 for an input
  frozen under 1.1; 1.0.0 for a re-render of a pre-1.1 certificate). The template's other
  look-alikes were checked: "Nº de série" keeps the ordinal indicator (the correct Portuguese
  abbreviation of número); the French catalog's "N° de série", which used the degree sign as a
  superscript o, spells "Numéro de série".
- Lists ("A, B e C", "A, B and C", "A, B et C", "A, B y C", "A e Inés") use `Intl.ListFormat`
  through `formatList`.
- **Time zone**: dates are written in the laboratory's time zone as frozen in the input
  (`job.lab.timeZone`, read through `resolveLabTimeZone`), the same zone in every language: the
  language decides how a date is written, never which day it is.

## How the text is translated on the server

The certificate renders in the worker under Bun, with no Lingui macro transform. We use **typed
dictionaries per language**, not Lingui's runtime:

- `packages/documents/src/certificate/messages/{pt-BR,en,fr-CA,es,de,fr-FR,it,nl,pl,pt-PT}.ts`: one object per
  text language (es-MX reads es; a bilingual certificate reads its two languages),
  keyed by meaning (`coverageStudentDof`, `fieldConditionOnReceipt`, …). pt-BR is the source and
  is exactly what certificates printed before languages existed.
- A translation is typed `Record<CertificateMessageKey, string>`: a missing key does not compile.
  `messages.spec.ts` fails when a language lacks a string, leaves one empty, changes the
  `{placeholders}`, drops a symbol that must stay (k, ν(eff), SI, Cgcre, ABNT NBR ISO/IEC 17025)
  or is a copy of the pt-BR source.
- A translator reviews the four files side by side, each sentence whole: the coverage statement is
  eight complete sentences per language, not fragments glued together. `{probability}` is the
  only noun phrase slotted into a sentence.
- Why not Lingui: the certificate's text is regulated output reviewed as a document, not UI
  strings; its catalog changes only with a layout decision, never on `i18n:extract`; and the
  worker would need compiled catalogs and a per-render activation of the global `i18n` (racy
  across concurrent renders). The UI's own text keeps using Lingui.

The terms come from the official vocabularies: JCGM 200:2012 (VIM) and JCGM 100:2008 (GUM) in
English, their official French versions (Vocabulaire international de métrologie, Guide pour
l'expression de l'incertitude de mesure), the Spanish VIM of the Centro Español de
Metrología, and for the languages of layout 1.6.0 the Italian VIM and GUM (UNI CEI 70099, UNI CEI ENV
13005), the Dutch VIM and GUM (NEN), the Polish VIM and GUM published by the Główny Urząd Miar, and the
Portuguese VIM of the Instituto Português da Qualidade. The glossary is [`docs/i18n-glossary.md`](../i18n-glossary.md#certificate-terms).

What is **not** translated: everything the lab writes (method name, item description, condition
on receipt, deviations, amendment reason, signatory title, remarks) prints as typed; identifiers
(CNPJ, Inmetro, Cgcre, standard names); the Cgcre seal artwork.

## pt-BR is byte-identical

Golden files written from the tree before this change pin the full HTML Gotenberg receives (the
page, the running header and footer) for an amendment under the current rules, a k = 2
unaccredited certificate, the eccentricity diagram and a legacy re-render
(`packages/jobs-core/src/certificate/__golden__/pt-BR`), plus the template with every optional
block (`packages/documents/src/certificate/__golden__/pt-BR`). They still match under the
typography of the inputs frozen before layout 1.2.0: a re-render of a pt-BR certificate keeps the
words and typography of its frozen layout version (what the calculation recorded is printed under
the current rules: see the last section). `__golden__/pt-BR@1.2.0` pins a pt-BR certificate frozen
now, and a test requires it to be the older file with exactly "ºC" replaced by "°C". A pt-BR
certificate's layout data carries no `language` key, so `layoutDataSha256` of a re-render is
unchanged. Rules only other languages use live in a second stylesheet a pt-BR certificate does
not include. The other languages have their own golden files beside them.

## The accreditation seal

The Cgcre seal artwork is a mark, not text: it is the same in every language.

NIE-Cgcre-009 prescribes two sentences in Portuguese: the running header of continuation pages
(§11.5.2) and the ILAC MRA declaration (§11.5.8.1). Whether Cgcre accepts them translated is
unconfirmed, so a Cgcre-accredited certificate in any other language prints each one **in pt-BR,
exactly as the pt-BR certificate does**, then its translation on the next line, in italic and
slightly smaller, marked as a translation ("Translation:", "Traduction :", "Traducción:",
"Übersetzung:", "Traduzione:", "Vertaling:", "Tłumaczenie:"; a bilingual certificate prints its first
language's and the English one). pt-PT follows the same rule: the pt-BR sentence as written, then its
European Portuguese wording, marked "Tradução para português europeu:", since the two wordings differ
("segundo a ... com o número", "ILAC MRA"). A golden test takes both sentences
from the pt-BR golden and requires the same bytes in every language. The "not covered by the
accreditation" sentence, which the norm does not prescribe, is translated only; so are the other
statements. The standard's designation (ABNT NBR ISO/IEC 17025) and the body's name stay as
written.

A laboratory accredited by another body prints a text mark instead of the seal (#416). Cgcre
prescribes none of its text, so the running header ("accredited according to ISO/IEC 17025 by
the accreditation body A2LA, under number 7486.01"), the mark's number label ("Accreditation
No.") and the "not covered by the laboratory's accreditation (A2LA)" sentence are translated
like the rest (`runningHeaderAccreditedBody`, `accreditationMarkNumberLabel`,
`declarationNotCoveredBody`); a bilingual certificate prints the French, then the English. The
body's name and the number print as stored.

## German and French-of-France certificates (layout 1.5.0)

`de`, `de+en`, `fr-FR` and `fr-FR+en` arrived with **layout 1.5.0**. A certificate frozen under an
earlier layout cannot name them: `isCertificateInput` refuses such an input as corrupt
(`certificateLanguageAllowedIn`). Layout 1.5.0 changes nothing else, so an input frozen under 1.4.0
re-renders with the words and rules of 1.4.0, and a pt-BR, en, fr-CA, es, es-MX or fr-CA+en certificate
frozen under 1.5.0 prints what 1.4.0 printed (the 1.3.0 and 1.4.0 goldens still match; only the
version string in the frozen input differs).

- **Text** (`messages/de.ts`, `messages/fr-FR.ts`): German follows the DAkkS and PTB vocabulary
  (Kalibrierschein, Kalibriergegenstand, Auftraggeber, erweiterte Messunsicherheit,
  Erweiterungsfaktor, Überdeckungswahrscheinlichkeit, Rückführung, Justierung, Akkreditierungsumfang)
  and never says Eichung for the calibration: the only "Eichung" is the sentence that says a
  Kalibrierschein does not replace one. The French of France starts from the Canadian text (the VIM
  and GUM terms are the same) with France's typography (the apostrophe ’, a no-break space before
  `:` and `%`), "Page 1 sur 2", "annule et remplace" and "Désignation", and the Cofrac vocabulary
  (portée d’accréditation, "Accréditation n°").
- **Formats**: `de` writes `de-DE` (`1.013,3`, `26.06.2026`); `fr-FR` writes `fr-FR` (`1 013,3`
  with a narrow no-break space, `26/06/2026`).
- **Cgcre's prescribed sentences** print in pt-BR, then "Übersetzung:" or "Traduction :" (and the
  English one on a bilingual certificate), as in every other language.
- **Accreditation marks**: the Cofrac scope line prints on fr-FR certificates as on fr-CA ones (the
  body's rule names the language `fr`); DAkkS prescribes no wording of its own here, so its symbol
  and number print with the generic label ("Akkreditierungs-Nr.").
- **Country defaults** (`packages/shared/src/country/profiles.ts`): Germany and Austria default to
  `de+en`, France to `fr-FR`.
- **Golden files**: `__golden__/<language>@1.5.0/` for each new language and pair (the current
  scenarios and the scope scenarios), `__golden__/intl@1.5.0/` for a DAkkS mark on `de+en` and a
  Cofrac mark on `fr-FR`.
- **Native review**: the German and French wording is listed for a metrologist in the review lists
  of this change before release.

## Italian, Dutch, Polish and European Portuguese certificates (layout 1.6.0)

`it`, `it+en`, `nl`, `nl+en`, `pl`, `pl+en`, `pt-PT` and `pt-PT+en` arrived with **layout 1.6.0**, the
same way the German and French-of-France ones arrived with 1.5.0: an input frozen under an earlier
layout that names one is refused as corrupt (`certificateLanguageAllowedIn`), an input frozen under
1.5.0 re-renders with the words and rules of 1.5.0, and every language 1.5.0 knew prints what 1.5.0 printed
under 1.6.0 (the 1.3.0, 1.4.0 and 1.5.0 goldens still match; only the version string in the frozen
input differs).

- **Text** (`messages/it.ts`, `messages/nl.ts`, `messages/pl.ts`, `messages/pt-PT.ts`), with the
  vocabulary of each country's accreditation body and of its VIM and GUM:
  - Italian (ACCREDIA): certificato di taratura, oggetto della taratura, campione, incertezza estesa,
    incertezza tipo composta, fattore di copertura, probabilità di copertura, gradi di libertà
    effettivi, riferibilità, regolazione, scopo di accreditamento. Never "verificazione" for the
    calibration: the only one is the sentence that says the certificate does not replace the
    verificazione periodica. Never "calibrazione" or "tracciabilità".
  - Dutch (RvA): kalibratiecertificaat, kalibratieobject, opdrachtgever, normaal, uitgebreide
    meetonzekerheid, gecombineerde standaardonzekerheid, dekkingsfactor, dekkingswaarschijnlijkheid,
    effectieve vrijheidsgraden, herleidbaarheid, justering, accreditatiescope. Never "ijking": the
    legal-metrology sentence names the keuring, the act of the Metrologiewet since 2006.
  - Polish (PCA, Główny Urząd Miar): świadectwo wzorcowania, przedmiot wzorcowania, zleceniodawca,
    wzorzec, niepewność rozszerzona, niepewność standardowa złożona (1.7.0; 1.6.0 printed złożona niepewność standardowa), współczynnik rozszerzenia,
    prawdopodobieństwo rozszerzenia, efektywna liczba stopni swobody, spójność pomiarowa, adiustacja,
    zakres akredytacji. Never "kalibracja", "sprawdzenie" or "legalizacja" for the calibration: the
    only "legalizacja" is the sentence that says the certificate does not replace one. The coverage
    sentences put `{probability}` in the dative ("odpowiada prawdopodobieństwu rozszerzenia
    wynoszącemu około 95 %").
  - European Portuguese (IPAC, IPQ): certificado de calibração, incerteza expandida, incerteza-padrão
    combinada, fator de expansão, probabilidade de expansão, rastreabilidade, âmbito da acreditação,
    with Portugal's spelling and words (receção, registo, morada, humidade, ficheiro, controlo,
    "anula e substitui"). pt-PT shares many labels with pt-BR on purpose; `messages.spec.ts` refuses
    the Brazilian words (abrangência, registro, recepção, umidade, endereço, escopo…) and any coverage
    or declaration sentence copied from pt-BR.
- **Formats**: `it-IT` (`1.013,3`, `26/06/2026`), `nl-NL` (`1.013,3`, `26-06-2026`), `pl-PL`
  (`1 013,3` with a no-break space, `26.06.2026`), `pt-PT` (`1 013,3`, `26/06/2026`).
- **Cgcre's prescribed sentences** print in pt-BR, then "Traduzione:", "Vertaling:", "Tłumaczenie:" or
  "Tradução para português europeu:" (and the English one on a bilingual certificate).
- **Accreditation marks**: ACCREDIA, RvA, PCA and IPAC prescribe no wording the certificate prints
  here, so the uploaded symbol prints with its number under the translated label ("Accreditamento
  n.", "Accreditatienr.", "Nr akredytacji", "Acreditação n.º").
- **Country defaults** (`packages/shared/src/country/profiles.ts`): Italy `it+en`, the Netherlands
  `nl+en`, Poland `pl+en`, Portugal `pt-PT+en`, as Germany and Austria default to `de+en`. Belgium
  stays `en` (Dutch and French). With these defaults, a lab in one of those countries that chose `en`
  itself now prints its quotes and receipts in English (`resolveDocumentLanguage` reads an explicit
  choice that differs from the country's default).
- **Golden files**: `__golden__/<language>@1.6.0/` for each new language and pair (the current
  scenarios and the scope scenarios), `__golden__/intl@1.6.0/` for an ACCREDIA mark on `it`, an RvA
  mark on `nl+en`, a PCA mark on `pl` and an IPAC mark on `pt-PT+en`.
- **Native review**: the Italian, Dutch, Polish and European Portuguese wording is listed for a
  metrologist of each country before release.

## One term per language (layout 1.7.0)

Layout 1.7.0 changes no layout: it aligns a few certificate words with the term the same language uses
everywhere else (the app, the instrument types, the method templates and the service-order documents),
so a concept reads the same on the screen and on the certificate.

| Language        | Before (1.6.0 and earlier)        | From 1.7.0                                       | Source                                                                                                                                         |
| --------------- | --------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| es, es-MX       | incertidumbre típica combinada    | incertidumbre estándar combinada                 | CENAM's GUM guide (_Guía para estimar la incertidumbre de la medición_, Schmid and Lazos) and the EMA; the product's Spanish is Latin American |
| es, es-MX       | Capacidad                         | Alcance máximo                                   | OIML R 76 in Spanish and Mexico's NOM-010-SCFI, as the balance's instrument type                                                               |
| pl, pl+en       | złożonej niepewności standardowej | niepewności standardowej złożonej                | the Polish GUM of the Główny Urząd Miar (JCGM 100, 5.1.1: "niepewność standardowa złożona")                                                    |
| fr-CA, fr-CA+en | Capacité                          | Portée maximale                                  | OIML R 76 in French, as fr-FR and the instrument type                                                                                          |
| nl, nl+en       | Capaciteit / Schaalwaarde         | Maximaal weegvermogen / Werkelijke afleeseenheid | Directive 2014/31/EU in Dutch and the Belgian royal decree of 12 April 2016 on non-automatic weighing instruments, as the instrument type      |
| pt-PT, pt-PT+en | Alcance máximo                    | Capacidade máxima                                | Directive 2014/31/EU in Portuguese, as the instrument type                                                                                     |

- **Issued certificates keep their words.** The words depend on the frozen layout version
  (`certificateTextRevisionFor`): an input frozen before 1.7.0 re-renders with the earlier strings
  (`messages/before-layout-1-7.ts`), and its layout data carries `textRevision: "before-1.7"` only in a
  language whose words changed, so the template reads the same catalog. Every other language prints the
  same bytes under 1.7.0, and the 1.3.0, 1.5.0 and 1.6.0 goldens still match.
- **Golden files**: `__golden__/<language>@1.7.0/` for es, es-MX, pl and pl+en (the coverage sentence);
  a test requires each to be the earlier certificate with only the term replaced. The capacity and scale
  interval labels print only when the item has a capacity and a scale interval, which the golden scenarios do not
  carry; `messages.spec.ts` pins them.

## What the calculation recorded, checked before it is stated (every layout)

The coverage statement, the result columns and the provenance line follow what the execution
recorded, not the layout version: the sentence names the probability the method stated or only the
coverage factor it fixed, says "normal distribution" only for ν(eff) = ∞, and has a variant for
more than 100 effective degrees of freedom (`coverageStudentDofAbove`); the results tables carry the
k and ν(eff) columns and a measured-value column (`columnMeasuredValue`) when the method declares
those roles; the provenance names the engine module's SHA-256 (`provenanceModule`,
`provenanceModuleUnverified`).

- **Checked, then frozen.** When a calibration is submitted for review and again at approval, the
  API checks the statement on the recorded numbers (`checkStatedCoverage`,
  `packages/shared/src/decimal/report.ts`; `withStatedCoverage` in `packages/jobs-core`): U is k
  times u_c on every row, and k is the coverage factor of the stated probability at ν(eff) as it
  will be printed. What passes is frozen with the certificate input as `job.statedCoverage` (k and
  ν(eff) text per table and row) and printed as is; the worker needs no engine. What fails is a
  refusal with a gap that names the table, the point, the relation and both numbers.
- **ν(eff) as printed.** The truncated integer where it reproduces k, otherwise the fewest
  decimals (up to four) that do, written in the language's number format (`2,124` in pt-BR, de,
  it, nl, pl and pt-PT, `2.124` in en and es-MX); ∞ and "> 100" as before.
- **Several result tables.** Every table that declares results is printed with its title; the
  coverage sentence is printed once when every table yields the same sentence, otherwise once per
  table, prefixed by the table's title (`coverageStatementForTable`), so tables with different k or
  ν(eff) are never merged.
- **Re-rendering.** A certificate re-renders from its frozen input under the current rules: the
  words, typography, accreditation and mark rules come from the frozen layout version, and the
  coverage sentence, the columns and the provenance from what the calculation recorded and the
  check froze. A re-render is not promised to be byte-identical to a PDF issued under earlier rules,
  and an input frozen before the check existed has no `statedCoverage` and is refused
  (`coverage_unchecked`): the calibration is returned and approved again. The project keeps no
  legacy rendering; the stored PDF and its SHA-256 remain what was issued.

These sentences exist in every certificate language, and the words from before layout 1.7.0
(`messages/before-layout-1-7.ts`) carry them in their earlier terms. No layout version was added for
them, so the goldens of every layout version show them.

## Code

| What                         | Where                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Languages, formats, the rule | `packages/shared/src/certificate-language.ts`                                                   |
| Both languages in the layout | `certificateText` (`packages/documents/src/certificate/certificate-text.tsx`)                   |
| Typography by layout version | `certificateTypographyFor`, `renderedLayoutVersionFor` (`packages/certificate-data`)            |
| Scoped formatting, lists     | `withFormatLocale`, `formatList` in `packages/shared/src/format.ts`                             |
| Certificate text             | `packages/documents/src/certificate/messages/`                                                  |
| Frozen field                 | `CertificateInput.language` (`packages/certificate-data`)                                       |
| Freeze at approval           | `freezeCertificateInput` (`packages/jobs-core/src/certificate`)                                 |
| Layout in a language         | `buildCertificateLayoutData(job, { language })`                                                 |
| Render                       | `processJob` (`packages/jobs-core/src/certificate-render.ts`)                                   |
| Columns                      | migrations `0151`, `0171_certificate_languages_de_fr`, `0198_certificate_languages_it_nl_pl_pt` |
| Lab default endpoint         | `GET/PUT /api/certificate-language`                                                             |
| Amendment                    | `amendJob` (`apps/api/src/domains/jobs/commands/amend-job.ts`)                                  |
| Shown on                     | job record and approval screen, customer form, portal, verification page                        |

## Quotes, service-order documents and labels

The quote, the intake receipt, the delivery receipt, the service-order tag and the calibration label
use the same idea with a wider language list: pt-BR, en, es, es-MX, fr-CA, fr-FR, de, it, nl, pl and
pt-PT (`DOCUMENT_LANGUAGES`, `packages/shared/src/document-language.ts`).

- **Text.** One typed table per text language (`packages/documents/src/service-order/messages/`,
  `ServiceOrderDocumentMessages`, a section per document); es-MX reads es. pt-BR is the source and
  holds exactly the strings the templates printed before, split into the same text nodes, so the
  pt-BR HTML is byte-identical (`service-order-documents.golden.spec.tsx`, goldens under
  `__golden__/pt-BR/` captured before the change; one golden per language and document beside
  them). `messages.spec.ts` checks completeness, the clause-citation guard, no Brazilian body names
  outside pt-BR, European Portuguese words and the French colon. pt-BR keeps printing quantities
  raw (`1.5`), as before; the other languages format them.
- **Language.** The calibration label prints its certificate's language: the frozen
  `certificate_input` language after approval (none = pt-BR), before approval the one
  `resolveCertificateLanguage` would pick. The other documents call `resolveDocumentLanguage`
  (`packages/shared/src/document-language-resolution.ts`) on rows the worker already reads: the
  customer's certificate language (first language of a pair), else the lab's certificate language
  when it differs from both the column default (pt-BR) and the country's default certificate
  language, else the country's UI language from the registry (`uiLocaleTarget` when it is a
  document language, so Mexico gets es-MX). A Brazilian lab with no choices prints pt-BR, as before.
- **Format.** `documentFormatLocale(language, labCountry)`: en-US/en-GB/en-IE/en-CA by the lab's
  country, es-ES in Spain, de-AT in Austria, nl-BE in Belgium; the label uses the certificate's
  `CERTIFICATE_FORMAT_LOCALES`. The render functions (`renderServiceOrderQuoteHtml` and the others in
  `packages/documents/src/service-order/render.ts`) wrap `renderToString` in `withFormatLocale`.
- **Freezing.** No column: these documents are rendered once per issue (each issue inserts its own
  row, quote version or tag) and the PDF is stored under that row's key; nothing re-renders a stored
  document later except a retry of the same job. The intake receipt used to be stored under
  `intake-v1` for every version, so a re-issue overwrote the first PDF; it is now stored under its own
  row's version.
