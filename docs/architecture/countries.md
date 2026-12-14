# Countries

A laboratory has a country. The country decides which identifiers the laboratory, its units and its
customers enter and how each is checked, the address form, the suggested regional defaults (currency,
time zone, paper, certificate language), which identifiers print on which document, and which
Brazil-only modules are visible. A laboratory with no country behaves exactly like a Brazilian one.

This page covers the registry, the data model, the dual write with the Brazilian columns, the gates
and how to add a country. Lab-facing documentation: `apps/docs/content/docs/plataforma/pais-do-laboratorio.mdx`
and `identificadores-e-enderecos.mdx`. Upgrade notes: `DEPLOYMENT.md`, "From 0.5.x to 0.6.0".

## The registry

`@calibra-facil/shared/country` (`packages/shared/src/country/`) is pure data and pure functions: no
I/O, importable by the web app, the portal, the API, the worker, the local server and the document
templates.

| File                    | Holds                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`              | `SUPPORTED_COUNTRIES` (BR, MX, CA, US, FR, GB, DE, ES, BE, AT, NL, IT, PT, IE, PL), `IDENTIFIER_SCHEME_KEYS`, `COUNTRY_MODULES`, the types                                                                                                                                                                                                                                                |
| `profiles.ts`           | `COUNTRY_PROFILES`: per country, the defaults, the address format, the schemes per party kind (`lab`, `unit`, `customerCompany`, `customerPerson`), the never-collect list, the printing lists (`invoice`, `certificateLab`, `certificateCustomer`), the legal-metrology authorization kind and a `source`; `genericProfile` for any other ISO code (one free `TAX_ID`, no address rules) |
| `identifier-schemes.ts` | `IDENTIFIER_SCHEMES` (local and English name, scope, severities, example, lookup service, source) and the rule per scheme; `checkIdentifier`, `normalizeIdentifier`, `formatIdentifier`, `identifierFromLegacyTaxId`, `detectBrazilianTaxIdScheme`                                                                                                                                        |
| `address-formats.ts`    | `ADDRESS_FORMATS`: the fields and which are required, the postal-code label, pattern and example, the subdivision kind, the locality kind, the city-code flag (BR IBGE) and the autofill provider; `checkPostalCode`, `normalizePostalCode`, `postalAddressFromLegacy`, `legacyAddressFromPostal`, `formatPostalAddressLines`                                                             |
| `subdivisions.ts`       | `SUBDIVISIONS` (ISO 3166-2 codes with a name and a short form), `subdivisionFromBrazilianState`                                                                                                                                                                                                                                                                                           |
| `features.ts`           | `MODULE_COUNTRIES`, `isModuleAvailableInCountry`, `isModuleEnabledForLab`, `hiddenModulesForCountry`                                                                                                                                                                                                                                                                                      |
| `inference.ts`          | `inferLabCountry`, `inferPartyCountry` (used by the data migration)                                                                                                                                                                                                                                                                                                                       |

Labels the user reads (the scheme descriptions, the check notes, the address field labels, the module
names) live in the web app (`apps/web/src/shared/country/*-labels.ts`) as Lingui messages; the
registry keeps the local names (SIREN, USt-IdNr.) that are never translated.

### Identifier checks

`checkIdentifier(scheme, raw)` normalizes the value (uppercase, separators removed, never a number
type: alphanumeric CNPJ, RFC with `Ñ`/`&`, leading zeros), formats it for display and returns one of
four states:

| State              | Meaning                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `valid`            | format and, when the scheme has one, check digit match                                                                     |
| `checksum_warning` | format matches, check digit does not                                                                                       |
| `format_warning`   | the format does not match                                                                                                  |
| `unchecked`        | the scheme has no rule (`FR_RCS`, `US_STATE_PERMIT`, `TAX_ID`, `UNSPECIFIED`) or the EU VAT member state is not researched |

`blocking` is true only when the scheme's `formatSeverity` / `checksumSeverity` for the failure is
`block`. That is the case only where the algorithm is published by the authority, was tested against
worked examples and has no known exception: `BR_CNPJ`, `BR_CPF`, `AT_FN`, `PL_NIP`, `PL_REGON`, `EU_VAT`
for DE, AT and PL, and `ES_NIF` for individuals (DNI, NIE). Everything else warns: HMRC's own
documentation example fails the UK VAT check, the CRA's sample BN fails Luhn, post-2020 Dutch numbers
fail the elfproef, old RFCs may not follow the algorithm, new Belgian numbers start with `1`.

`PartyIdentifiersInputSchema` (`packages/schemas/src/parties.ts`) refuses a blocking check, a
duplicate and more than one primary, so the API enforces what the form shows. The Brazilian legacy
path keeps today's behaviour: a lone CNPJ or CPF with a wrong check digit is sent in the old `cnpj` /
`taxId` field and saved with a warning.

No check calls an external service (the existing Brazilian CNPJ lookup fills address data; it does
not decide the state). `verification` (below) is the place for a future lookup result
(VIES `requestIdentifier`, the Polish white-list confirmation key), behind an interface with a fake.

## Data model

Migration `0159_country_and_identifiers` (expand only; the CHECKs and partial indexes are also in
`packages/db/sql/schema-extras.sql`):

| Table               | New columns                                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organization`      | `country` (ISO 3166-1 alpha-2, nullable), `country_confirmed` (bool), `enabled_modules` (jsonb string array), `postal_code`, `subdivision` (ISO 3166-2, e.g. `BR-SP`), `locality`, `city_code`, `unit_detail` |
| `organization_unit` | `country` (null inherits the laboratory's) and the same address columns                                                                                                                                       |
| `customer`          | `country` (null is unknown, never a guess); `address` jsonb gains `country`, `unit`, `locality`, `cityCode`, `subdivision`, `postalCode`, `addressLanguage`                                                   |
| `supplier`          | `country`                                                                                                                                                                                                     |

`party_identifier` (tenant table, `tenant_isolation` policy for `calibra_app`): `owner_kind`
(`organization` / `unit` / `customer` / `supplier`, with exactly the matching foreign key set),
`scheme`, `value` (normalized), `display`, `issuing_country` (for `EU_VAT` the member state),
`is_primary` (at most one per owner, partial unique index), `validation_state` (the four states),
`verification` jsonb, audit columns. Unique per owner, scheme and value.

`legal_metrology_authorization` (tenant table): `kind` (`BR_PERMISSIONARIA`, `MX_UNIDAD_VERIFICACION`,
`DE_INSTANDSETZER`…), `authority`, `number`, `region` (ISO 3166-2), `instrument_categories`, `unit_id`.
0159 copies `organization.permissionaria_authorization_number` / `_state` into it.

### Dual write

The old columns stay (`cnpj`, `cep`, `neighbourhood`, `state` on the laboratory and units; `tax_id` on
customers and suppliers; `permissionaria_*`). Old clients (an older desktop local server, an ERP
adapter, a self-hoster's script) read and write them, so every API writer keeps both shapes in step:

- New-shape input wins; old-shape input still works and `syncLegacyIdentifier` updates the
  identifier rows from it.
- `organization.cnpj` and `organization_unit.cnpj` hold the `BR_CNPJ` identifier's normalized value
  or null, never another scheme (legacy code prints that column as "CNPJ"). `customer.tax_id` and
  `supplier.tax_id` hold the primary identifier's display value, whatever the scheme, so search and
  the desktop mirror keep working.
- Address: postal keys in also write `cep` (= `postalCode`), `neighbourhood` (= `locality`) and
  `state` (= the subdivision's short form); legacy keys in also write the postal keys (the
  subdivision only when the country is BR or null and the state is a UF).
- `permissionaria_*` and the `BR_PERMISSIONARIA` row are written together.

API helpers: `apps/api/src/lib/party-identifiers.ts` (`listPartyIdentifiers`,
`replacePartyIdentifiers`, `syncLegacyIdentifier`, `legacyCnpjFromIdentifiers`,
`legacyTaxIdFromIdentifiers`, `readLabCnpj`). Finance (NFS-e, Conta Azul, Omie) reads the CNPJ and CPF
through them.

Dropping the old columns is a later contract step, once the desktop minimum version reads the new
shape; until then they cost little.

### Data migration

`packages/db/src/data-migrations/` holds TypeScript steps that need the application's own code (the
CNPJ check digits use the same `ASCII − 48`, mod 11 code as the app). `runDataMigrations` runs each
once, in one transaction, and records it in `drizzle.__calibra_data_migrations` with a summary; every
write only fills an empty value, so a second run changes nothing. `init` runs it after the SQL
migrations, `db:bootstrap` does on an existing database, and `pnpm --dir packages/db db:data-migrate`
runs it alone.

`country_and_identifiers`:

- Laboratory (`type <> 'CLIENT'`, no country yet): `inferLabCountry`. Confirmed only with a valid CNPJ,
  `BRL` and a Brazilian time zone. Otherwise the currency and time zone pick the country (`CAD` +
  `America/Toronto` is `CA`; `EUR` needs the time zone), falling back to `BR`, with
  `country_confirmed = false`: the web app asks an administrator to confirm.
- Customers and suppliers: `inferPartyCountry` gives `BR` only for a valid CNPJ or CPF or a
  Brazilian-format CEP; otherwise null.
- Identifiers: laboratory and unit `cnpj` become `BR_CNPJ` rows; `tax_id` becomes `BR_CNPJ` or `BR_CPF`
  by its shape (never CPF tried on a CNPJ or the reverse) or `UNSPECIFIED`, `unchecked`.
- Addresses: `cep` → `postalCode`, `neighbourhood` → `locality`, a UF → `subdivision` (`BR-SP`).

## Gates

- **Country lock.** `PATCH /api/organization/profile` refuses a country change with `409
country_locked` once the laboratory has an issued certificate snapshot or an issued billing
  document. The profile answers `countryLocked` so the form shows the field read-only. Issued
  documents keep the data they were issued with.
- **Modules.** `COUNTRY_MODULES` (`nfse`, `icpBrasil`, `inmetro`, `brazilianErp`) are available in BR
  only. `isModuleEnabledForLab` is true when the module is available in the laboratory's country or
  the laboratory listed it in `enabled_modules` (Settings → Modules). A hidden module disappears from
  navigation, the command palette and settings search (the setup checklist words its signing step
  without ICP-Brasil); its routes render
  `CountryModuleGate` ("not on for this laboratory"); its data is kept.
- **Confirmation.** `country_confirmed = false` opens the confirmation dialog for owners and
  administrators in the web app (not on the desktop). Onboarding, `create-lab --country` and the
  dialog set it to true.

## Documents

Issued documents freeze identity. The certificate input (`docs/architecture/certificate-input.md`)
gains optional `country`, `address` and `identifiers` for the laboratory, the calibrating body and
the customer; frozen JSON is never rewritten, and an input without them renders from the legacy
fields.

`packages/certificate-data/src/party-identity.ts` decides what prints:

- A Brazilian laboratory (or one with no country) prints as before: the CNPJ, and the customer's
  `tax_id`, labelled by its scheme only when it is not a CNPJ or CPF (`USt-IdNr.`).
- Any other laboratory prints, on the certificate, the identifiers in its profile's
  `certificateLab` / `certificateCustomer` lists (today Belgium's enterprise number for the
  laboratory, Mexico's RFC for the customer), and on business documents (service order, out-of-tolerance
  notice) the `invoice` list, each under its local label (`identifierLabel`; for `EU_VAT` the member
  state's own name).
- A unit with its own primary identifier is the calibrating body, with its own address.

## Adding a country

1. Add the code to `SUPPORTED_COUNTRIES` (`types.ts`).
2. Add its entry to `COUNTRY_PROFILES` (`profiles.ts`) with a `source`, to `ADDRESS_FORMATS`
   (`address-formats.ts`) and, when the address asks for a region, to `SUBDIVISIONS`.
3. For each new identifier scheme: a key in `IDENTIFIER_SCHEME_KEYS`, metadata in
   `IDENTIFIER_SCHEMES` and a rule in `SCHEME_RULES` (`identifier-schemes.ts`). Make a check `block`
   only with an official algorithm, worked examples that pass and no known exception; otherwise
   `warn`. For a new EU member state, add its rule to `EU_VAT_STATE_RULES` and its local VAT name to
   `EU_VAT_LOCAL_NAMES` in `party-identity.ts` and in `apps/web/src/shared/country/identifiers-model.ts`.
4. In the web app: the scheme description and any check note in `identifier-labels.ts`, address
   labels in `address-labels.ts`, the country option in `country-options.ts`; extract and translate
   the messages (`docs/architecture/i18n.md`).
5. If a module is available there, add the country to `MODULE_COUNTRIES` (`features.ts`).
6. Tests: `packages/shared/src/country/*.test.ts` (every supported country has a sourced profile,
   referenced schemes exist, printed schemes are collected), plus worked examples for each new rule
   in `identifier-schemes.test.ts` and `address-formats.test.ts`.
7. Lab docs: the tables in `identificadores-e-enderecos(.en).mdx`.

No migration is needed: schemes and countries are data, and the database only checks their shape
(`^[A-Z][A-Z0-9_]*$`, `^[A-Z]{2}$`).

## Sources

The registry's rules come from the official sources below, read on 2026-12-14. Where only a secondary
source was found, the rule warns instead of blocking.

### Identifier schemes

| Scheme                           | Official source                                                                                                                                                                                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BR_CNPJ`                        | Receita Federal, "CNPJ alfanumérico" questions and answers and the announcement that the CNPJ has letters and numbers from July 2026                                                                                                                 |
| `BR_CPF`                         | Receita Federal check-digit rule (mod 11, two digits)                                                                                                                                                                                                |
| `MX_RFC`                         | SAT, RFC validation guide and Anexo 20 (guía de llenado de los CFDI), which also defines the generic RFCs `XAXX010101000` and `XEXX010101000`                                                                                                        |
| `CA_BN`, `CA_GST_HST`            | Canada Revenue Agency, "Business number" and program accounts (RC4022) and "Confirming a GST/HST account number"                                                                                                                                     |
| `CA_QST`                         | Revenu Québec, "Preparing invoices" and the QST registration-number validation service                                                                                                                                                               |
| `CA_NEQ`                         | Registraire des entreprises du Québec                                                                                                                                                                                                                |
| `US_EIN`                         | IRS, "Employer ID Numbers" and Publication 1635                                                                                                                                                                                                      |
| `US_UEI`                         | SAM.gov (System for Award Management)                                                                                                                                                                                                                |
| `FR_SIREN`, `FR_SIRET`, `FR_RCS` | INSEE Sirene register and the public API "Recherche d'entreprises" (recherche-entreprises.api.gouv.fr)                                                                                                                                               |
| `EU_VAT`                         | European Commission VIES (and its REST API); per member state: BZSt (DE), USP (AT), FOD Economie KBO (BE), KvK and Belastingdienst (NL), Revenue (IE), Agenzia delle Entrate (IT), AEAT (ES), Autoridade Tributária (PT), Ministerstwo Finansów (PL) |
| `GB_VAT`                         | HMRC, VAT Notice 700 and the "Check a UK VAT number" API v2.0                                                                                                                                                                                        |
| `GB_CRN`                         | Companies House public data API and URI guide                                                                                                                                                                                                        |
| `DE_STNR`                        | ELSTER interface specification for checking the Steuernummer                                                                                                                                                                                         |
| `DE_HR`                          | Gemeinsames Registerportal der Länder (handelsregister.de)                                                                                                                                                                                           |
| `DE_WIDNR`                       | Bundeszentralamt für Steuern (BZSt), Wirtschafts-Identifikationsnummer                                                                                                                                                                               |
| `AT_FN`                          | Österreichisches Firmenbuch (Justiz)                                                                                                                                                                                                                 |
| `BE_KBO`                         | FOD Economie, Kruispuntbank van Ondernemingen / Banque-Carrefour des Entreprises public search                                                                                                                                                       |
| `NL_KVK`, `NL_RSIN`              | Kamer van Koophandel (KvK), its Zoeken and Basisprofiel APIs and its VAT-number guidance                                                                                                                                                             |
| `IE_CRO`                         | Companies Registration Office (cro.ie)                                                                                                                                                                                                               |
| `ES_NIF`                         | Agencia Tributaria (AEAT), NIF composition (modelo 036 annex) and its technical note on the NIF/NIE algorithm                                                                                                                                        |
| `PT_NIF`                         | Autoridade Tributária e Aduaneira; NIPC through VIES                                                                                                                                                                                                 |
| `IT_PIVA`, `IT_CF`               | Agenzia delle Entrate                                                                                                                                                                                                                                |
| `IT_REA`                         | Registro Imprese (registroimprese.it)                                                                                                                                                                                                                |
| `PL_NIP`                         | Ministerstwo Finansów, VAT taxpayer white list (Wykaz podatników VAT) and its API                                                                                                                                                                    |
| `PL_REGON`                       | Główny Urząd Statystyczny, BIR1 REGON API                                                                                                                                                                                                            |
| `PL_KRS`                         | Krajowy Rejestr Sądowy open API (Ministerstwo Sprawiedliwości)                                                                                                                                                                                       |

The never-collect list follows the same authorities' guidance on personal numbers (NIR, Steuer-ID,
BSN and ob-nummer, Belgian national register number, PESEL, National Insurance number, PPS, SSN, SIN).

### Address formats

| Country | Official source                                                                                      |
| ------- | ---------------------------------------------------------------------------------------------------- |
| BR      | Correios (CEP) and IBGE (7-digit municipality code); autofill through ViaCEP / BrasilAPI             |
| MX      | Correos de México (SEPOMEX) postal codes; SAT Anexo 20 for the fiscal postal code                    |
| CA      | Canada Post addressing guidelines (the postal-code pattern is from secondary summaries, so it warns) |
| US      | USPS Publication 28, Postal Addressing Standards (and Appendix B, state abbreviations)               |
| FR      | La Poste, vade-mecum and SP8855 volume 2 on addressing                                               |
| GB      | Royal Mail addressing and the BS 7666 postcode formats                                               |
| DE      | Deutsche Post addressing (PLZ); no free official address API exists                                  |
| ES      | Correos postal codes; INE province codes                                                             |
| BE      | bpost, Masspost addressing and the Belgian address template                                          |
| AT      | Österreichische Post (PLZ)                                                                           |
| NL      | PDOK Locatieserver and PostNL postcodes                                                              |
| IT      | Poste Italiane (CAP) and ISTAT province codes                                                        |
| PT      | CTT Correios de Portugal (código postal)                                                             |
| IE      | Eircode address database product guide                                                               |
| PL      | Poczta Polska, system pocztowych numerów adresowych (PNA)                                            |

Subdivisions follow ISO 3166-2.
