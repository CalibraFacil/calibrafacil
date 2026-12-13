# Official NFS-e schemas (vendored)

`v1.02/` holds the XSD files of the national NFS-e layout v1.02, unmodified, from the official
package published by the Comitê Gestor da NFS-e:

- Source: `https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/esquemas-xsd-v1.02-20261208.zip`
- Page: `https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual`
- Downloaded: 2026-12-13.
- Left out: `tiposCnc_v1.02.xsd` and `CNC_v1.00.xsd` (the municipal taxpayer register, not used here).

They are used by the tests only (`src/xsd.testing.ts`): every DPS and event request this package
builds is validated against them, and the NFS-e fixtures too. No runtime code reads them.

Licence: the files are part of an official technical regulation of the Brazilian tax
administration, published for implementers; official acts are not protected by copyright in
Brazil (Lei 9.610/1998, art. 8, IV). `xmldsig-core-schema.xsd` is the W3C XML Signature schema
(W3C Software and Document Licence). When a new layout version is published, add a `vX.YZ/`
directory next to this one and keep the old one until its endpoint is switched off.
