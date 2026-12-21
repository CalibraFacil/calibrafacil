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
  onlyWhenIssuedIn?: string;
};

export type AccreditationBodyRules = {
  basis: "body" | "mra_fallback";
  confidence: RuleConfidence;
  partlyOutside: PartlyOutsideRule;
  insideStatement: VerbatimText | null;
  outsideResultLegend: VerbatimText | null;
  partlyOutsideDisclaimer: VerbatimText | null;
  statesUncertaintyEvaluationGuide: boolean;
  reviewNote: string | null;
  sources: readonly RuleSource[];
};

const MRA_SYMBOL_RULES: RuleSource = {
  document: "ILAC-P8:11/2023; Global ACI-MRA-006 v1.0",
  clause: "P8 7.1, 7.2; MRA-006 9.8",
  url: "https://sys.global-aci.org/uploads/documents/MRA-006_Use_of_the_MRA_Mark_and_Claims_of_Accreditation_Status_v1_0.pdf",
};

const MRA_UNCERTAINTY_POLICY: RuleSource = {
  document: "ILAC-P14:09/2020; Global ACI-TECH-1-009 (M) v1.0",
  clause: "5.5",
  url: "https://sys.global-aci.org/uploads/documents/TECH-1-009(M)_Policy_for_Measurement_Uncertainty_in_Calibration_v1_01.pdf",
};

const EA_3_01: RuleSource = {
  document: "EA-3/01 M:2025",
  clause: "8.3.1",
};

export const MRA_FALLBACK_RULES: AccreditationBodyRules = {
  basis: "mra_fallback",
  confidence: "fallback",
  partlyOutside: "withhold_mark",
  insideStatement: null,
  outsideResultLegend: null,
  partlyOutsideDisclaimer: null,
  statesUncertaintyEvaluationGuide: false,
  reviewNote: null,
  sources: [MRA_SYMBOL_RULES, MRA_UNCERTAINTY_POLICY],
};

