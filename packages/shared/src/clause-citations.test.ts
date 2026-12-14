import { describe, expect, it } from "vitest";
import { findClauseCitation } from "./clause-citations";

describe("findClauseCitation", () => {
  it.each([
    ["Defina o que fazer com o trabalho não conforme (7.10).", "(7.10)"],
    ["Resultado fora de tolerância (§7.10).", "(§7.10)"],
    ["Impresso no certificado (ISO/IEC 17025 §7.8.2.1n).", "§7.8.2.1"],
    ["Cliente qualificado (ISO/IEC 17025 §7.1) e dentro da validade.", "§7.1"],
    [
      "Qualificação por escopo (ISO/IEC 17025, 6.2): treinamento.",
      "ISO/IEC 17025, 6.2",
    ],
    [
      "Declare a regra do laboratório (ISO/IEC 17025 7.8.6).",
      "ISO/IEC 17025 7.8.6",
    ],
    [
      "Em atendimento à ABNT NBR ISO/IEC 17025, item 7.10, o laboratório",
      "ABNT NBR ISO/IEC 17025, item 7.10",
    ],
    ["Gerenciamento conforme ISO 17025:2017.", "ISO 17025:2017"],
    ["Conforme a ABNT NBR ISO/IEC 17025:2017.", "ABNT NBR ISO/IEC 17025:2017"],
    [
      "A avaliação de impacto (ISO 9001 §7.1.5.2) é feita na página.",
      "§7.1.5.2",
    ],
    [
      "Informe se os clientes foram notificados (IATF 16949 §7.1.5.2.1)",
      "§7.1.5.2.1",
    ],
    ["Registrar NC 7.10", "NC 7.10"],
    ["Notificação 7.10", "Notificação 7.10"],
    ["impacto 7.10 não se aplica", "impacto 7.10"],
    ["Conforme a cláusula 8.7 da norma.", "cláusula 8.7"],
    ["Ver o requisito 6.2.6.", "requisito 6.2.6"],
    ["Aceitação simples (ILAC-G8 4.2.1, sem banda de guarda)", "ILAC-G8 4.2.1"],
    ["Fora da tolerância por menos de U (ILAC-G8 4.2.3).", "ILAC-G8 4.2.3"],
    ["Aceitação simples (ILAC-G8:09/2019 §4.2.1)", "§4.2.1"],
    ["E = I − m_ref · EURAMET cg-18 §7.1", "§7.1"],
    ["cg-04 v3.0 §6 / ISO 376", "cg-04 v3.0 §6"],
    ["EA-4/02 M:2022 §S9.8 (1)", "EA-4/02 M:2022 §S9.8"],
    ["conforme a EA-4/02, 5.3", "EA-4/02, 5.3"],
    ["EURAMET cg-19 v4.1 6.3.4", "EURAMET cg-19 v4.1 6.3.4"],
    ["classe OIML R 111-1, 5.3", "OIML R 111-1, 5.3"],
    ["UKAS LAB 14 ed.8 §4.2.2", "§4.2.2"],
    ["IATF 16949, 7.1.5.2.1", "IATF 16949, 7.1.5.2.1"],
    ["ISO 9001 §8", "ISO 9001 §8"],
  ])("finds the citation in “%s”", (text, citation) => {
    expect(findClauseCitation(text)).toBe(citation);
  });

  it.each([
    "Motor GUM 1.2.0",
    "Versão 4.2.1 do aplicativo",
    "Atualizado para a v7.10.2",
    "Desktop (v4.5.1)",
    "Leitura de 7,5 mm",
    "Massa de (7,5 ± 0,1) g",
    "Resolução (0.5 mm)",
    "Tolerância (7.5 mm)",
    "Valor (5,5)",
    "Faixa de 4.000 a 10.000 kg",
    "(10.000)",
    "Vence em 14.12.2026",
    "Emitido em (10.12.2026)",
    "Data e hora ISO",
    "Use um código ISO 4217, como BRL ou CAD",
    "ISO 8601: 2026-12-14T10:00:00Z",
    "Calibração acreditada ABNT NBR ISO/IEC 17025",
    "Para laboratórios sob a ISO/IEC 17025: a incerteza sai calculada.",
    "Escores calculados conforme a ISO 13528 a partir do relatório.",
    "usa um código próprio (99.04.01), que este sistema ainda não emite",
    "LC 116, subitem 14.01 (revisão, conserto e manutenção)",
    "informe a alíquota efetiva (LC 123, art. 21, § 4º)",
    "NBS 1.2001.82.00 (manutenção e reparação)",
    "às 10:30, 7.10 por cento",
    "k = 2,00 para p = 95,45 %",
    "Aceitação simples (ILAC-G8, sem banda de guarda)",
    "Regra não binária com w = U (ILAC-G8: conforme, não conforme)",
    "Aceitação simples (ILAC-G8:09/2019)",
    "Acreditado por organismo signatário do ILAC MRA (Cgcre/RBC)",
    "Sugestão do motor (ILAC-G24 / NCSL RP-1) aplicada",
    "EURAMET cg-18 v4.0",
    "EURAMET cg-19 v4.1 (12/2025)",
    "cg-04 v3.0 eq. (26)",
    "cg-19 Eq. (5) e Eq. (16)",
    "EA-4/02 M:2022",
    "EA-4/02 M:2022 Apêndice E (eq. E.1 + Tabela E.1)",
    "E = leitura média − valor aplicado (EA-4/02, eq. S9.1)",
    "da classe OIML R 111-1; o padrão 8,0 g/mL",
    "UKAS LAB 14 ed.8 (dez/2025)",
    "ISO 4787 / cg-19 Eq. 5",
    "WMO No. 8 Anexo 4.B",
    "Fator de abrangência k para p = 95,45 %: Tabela G.2 do GUM e motor 1.2.0",
  ])("leaves “%s” alone", (text) => {
    expect(findClauseCitation(text)).toBeNull();
  });
});
