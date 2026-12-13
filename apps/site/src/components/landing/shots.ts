import { t } from "@lingui/core/macro";

import {
  decimalSeparator,
  formatCalendarDate,
} from "@calibra-facil/shared/format";

import { POINTS, fixed } from "./calibration-example";
import { percent } from "./drawing";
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
 * blocks, never through a line (scripts/capture-shots.mjs). The app and the
 * portal are captured once per page language (public/shots for pt-BR,
 * public/shots/en, /fr and /es for English, French and Spanish); the
 * certificate is issued in pt-BR only, so its crops are shared. The text alternatives say what each shows, with the
 * numbers as it prints them: the product's own report rules
 * (packages/shared measurement-report.ts), the same ones the page uses, in
 * the page's language. They are built at render, after the locale is active.
 */

/** Shown at the page column's full width: 1136px from 1200px up. */
const WIDE_SIZES = "(min-width: 1200px) 1136px, calc(100vw - 64px)";
const TABLET_SIZES = "calc(100vw - 48px)";
const PHONE_SIZES = "calc(100vw - 32px)";

/** The record's results as the lab app prints them, in grams. */
function recordResults(): string {
  return POINTS.map((point) => {
    const nominal = point.nominal;
    const error = formatGrams(point.error, point.expanded, true);
    const expanded = formatUncertaintyGrams(point.expanded);
    const k = fixed(point.k, 2);
    return t`${nominal} g: erro ${error} g, U ${expanded} g, k ${k}`;
  }).join("; ");
}

/** A calendar date as the app prints it in the page's language. */
function day(isoDate: string, style: "date" | "date-long" = "date"): string {
  return formatCalendarDate(`${isoDate}T00:00:00Z`, style);
}

export function recordShot(): ShotSpec {
  const largestPoint = POINTS[POINTS.length - 1];
  const largest = formatUncertaintyGrams(largestPoint?.expanded ?? 0);
  const largestNominal = largestPoint?.nominal ?? 0;
  const factors = POINTS.map((point) => point.k);
  const kMin = fixed(Math.min(...factors), 2);
  const kMax = fixed(Math.max(...factors), 2);
  const results = recordResults();
  return {
    alt: t`O registro da calibração CAL-2026-0093 no sistema do laboratório, na etapa do certificado: Balança Analítica Marte AUY220, LCB-BAL-009, série UWRAZ1FHN, da Laticínios Coxilha Branca Ltda, vigente, com a execução concluída, a revisão aprovada e o certificado CAL-2026-0093 emitido; maior incerteza expandida ±${largest} g, no ponto de ${largestNominal} g, com k de ${kMin} a ${kMax}. Resultados por ponto: ${results}.`,
    ...RECORD_VARIANTS,
  };
}

