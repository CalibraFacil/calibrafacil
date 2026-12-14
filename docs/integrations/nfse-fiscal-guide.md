# NFS-e: the fiscal guide and what the code takes from it

The owner asked for the open fiscal questions to be researched from primary sources instead of
being left to each laboratory's accountant. The answers, with their legal basis, what varies by
municipality and a confidence level, are a page of the user docs, in Portuguese and English:

- `apps/docs/content/docs/financeiro/nfse-guia-fiscal.mdx`
- `apps/docs/content/docs/financeiro/nfse-guia-fiscal.en.mdx`

That page is the single text. It says it is not tax advice and lists what each laboratory still
confirms with its accountant and its city hall. This note records what the product does because of
it, so that a change in the guide is followed by a change here.

| Question                                | Answer the guide gives                                                                                                         | What the product does                                                                                                                                                                |
| :-------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Code for calibration and its neighbours | 17.09 (`170901`) for calibration and testing, 14.01 (`140101`) for maintenance, 14.02, 8.02; rental has no ISS (code `990401`) | Suggestions in the service fiscal-code window (`code-suggestions.ts`), each explained in plain words. A click fills the form; nothing is preselected or saved. Rental is not issued. |
| ISS withheld by the customer            | Only in the laboratory's own municipality and under its law; Simples: the effective rate of the month before, on the note      | `retention_outside_incidence` stops the draft for the four codes when the customer is elsewhere; the rate field says which rate and that it changes every month.                     |
| Parts and materials                     | Parts of a 14.01 job are goods (ICMS, NF-e); supplies used up in a calibration are part of the price                           | A billing document with a material line is not issued; the message of `material_lines` says where the parts go.                                                                      |
| Discount                                | The document discount is unconditional and reduces the base; a discount that depends on payment is conditional                 | The review screen says so when the draft carries a discount; negative lines are refused.                                                                                             |
| Place of an on-site service             | The laboratory's municipality; the note states where the service was rendered and the national system computes the incidence   | The question "where was the service rendered" explains it; nothing is computed here.                                                                                                 |
| Cancellation                            | Each municipality's parameters, 730 days by default                                                                            | The cancel dialog shows the national system's answer; nothing is decided here.                                                                                                       |
| Gaps in the DPS numbering               | Not a problem: only uniqueness is checked                                                                                      | The numbering field says so; a number is never reused.                                                                                                                               |
| IBS and CBS from 2027                   | Every Simples note with competence from 2027-01-01 declares the group; the laboratory states the classification only           | Each suggestion carries `ibsCbs` (Simples activity, `cIndOp` at the lab and on site, CST, `cClassTrib`) with its own source line; the regime is a unit setting.                      |

The code values in `code-suggestions.ts` and `PROVIDER_INCIDENCE_TAX_CODES` were read off the
official tables on 14 December 2026: Anexo B (national service list and NBS), Anexo VIII
(correlation of service item, NBS and Simples activity) and the incidence sheet of Anexo I, all
under `gov.br/nfse`. When a new version of those tables is published, check the six suggestions
and the four codes against it. The IBS/CBS values of each suggestion come from Anexo VIII v1.02.00
(26 October 2026): activity 9 and `cIndOp` 050101/050102 for 17.09, activity 7 and 050101/050102
for 14.01 and 14.02, activity 7 and 030101/030102 for 8.02, class 000001 (CST 000) for all; their
tooltips cite that table, and the regime field cites Anexo VI of NT 009.

## Legal references on the screens

Visible copy says what to do in plain words and cites no article, clause or rule number. Where the
legal basis helps (the approximate-tax percentage, the rate withheld from a Simples Nacional
company, where the ISS is due, the item of the service list behind each suggestion) it is a tooltip
(`legal-reference-hint.tsx`), and only for a reference whose number and wording were checked
against the official text. `apps/web/src/features/settings/nfse/legal-references.ts` is the one
module that holds them: the citation shown, the official wording, the source URL and the date it
was checked. A reference that could not be opened at its official source is not cited (the binding
precedent on the rental of movable goods, on 14 December 2026). The module is meant to move to the
central reference registry when that exists.
