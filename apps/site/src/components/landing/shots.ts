import { POINTS, fixed } from "./calibration-example";
import {
  formatCertificateError,
  formatGrams,
  formatUncertaintyGrams,
  truncatedDof,
} from "./report-format";
import type { ShotSpec } from "./shot";

/*
 * The page's pictures, all of one calibration, CAL-2026-0093 (see
 * calibration-example.ts): the record in the lab app, the client's portal,
 * the public verification page and the certificate. Each is one region of
 * the real screen, captured at the CSS width it is shown at, once per pixel
 * density, with its own crop for a phone and for a tablet, and cut between
 * blocks, never through a line. The text alternatives say what each shows,
 * with the numbers as it prints them: the product's own report rules
 * (packages/shared measurement-report.ts), the same ones the page uses.
 */

/** Shown at the page column's full width: 1136px from 1200px up. */
const WIDE_SIZES = "(min-width: 1200px) 1136px, calc(100vw - 64px)";
const TABLET_SIZES = "calc(100vw - 48px)";
const PHONE_SIZES = "calc(100vw - 32px)";

/** The record's results as the lab app prints them, in grams. */
const RECORD_RESULTS = POINTS.map(
  (point) =>
    `${point.nominal} g: erro ${formatGrams(point.error, point.expanded, true)} g, U ${formatUncertaintyGrams(point.expanded)} g, k ${fixed(point.k, 2)}`,
).join("; ");

const LARGEST = POINTS[POINTS.length - 1];