const RECORD_VARIANTS = {
  desktop: {
    name: "record",
    width: 2272,
    height: 1502,
    heights: { en: 1474, "fr-CA": 1474, es: 1474 },
    widths: [1136, 2272],
    sizes: WIDE_SIZES,
  },
  tablet: {
    name: "record-tablet",
    width: 1440,
    height: 1602,
    heights: { en: 1894, "fr-CA": 1894, es: 1894 },
    widths: [720, 1440],
    sizes: TABLET_SIZES,
  },
  phone: {
    name: "record-phone",
    width: 1029,
    height: 2838,
    heights: { en: 3138, "fr-CA": 3186, es: 3186 },
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

export function portalShot(): ShotSpec {
  return {
    alt: t`A lista de instrumentos no portal do cliente da Laticínios Coxilha Branca Ltda, pela próxima calibração: a balança LCB-BAL-030, no laboratório; três instrumentos vencidos, a balança LCB-BAL-024, o termômetro LCB-TLV-001 e o termo-higrômetro LCB-THG-004; e dois que vencem em breve, o manômetro LCB-MAN-003 e a pipeta LCB-VID-002.`,
    ...PORTAL_VARIANTS,
  };
}

const PORTAL_VARIANTS = {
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
    heights: { en: 784, "fr-CA": 784, es: 784 },
    widths: [680, 1360],
    sizes: "680px",
  },
  phone: {
    name: "portal-phone",
    width: 1029,
    height: 1350,
    heights: { en: 1389, "fr-CA": 1389, es: 1389 },
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

/** The day CAL-2026-0093 was calibrated, and the day it was issued. */
const CALIBRATED_ON = "2026-12-03";
const ISSUED_ON = "2026-12-04";

export function verificationShot(): ShotSpec {
  const date = day(CALIBRATED_ON);
  return {
    alt: t`A página pública de verificação que o QR code do certificado abre: registro encontrado, CAL-2026-0093, emitido pelo Laboratório Modelo, calibração de ${date}, com o aviso de que este certificado não tem assinatura digital e o botão para baixar o PDF original; na identificação, a Balança Analítica Marte AUY220, LCB-BAL-009, a cliente Laticínios Coxilha Branca Ltda, o serviço, a data e o laboratório (num celular, só o veredito).`,
    ...VERIFICATION_VARIANTS,
  };
}

const VERIFICATION_VARIANTS = {
  desktop: {
    name: "verify",
    width: 880,
    height: 1104,
    heights: { en: 1208, "fr-CA": 1208, es: 1248 },
    widths: [440, 880],
    sizes: "440px",
  },
  tablet: {
    name: "verify-tablet",
    width: 1440,
    height: 942,
    heights: { en: 958, "fr-CA": 998, es: 998 },
    widths: [720, 1440],
    sizes: TABLET_SIZES,
  },
  phone: {
    name: "verify-phone",
    width: 1029,
    height: 738,
    heights: { en: 960, "fr-CA": 1020, es: 960 },
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

/** The portal's own line for this certificate, on the instrument's page. */
export function portalCertificateShot(): ShotSpec {
  const date = day(ISSUED_ON, "date-long");
  return {
    alt: t`No portal, a linha do tempo da balança LCB-BAL-009: certificado emitido CAL-2026-0093, de ${date}, com os botões para baixar o PDF e copiar o link de verificação.`,
    desktop: {
      name: "portal-cert",
      width: 724,
      height: 364,
      heights: { en: 304, "fr-CA": 328, es: 368 },
      widths: [362, 724],
      sizes: "362px",
    },
  };
}

/**
 * Section 7 of the certificate as the product prints it: the point as its
 * reference mass, E on U's last decimal place, U at two significant digits,
 * k to two decimals and ν_eff truncated (∞ past the product's cut-off).
 * app.test.tsx checks each against the engine's values. In the page's
 * number format: the sheet itself is pt-BR.
 */
export function certificateResults(): readonly {
  point: string;
  error: string;
  expanded: string;
  k: string;
  veff: string;
}[] {
  return POINTS.map((point) => ({
    point: `${formatReferenceMass(point.mRef)} g`,
    error: formatCertificateError(point.error, point.expanded),
    expanded: formatUncertaintyGrams(point.expanded),
    k: fixed(point.k, 2),
    veff: truncatedDof(point.veff),
  }));
}

/** A reference mass as the certificate's PONTO column writes it. */
function formatReferenceMass(grams: number): string {
  return String(grams).replace(".", decimalSeparator());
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

export function certificatePage(): ShotSpec {
  const date = day(CALIBRATED_ON);
  const validUntil = day("2027-08-13");
  const temperature = fixed(22.6, 1);
  const humidity = percent("43");
  const results = certificateResults()
    .map(({ point, error, expanded, k, veff }) => {
      return t`${point}, erro ${error}, U ${expanded}, k ${k}, ν(eff) ${veff}`;
    })
    .join("; ");
  return {
    alt: t`A primeira página do certificado CAL-2026-0093, do título aos resultados: cliente Laticínios Coxilha Branca Ltda; item Balança Analítica Marte AUY220, série UWRAZ1FHN, identificação LCB-BAL-009; calibração em ${date} no Laboratório Modelo; método de calibração de instrumento de pesagem não automático por erro de indicação (EURAMET cg-18); ambiente a ${temperature} °C e ${humidity}; o jogo de pesos padrão E2, certificado LRM-0412/26, válido até ${validUntil}; o QR code da verificação de autenticidade, com o endereço portal.laboratorio-modelo.example/v/f69be98c-eb40-4ef5-b471-ca61d1af2c91; e a seção 7, resultados da calibração em gramas: ${results}.`,
    ...CERTIFICATE_PAGE_VARIANTS,
  };
}

const CERTIFICATE_PAGE_VARIANTS = {
  themed: false,
  localized: false,
  desktop: {
    name: "cert-page",
    width: 1200,
    height: 1459,
    widths: [600, 1200],
    sizes: SHEET_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

export function certificatePhoneTitle(): ShotSpec {
  return {
    alt: t`Título do certificado: Certificado de Calibração, CAL-2026-0093.`,
    themed: false,
    localized: false,
    desktop: {
      name: "cert-title-phone",
      width: 933,
      height: 122,
      widths: [622, 933],
      sizes: PHONE_SHEET_SIZES,
    },
  };
}

export function certificatePhoneResults(): ShotSpec {
  const results = certificateResults()
    .map(
      ({ point, error, expanded }) => t`${point}, erro ${error}, U ${expanded}`,
    )
    .join("; ");
  return {
    alt: t`A seção 7 do certificado, os resultados em gramas, com o ponto, o erro e a incerteza expandida U: ${results}.`,
    themed: false,
    localized: false,
    desktop: {
      name: "cert-results-phone",
      width: 933,
      height: 320,
      widths: [622, 933],
      sizes: PHONE_SHEET_SIZES,
    },
  };
}