const MARK_AND_IDENTIFY: Omit<AccreditationBodyRules, "sources"> = {
  basis: "body",
  confidence: "verified",
  partlyOutside: "mark_and_identify",
  insideStatement: null,
  outsideResultLegend: null,
  partlyOutsideDisclaimer: null,
  statesUncertaintyEvaluationGuide: false,
  reviewNote: null,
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
    statesUncertaintyEvaluationGuide: true,
    reviewNote: uiText(
      "Com a Cgcre, um certificado com o símbolo só pode conter resultados dentro do escopo. Para emitir com o símbolo os pontos que estão dentro do escopo, registre-os numa calibração separada.",
    ),
    sources: [
      {
        document: "NIE-CGCRE-009 rev. 27 (jul/2024)",
        clause: "11.5.2 c, 11.5.3, 11.5.7",
        url: "https://www.gov.br/cdtn/pt-br/centrais-de-conteudo/documentos-cgcre-abnt-nbr-iso-iec-17025/nie-cgcre-9",
      },
      { document: "NIT-DICLA-021 rev. 10 (jul/2020)", clause: "A.6.2, A.6.5" },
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
    outsideResultLegend: { text: "* Not UKAS Accredited", language: "en" },
    partlyOutsideDisclaimer: {
      text: "Calibrations marked ‘Not UKAS Accredited’ in this Certificate have been included for completeness",
      language: "en",
    },
    statesUncertaintyEvaluationGuide: false,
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
    ...MARK_AND_IDENTIFY,
    insideStatement: {
      text: "Accréditation Cofrac Étalonnage, n°{number}, liste des sites et portée disponibles sous www.cofrac.fr",
      language: "fr",
      onlyWhenIssuedIn: "fr",
    },
    sources: [
      {
        document: "Cofrac GEN REF 11 rév. 11 (2026-02-01)",
        clause: "7.1.2, 7.2.2",
        url: "https://tools.cofrac.fr/documentation/GEN-REF-11",
      },
    ],
  },
  enac: {
    ...MARK_AND_IDENTIFY,
    insideStatement: {
      text: "Laboratorio de calibración acreditado por ENAC con acreditación Nº {number}",
      language: "es",
      onlyWhenIssuedIn: "es",
    },
    outsideResultLegend: {
      text: "Las calibraciones marcadas con * no están amparadas por la acreditación de ENAC",
      language: "es",
      onlyWhenIssuedIn: "es",
    },
    sources: [
      {
        document: "ENAC CEA-ENAC-01 rev. 33 (diciembre 2026)",
        clause: "9.1 a), 10.2",
        url: "https://www.enac.es/documents/7020/88f9773a-6214-45ef-9618-3b7efc549699",
      },
    ],
  },
  nvlap: {
    ...MARK_AND_IDENTIFY,
    partlyOutsideDisclaimer: {
      text: "This report contains data that are not covered by the NVLAP accreditation.",
      language: "en",
    },
    sources: [
      {
        document: "NIST Handbook 150:2020 Update 1",
        clause: "Annex A.5.1, A.5.2",
        url: "https://nvlpubs.nist.gov/nistpubs/hb/2020/NIST.HB.150-2020-upd1.pdf",
      },
    ],
  },
  a2la: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "A2LA R105 (2025-02-24)",
        clause: "1.7.4",
        url: "https://a2la.qualtraxcloud.com/ShowDocument.aspx?ID=5577",
      },
    ],
  },
  anab: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "ANAB PR 1018 (2026-09-08)",
        clause: "6.1",
        url: "https://anab.qualtraxcloud.com/showdocument.aspx?ID=12436",
      },
    ],
  },
  ias: {
    ...MARK_AND_IDENTIFY,
    sources: [{ document: "IAS CL/014", clause: "4.1.4" }],
  },
  dakks: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "DAkkS R-17011 rev. 1.1 (2025-02-25)",
        clause: "4.3.1",
        url: "https://www.dakks.de/files/Dokumentensuche/Dateien/R-17011.pdf",
      },
      EA_3_01,
    ],
  },
  inab: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "INAB R1 Issue 28 (May 2025)",
        clause: "3.8, 3.9",
        url: "https://www.inab.ie/media/qtecyw40/inab-regulations-copy-3.pdf",
      },
    ],
  },
  rva: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "RvA ASR106-NL v1.0 (2025-09-15)",
        clause: "Annex D",
        url: "https://www.rva.nl/wp-content/uploads/2025/08/ASR106-NL-Accreditatie-van-kalibratielaboratoria-EN-ISO_IEC-17025.pdf",
      },
    ],
  },
  aa: {
    ...MARK_AND_IDENTIFY,
    sources: [
      {
        document: "Akkreditierung Austria Leitfaden L04 (2022-01-19)",
        url: "https://www.bmwet.gv.at/dam/jcr:3d249a95-4d46-4dbb-a781-bc4073d03683/Leitfaden%20L04_Akkreditierungszeichen%20und%20schriftliche%20Verweise%20auf%20Akkreditierung_20220119.pdf",
      },
    ],
  },
  accredia: {
    basis: "body",
    confidence: "verified",
    partlyOutside: "withhold_mark",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    statesUncertaintyEvaluationGuide: false,
    reviewNote: uiText(
      "Com a ACCREDIA, um certificado de calibração acreditado não pode trazer pontos fora da tabela de acreditação. Registre os pontos fora do escopo numa calibração separada.",
    ),
    sources: [
      {
        document: "ACCREDIA RT-25 rev. 09 (2025-12-03)",
        clause: "7.8.1.1",
        url: "https://www.accredia.it/wp-content/uploads/2025/12/RT-25_rev.09.pdf",
      },
      {
        document: "ACCREDIA RG-09 rev. 13 (2025-12-03)",
        clause: "6.5.3.1",
        url: "https://www.accredia.it/wp-content/uploads/2025/12/RG-09-rev13.pdf",
      },
    ],
  },
  ema: {
    basis: "body",
    confidence: "secondary",
    partlyOutside: "withhold_mark",
    insideStatement: null,
    outsideResultLegend: null,
    partlyOutsideDisclaimer: null,
    statesUncertaintyEvaluationGuide: false,
    reviewNote: uiText(
      "Com a ema, um informe de calibração acreditado só pode conter calibrações dentro das grandezas, faixas e incertezas acreditadas.",
    ),
    sources: [
      {
        document: "ema MP-FE005-13 (2018)",
        clause: "7.8.1",
        url: "https://www.ema.org.mx/descargas_portalV2/alertas/2018/MP-FE005_Criterios_de_aplicacion-ISO-IEC-17025.pdf",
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
    statesUncertaintyEvaluationGuide: false,
    reviewNote: null,
    sources: [{ document: "IPAC DRC002, OGC001" }],
  },
};

export function accreditationBodyRules(
  bodyCode: string | null | undefined,
): AccreditationBodyRules {
  const code = bodyCode === undefined ? "cgcre" : bodyCode;
  const known = Object.entries(ACCREDITATION_BODY_RULES).find(
    ([key]) => key === code,
  );
  return known?.[1] ?? MRA_FALLBACK_RULES;
}

export function bodyStatementFor(
  statement: VerbatimText | null,
  certificateLanguage: string,
): VerbatimText | null {
  if (!statement) return null;
  const only = statement.onlyWhenIssuedIn;
  if (only && certificateLanguage.split("-")[0] !== only) return null;
  return statement;
}

export function fillBodyStatement(
  template: string,
  values: { number: string; lab: string },
): string {
  return template
    .replaceAll("{number}", values.number)
    .replaceAll("{lab}", values.lab);
}
