import { uiText } from "./ui-text.js";

export type PartlyOutsideRule = "withhold_mark" | "mark_and_identify";

export type RuleConfidence = "verified" | "secondary" | "fallback";

export type RuleSource = {
  document: string;
  clause?: string;
  url?: string;
};

export type VerbatimText = {
  text: string;
  language: string;
};

export type AccreditationBodyRules = {
  basis: "body" | "ilac_fallback";
  confidence: RuleConfidence;
  partlyOutside: PartlyOutsideRule;
  insideStatement: VerbatimText | null;
  outsideResultLegend: VerbatimText | null;
  partlyOutsideDisclaimer: VerbatimText | null;
  reviewNote: string | null;
  sources: readonly RuleSource[];
};

const ILAC_P8: RuleSource = {
  document: "ILAC-P8:11/2023",
  url: "https://ilac.org/publications-and-resources/ilac-policy-series/",
};

const ILAC_P14: RuleSource = {
  document: "ILAC-P14:09/2020",
  clause: "5",
  url: "https://ilac.org/publications-and-resources/ilac-policy-series/",
};

export const ILAC_FALLBACK_RULES: AccreditationBodyRules = {
  basis: "ilac_fallback",
  confidence: "fallback",
  partlyOutside: "withhold_mark",
  insideStatement: null,
  outsideResultLegend: null,
  partlyOutsideDisclaimer: null,
  reviewNote: null,
  sources: [ILAC_P8, ILAC_P14],
};

export const ACCREDITATION_BODY_RULES: Readonly<
  Record<string, AccreditationBodyRules>
> = {
  cgcre: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "withhold_mark",
    insideStatement: {
      text: "Laboratório de Calibração acreditado pela Cgcre de acordo com a ABNT NBR ISO/IEC 17025, sob o número {number}",
      language: "pt-BR",
    },
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: uiText(
      "Com a Cgcre, um certificado com o símbolo só pode conter resultados dentro do escopo. Para emitir os pontos dentro do escopo com o símbolo, separe-os em outra calibração.",
    ),
    sources: [
      {
        document: "NIE-CGCRE-009 rev. 27 (jul/2024)",
        clause: "11.5.2 c, 11.5.3, 11.5.7",
        url: "https://www.gov.br/cdtn/pt-br/centrais-de-conteudo/documentos-cgcre-abnt-nbr-iso-iec-17025/nie-cgcre-9",
      },
      {
        document: "NIT-DICLA-021 rev. 10 (jul/2020)",
        clause: "A.6.5",
      },
    ],
  },
  ukas: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "mark_and_identify",
    insideStatement: {
      text: "{lab}, a UKAS accredited calibration laboratory No. {number}",
      language: "en",
    },
    outsideResultLegend: { text: "Not UKAS Accredited", language: "en" },
    partlyOutsideDisclaimer: {
      text: "Calibrations marked ‘Not UKAS Accredited’ in this Certificate have been included for completeness",
      language: "en",
    },
    reviewNote: uiText(
      "A UKAS só aceita resultados fora do escopo num certificado acreditado como exceção: quando são uma parte muito pequena da calibração e as funções principais do instrumento estão dentro do escopo.",
    ),
    sources: [
      {
        document: "UKAS GEN 6 Edition 2 (December 2022)",
        clause: "3.2, 3.4, 5.2",
        url: "https://www.ukas.com/wp-content/uploads/2021/11/GEN-6-Reference-to-accreditation-and-MLA-signatory-status.pdf",
      },
    ],
  },
  cofrac: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "mark_and_identify",
    insideStatement: {
      text: "Accréditation Cofrac Étalonnage, n°{number}, liste des sites et portée disponibles sous www.cofrac.fr",
      language: "fr",
    },
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "Cofrac GEN REF 11 rév. 11 (2026-02-01)",
        clause: "7.1.2, 7.2.2",
        url: "https://tools.cofrac.fr/documentation/GEN-REF-11",
      },
      {
        document: "Cofrac LAB REF 02 rév. 15",
        clause: "7.8.4",
        url: "https://tools.cofrac.fr/documentation/LAB-REF-02",
      },
    ],
  },
  inab: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "mark_and_identify",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "INAB R1 Issue 28 (May 2025)",
        clause: "3.8, 3.9",
        url: "https://www.inab.ie/media/qtecyw40/inab-regulations-copy-3.pdf",
      },
    ],
  },
  rva: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "mark_and_identify",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "RvA ASR106-NL v1.0 (2025-09-15)",
        clause: "Annex D",
        url: "https://www.rva.nl/wp-content/uploads/2025/08/ASR106-NL-Accreditatie-van-kalibratielaboratoria-EN-ISO_IEC-17025.pdf",
      },
    ],
  },
  aa: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "mark_and_identify",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "Akkreditierung Austria Leitfaden L04 (2022-01-19)",
        url: "https://www.bmwet.gv.at/dam/jcr:3d249a95-4d46-4dbb-a781-bc4073d03683/Leitfaden%20L04_Akkreditierungszeichen%20und%20schriftliche%20Verweise%20auf%20Akkreditierung_20220119.pdf",
      },
    ],
  },
  enac: {
    basis: "body",
    confidence: "secondary",
    partlyOutside: "withhold_mark",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "ENAC CEA-ENAC-01",
        url: "https://www.enac.es/documents/7020/88f9773a-6214-45ef-9618-3b7efc549699",
      },
    ],
  },
  ipac: {
    basis: "body",
    confidence: "secondary",
    partlyOutside: "withhold_mark",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [{ document: "IPAC DRC002, OGC001" }],
  },
  accredia: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "withhold_mark",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    reviewNote: null,
    sources: [
      {
        document: "ACCREDIA RG-09 rev. 13 (2025-12-03)",
        clause: "6.5.3.1",
        url: "https://www.accredia.it/wp-content/uploads/2025/12/RG-09-rev13.pdf",
      },
    ],
  },
};

export function accreditationBodyRules(
  bodyCode: string | null | undefined,
): AccreditationBodyRules {
  const code = bodyCode === undefined ? "cgcre" : bodyCode;
  const known = Object.entries(ACCREDITATION_BODY_RULES).find(
    ([key]) => key === code,
  );
  return known?.[1] ?? ILAC_FALLBACK_RULES;
}

export function fillBodyStatement(
  template: string,
  values: { number: string; lab: string },
): string {
  return template
    .replaceAll("{number}", values.number)
    .replaceAll("{lab}", values.lab);
}
