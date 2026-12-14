# Inmetro model approvals (fixtures and first load)

Verbatim copies of public pages and acts of Inmetro's legislation search, class PAM
(Portarias de Aprovação de Modelo). They are official acts (Lei 9.610/1998, art. 8º, IV).

- Source: `http://www.inmetro.gov.br/legislacao/resultado_pesquisa.asp?seq_classe=2&ind_projeto=T&sel_tipo_instrumento_medida=<type>&vPagina=1`
  with `<type>` `1-Balança (Instrumento de Pesagem)` and `104-Medidor de volume de água`.
- Act PDFs: `http://sistema-sil.inmetro.gov.br/pam/PAM<seq_ato, 6 digits>.pdf`.
- Fetched on 2026-11-05, except `balanca-1-2026-12-14.html` (page 1 of the scale list, fetched on
  2026-12-14 to confirm the format still parses). The site sends ISO-8859-1; the pages here are
  already decoded to UTF-8.

## Layout

- `__golden__/pages/<list>-<page>[-<date>].html`: result pages, ten acts each, newest first.
  `<list>` is `balanca`, `indicador`, `hidrometro` or `peso`. The first load reads every page
  here; an act in two pages is read once.
- `__golden__/acts/portaria-<number>-<year>.<reader>.txt`: act PDFs read to text, with pdf.js
  (`pdfjs`) or with `pdftotext -layout` (`layout`). The parser's golden tests read them. A folder
  handed to the first load names an act's text `acts/PAM<seq_ato>.txt` instead, so it attaches to
  its page row.

The `__golden__` directory keeps the files byte for byte, the pages' own HTML comments included.
