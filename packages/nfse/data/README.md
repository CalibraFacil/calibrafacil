# Reference data (vendored)

`municipalities.json`: the 5,570 Brazilian municipalities as `[IBGE code, UF, name]`, from the
official domain table of the national NFS-e layout (sheet `TAB.MUN_IBGE` of
`ANEXO_A-MUNICIPIO_IBGE-PAISES_ISO2-SNNFSe-v1.00`):

- Source: `https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-a-municipio-ibge-paises-iso2-snnfse-v1.00-20251210.xlsx`
- Downloaded: 2026-12-13. The UF is read off the first two digits of the code.

It is what the national system validates `cLocEmi`, `cLocPrestacao` and `cMun` against (rules
E0130 and its siblings), so a code that is not here is refused before anything is sent.