export const RECORD_SHOT: ShotSpec = {
  alt: `O registro da calibração CAL-2026-0093 no sistema do laboratório, na etapa do certificado: Balança Analítica Marte AUY220, LCB-BAL-009, série UWRAZ1FHN, da Laticínios Coxilha Branca Ltda, vigente, com a execução concluída, a revisão aprovada e o certificado CAL-2026-0093 emitido; maior incerteza expandida ±${formatUncertaintyGrams(LARGEST?.expanded ?? 0)} g, no ponto de ${LARGEST?.nominal} g, com k de 2,00 a 2,02. Resultados por ponto: ${RECORD_RESULTS}.`,
  desktop: {
    name: "record",
    width: 2272,
    height: 1502,
    widths: [1136, 2272],
    sizes: WIDE_SIZES,
  },
  tablet: {
    name: "record-tablet",
    width: 1440,
    height: 1602,
    widths: [720, 1440],
    sizes: TABLET_SIZES,
  },
  phone: {
    name: "record-phone",
    width: 1029,
    height: 2838,
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
};

export const PORTAL_SHOT: ShotSpec = {
  alt: "A lista de instrumentos no portal do cliente da Laticínios Coxilha Branca Ltda, pela próxima calibração: a balança LCB-BAL-030, no laboratório; três instrumentos vencidos, a balança LCB-BAL-024, o termômetro LCB-TLV-001 e o termo-higrômetro LCB-THG-004; e dois que vencem em breve, o manômetro LCB-MAN-003 e a pipeta LCB-VID-002.",
  desktop: {
    name: "portal",
    width: 2272,
    height: 784,
    widths: [1136, 2272],
    sizes: WIDE_SIZES,
  },
  tablet: {
    name: "portal-tablet",
    width: 1360,
    height: 936,
    widths: [680, 1360],
    sizes: "680px",
  },
  phone: {
    name: "portal-phone",
    width: 1029,
    height: 1350,
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
};

export const VERIFICATION_SHOT: ShotSpec = {
  alt: "A página pública de verificação que o QR code do certificado abre: registro encontrado, CAL-2026-0093, emitido pelo Laboratório Modelo, calibração de 03/12/2026, com o aviso de que este certificado não tem assinatura digital e o botão para baixar o PDF original; na identificação, a Balança Analítica Marte AUY220, LCB-BAL-009, a cliente Laticínios Coxilha Branca Ltda, o serviço, a data e o laboratório (num celular, só o veredito).",
  desktop: {
    name: "verify",
    width: 880,
    height: 1104,
    widths: [440, 880],
    sizes: "440px",
  },
  tablet: {
    name: "verify-tablet",
    width: 1440,
    height: 942,
    widths: [720, 1440],
    sizes: TABLET_SIZES,
  },
  phone: {
    name: "verify-phone",
    width: 1029,
    height: 738,
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
};

/** The portal's own line for this certificate, on the instrument's page. */
export const PORTAL_CERTIFICATE_SHOT: ShotSpec = {
  alt: "No portal, a linha do tempo da balança LCB-BAL-009: certificado emitido CAL-2026-0093, de 04 de dezembro de 2026, com os botões para baixar o PDF e copiar o link de verificação.",
  desktop: {
    name: "portal-cert",
    width: 724,
    height: 364,
    widths: [362, 724],
    sizes: "362px",
  },
};

/**
 * Section 7 of the certificate as the product prints it: the point as its
 * reference mass, E on U's last decimal place, U at two significant digits,
 * k to two decimals and ν_eff truncated (∞ past the product's cut-off).
 * app.test.tsx checks each against the engine's values.
 */
export const CERTIFICATE_RESULTS: readonly {
  point: string;
  error: string;
  expanded: string;
  k: string;
  veff: string;
}[] = POINTS.map((point) => ({
  point: `${formatReferenceMass(point.mRef)} g`,
  error: formatCertificateError(point.error, point.expanded),
  expanded: formatUncertaintyGrams(point.expanded),
  k: fixed(point.k, 2),
  veff: truncatedDof(point.veff),
}));

/** A reference mass as the certificate's PONTO column writes it. */
function formatReferenceMass(grams: number): string {
  return String(grams).replace(".", ",");
}

// The certificate is CAL-2026-0093 rendered by the product's own pipeline
// (jobs-core's buildCertificateLayoutData, the documents template, Gotenberg)
// from the record, after the product's report-formatting fix: identical to
// a re-issue except its verification URL, which is the portal's public
// address instead of the dev server's. The sheet shows the first page from
// the title to the results at 600px, so its 10 pt text renders at about
// 11px; a phone shows the title and the results.
const SHEET_SIZES = "600px";
const PHONE_SHEET_SIZES = "calc(100vw - 64px)";

export const CERTIFICATE_PAGE: ShotSpec = {
  alt: `A primeira página do certificado CAL-2026-0093, do título aos resultados: cliente Laticínios Coxilha Branca Ltda; item Balança Analítica Marte AUY220, série UWRAZ1FHN, identificação LCB-BAL-009; calibração em 03/12/2026 no Laboratório Modelo; método de calibração de instrumento de pesagem não automático por erro de indicação (EURAMET cg-18); ambiente a 22,6 °C e 43 %; o jogo de pesos padrão E2, certificado LRM-0412/26, válido até 13/08/2027; o QR code da verificação de autenticidade, com o endereço portal.laboratorio-modelo.example/v/f69be98c-eb40-4ef5-b471-ca61d1af2c91; e a seção 7, resultados da calibração em gramas: ${CERTIFICATE_RESULTS.map((row) => `${row.point}, erro ${row.error}, U ${row.expanded}, k ${row.k}, ν(eff) ${row.veff}`).join("; ")}.`,
  themed: false,
  desktop: {
    name: "cert-page",
    width: 1200,
    height: 1459,
    widths: [600, 1200],
    sizes: SHEET_SIZES,
  },
};

export const CERTIFICATE_PHONE_TITLE: ShotSpec = {
  alt: "Título do certificado: Certificado de Calibração, CAL-2026-0093.",
  themed: false,
  desktop: {
    name: "cert-title-phone",
    width: 933,
    height: 122,
    widths: [622, 933],
    sizes: PHONE_SHEET_SIZES,
  },
};

export const CERTIFICATE_PHONE_RESULTS: ShotSpec = {
  alt: `A seção 7 do certificado, os resultados em gramas, com o ponto, o erro e a incerteza expandida U: ${CERTIFICATE_RESULTS.map((row) => `${row.point}, erro ${row.error}, U ${row.expanded}`).join("; ")}.`,
  themed: false,
  desktop: {
    name: "cert-results-phone",
    width: 933,
    height: 320,
    widths: [622, 933],
    sizes: PHONE_SHEET_SIZES,
  },
};
