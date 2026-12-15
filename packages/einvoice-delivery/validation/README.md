# Official clearance-invoice artefacts (vendored)

The tests of `@calibra-facil/einvoice-delivery` validate the Polish FA(3) invoices and the Mexican
CFDI 4.0 documents against these files, and compare the cadena original the code builds with the
one the SAT stylesheet produces. No runtime code reads them. All files are unmodified copies,
downloaded on 2026-12-15.

| Directory              | What                                                                                                                                                                                                                                                                    | Version                                                              | Source                                                                                                                                                                         | Licence                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ksef-fa3-1-0E/`       | The structured-invoice schema FA(3) (`schemat_FA(3)_v1-0E.xsd`, namespace `http://crd.gov.pl/wzor/2025/06/25/13775/`) and the three base schemas it imports (`bazowe/StrukturyDanych_v10-0E.xsd`, `ElementarneTypyDanych_v10-0E.xsd`, `KodyKrajow_v10-0E.xsd`)          | FA (3), schema version 1-0E, the form KSeF 2.0 takes from 2026-02-01 | The Ministry of Finance's KSeF 2.0 documentation repository, <https://github.com/CIRFMF/ksef-docs> at commit `5e35900ad2a5aff16fd82a6ed63b87a92c15f38a` (`faktury/schemy/FA/`) | MIT, © 2025 Ministerstwo Finansów, `LICENSE.txt`                                                                                                                           |
| `sat-cfdi-4.0/`        | CFDI 4.0 (`cfdv40.xsd`), its data types (`tdCFDI.xsd`) and catalogs (`catCFDI.xsd`, stored gzip-compressed as `catCFDI.xsd.gz` because it is 6 MB), the payment complement 2.0 (`Pagos20.xsd`, `catPagos.xsd`) and the digital tax stamp (`TimbreFiscalDigitalv11.xsd`) | CFDI 4.0, Pagos 2.0, TFD 1.1 as published on 2026-12-15              | <http://www.sat.gob.mx/sitio_internet/cfd/4/cfdv40.xsd> and the URLs each schema imports                                                                                       | Published by the SAT as part of Anexo 20 of the Resolución Miscelánea Fiscal for anyone who issues a CFDI; no licence statement accompanies them (see "Legal check" below) |
| `sat-cfdi-4.0/cadena/` | The cadena-original stylesheet `cadenaoriginal_4_0.xslt`, the 33 stylesheets it includes (utilities and every complement, in the SAT's own directory layout) and `cadenaoriginal_TFD_1_1.xslt`                                                                          | CFDI 4.0                                                             | <http://www.sat.gob.mx/sitio_internet/cfd/4/cadenaoriginal_4_0/cadenaoriginal_4_0.xslt> and each `xsl:include` URL                                                             | Same as above                                                                                                                                                              |

## How the tests use them (no network)

- XML Schema: `xmllint-wasm`. The FA(3) and CFDI schemas import their base schemas by absolute
  URL; the test helper (`src/validation.testing.ts`) replaces each absolute `schemaLocation` with
  the file name, in memory, and loads the base schemas next to it. The CFDI catalog needs about
  1 GB of WebAssembly memory, so the helper raises xmllint's limit.
- Cadena original: SaxonJS 3 HE. Vitest's global setup copies `cadena/` into
  `node_modules/.cache/clearance-validation/`, points the copy's `xsl:include` URLs at the copied
  files, compiles it to a SaxonJS SEF once (cached under the SHA-256 of the stylesheet), and every
  CFDI test checks that the cadena built in TypeScript equals the stylesheet's, character for
  character.
- Certificates and keys in the tests are generated at run time with node-forge (a CSD-shaped
  certificate whose serial is the ASCII of a 20-digit SAT number, its key as an encrypted PKCS#8
  DER `.key`). The SAT's published test CSDs (`EKU9003173C9` and others) are not committed: they
  carry no licence statement.

## Legal check

The SAT files are official administrative texts published for mandatory use; Mexican copyright law
does not protect laws, regulations and administrative texts, but no explicit licence was found.
Confirm before redistributing them outside the repository.

## Updating

Download the new release, replace the directory, update this table and the paths in
`src/validation.testing.ts`, and run `pnpm --filter @calibra-facil/einvoice-delivery test`.
