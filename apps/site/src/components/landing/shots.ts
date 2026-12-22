import { t } from "@lingui/core/macro";

import { formatCalendarDate } from "@calibra-facil/shared/format";

import { EXAMPLE_INPUTS, POINTS, fixed } from "./calibration-example";
import { percent } from "./drawing";
import {
  formatCertificateError,
  formatGrams,
  formatPointGrams,
  formatUncertaintyGrams,
  reportedDof,
} from "./report-format";
import type { ShotSpec } from "./shot";

const WIDE_SIZES = "(min-width: 1200px) 1136px, calc(100vw - 64px)";
const PHONE_SIZES = "calc(100vw - 32px)";

function pointLabel(referenceGrams: number): string {
  return formatPointGrams(referenceGrams, EXAMPLE_INPUTS.resolution);
}

function recordResults(): string {
  return POINTS.map((point) => {
    const nominal = pointLabel(point.mRef);
    const error = formatGrams(point.error, point.expanded, true);
    const expanded = formatUncertaintyGrams(point.expanded);
    const k = fixed(point.k, 2);
    return t`${nominal} g: erro ${error} g, U ${expanded} g, k ${k}`;
  }).join("; ");
}

function day(isoDate: string, style: "date" | "date-long" = "date"): string {
  return formatCalendarDate(`${isoDate}T00:00:00Z`, style);
}

function recordDescription(): string {
  const largestPoint = POINTS[POINTS.length - 1];
  const largest = formatUncertaintyGrams(largestPoint?.expanded ?? 0);
  const largestNominal = pointLabel(largestPoint?.mRef ?? 0);
  const factors = POINTS.map((point) => point.k);
  const kMin = fixed(Math.min(...factors), 2);
  const kMax = fixed(Math.max(...factors), 2);
  const results = recordResults();
  return t`O registro da calibração CAL-2026-0054 no sistema do laboratório, na etapa do certificado: Balança Analítica Ohaus PX224, LCB-BAL-018, série GKKN33BSA, da Laticínios Coxilha Branca Ltda, vigente, com a execução concluída, a revisão aprovada e o certificado CAL-2026-0054 emitido; maior incerteza expandida ±${largest} g, no ponto de ${largestNominal} g, com k de ${kMin} a ${kMax}. Resultados por ponto: ${results}.`;
}

export function deskShot(): ShotSpec {
  return {
    alt: t`Numa mesa de madeira gasta em um laboratório de calibração, um notebook mostra no CalibraFácil o certificado CAL-2026-0054 emitido; ao lado, um celular com a página pública de verificação, o certificado impresso, uma caneta e uma xícara de café.`,
    phone: {
      name: "desk-phone",
      width: 1200,
      height: 1200,
      widths: [800, 1200],
      sizes: "100vw",
    },
    desktop: {
      name: "desk",
      width: 2688,
      height: 1344,
      widths: [1344, 2688],
      sizes: "(min-width: 1920px) 1856px, 100vw",
    },
  };
}

export function appShot(): ShotSpec {
  const shell = t`O sistema do laboratório, com o menu lateral de Operações aberto.`;
  return {
    alt: `${shell} ${recordDescription()}`,
    phone: {
      name: "record-phone",
      width: 1029,
      height: 3297,
      heights: { es: 3237 },
      widths: [686, 1029],
      sizes: PHONE_SIZES,
    },
    desktop: {
      name: "app",
      width: 2432,
      height: 1520,
      widths: [1216, 2432],
      sizes: "(min-width: 1280px) 1200px, 1100px",
    },
  };
}

function crop(name: string, width: number, height: number) {
  return {
    name,
    width: width * 2,
    height: height * 2,
    widths: [width, width * 2] as const,
    sizes: `${width}px`,
  };
}

export function viewsShot(): ShotSpec {
  return {
    alt: t`A lista de calibrações filtrada pelo prazo nos próximos 7 dias e agrupada por situação, com as abas por situação, um chip de filtro e as calibrações em revisão, cada uma com o instrumento, o cliente e o prazo.`,
    desktop: crop("views", 1080, 446),
  };
}

export function homeShot(): ShotSpec {
  return {
    alt: t`O início de uma técnica: as calibrações devolvidas para correção, as vencidas e as com prazo nos próximos 7 dias, cada uma com o prazo e o próximo passo.`,
    desktop: crop("home", 696, 458),
  };
}

export function paletteShot(): ShotSpec {
  return {
    alt: t`A paleta de comandos aberta com a busca “E2”: um jogo de pesos padrão, um peso padrão de 1 kg e uma não conformidade, agrupados por módulo.`,
    desktop: crop("palette", 624, 468),
  };
}

export function inboxShot(): ShotSpec {
  return {
    alt: t`A caixa de entrada com os avisos mais recentes: calibrações enviadas para revisão, novas solicitações de calibração e não conformidades registradas.`,
    desktop: crop("inbox", 600, 420),
  };
}

export function portalShot(): ShotSpec {
  return {
    alt: t`A lista de instrumentos no portal do cliente da Laticínios Coxilha Branca Ltda, pela próxima calibração, a começar pelos vencidos: o termômetro LCB-TDG-001, o tacômetro LCB-TAC-001, a balança LCB-BAL-030, os termo-higrômetros LCB-THG-001 e LCB-THG-002 e a balança LCB-BAL-029.`,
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
    height: 784,
    widths: [680, 1360],
    sizes: "680px",
  },
  phone: {
    name: "portal-phone",
    width: 1029,
    height: 1443,
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

const CALIBRATED_ON = "2026-12-16";

export function verificationShot(): ShotSpec {
  const date = day(CALIBRATED_ON);
  return {
    alt: t`A página pública de verificação que o QR code do certificado abre: registro encontrado, CAL-2026-0054, emitido pelo Laboratório Modelo, calibração de ${date}, com o aviso de que este certificado não tem assinatura digital e o botão para baixar o PDF original; na identificação, a Balança Analítica Ohaus PX224, LCB-BAL-018, a cliente Laticínios Coxilha Branca Ltda, o serviço, a data, o laboratório e o idioma do certificado, português do Brasil (num celular, só o veredito).`,
    ...VERIFICATION_VARIANTS,
  };
}

const VERIFICATION_VARIANTS = {
  desktop: {
    name: "verify",
    width: 880,
    height: 1336,
    heights: { en: 1296, "fr-CA": 1296 },
    widths: [440, 880],
    sizes: "440px",
  },
  phone: {
    name: "verify-phone",
    width: 1029,
    height: 1020,
    heights: { en: 960, es: 960 },
    widths: [686, 1029],
    sizes: PHONE_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

export function certificateResults(): readonly {
  point: string;
  error: string;
  expanded: string;
  k: string;
  veff: string;
}[] {
  return POINTS.map((point) => ({
    point: `${pointLabel(point.mRef)} g`,
    error: formatCertificateError(point.error, point.expanded),
    expanded: formatUncertaintyGrams(point.expanded),
    k: fixed(point.k, 2),
    veff: reportedDof(point.veff),
  }));
}

const PHONE_SHEET_SIZES = "calc(100vw - 64px)";

const SHEET_SIZES = "(min-width: 1264px) 600px, 58vw";

export function certificatePage(): ShotSpec {
  const date = day(CALIBRATED_ON);
  const validUntil = day("2027-08-26");
  const temperature = 22;
  const humidity = percent("53");
  const results = certificateResults()
    .map(({ point, error, expanded, k, veff }) => {
      return t`${point}, erro ${error}, U ${expanded}, k ${k}, ν(eff) ${veff}`;
    })
    .join("; ");
  return {
    alt: t`A primeira página do certificado CAL-2026-0054, do título aos resultados: cliente Laticínios Coxilha Branca Ltda; item Balança Analítica Ohaus PX224, série GKKN33BSA, identificação LCB-BAL-018; calibração em ${date} no Laboratório Modelo; método de calibração de instrumento de pesagem não automático por erro de indicação (EURAMET cg-18); ambiente a ${temperature} °C e ${humidity}; o jogo de pesos padrão E2, certificado LRM-0412/26, válido até ${validUntil}; o QR code da verificação de autenticidade, com o endereço portal.laboratorio-modelo.example/v/4a42bb79-7019-4a82-b77d-3be7732399ca; e a seção 7, resultados da calibração em gramas: ${results}.`,
    ...CERTIFICATE_PAGE_VARIANTS,
  };
}

const CERTIFICATE_PAGE_VARIANTS = {
  themed: false,
  desktop: {
    name: "cert-page",
    width: 1200,
    height: 1479,
    heights: { en: 1438 },
    widths: [600, 1200],
    sizes: SHEET_SIZES,
  },
} satisfies Omit<ShotSpec, "alt">;

export function certificatePhoneTitle(): ShotSpec {
  return {
    alt: t`Título do certificado: Certificado de Calibração, CAL-2026-0054.`,
    themed: false,
    desktop: {
      name: "cert-title-phone",
      width: 933,
      height: 128,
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
    desktop: {
      name: "cert-results-phone",
      width: 933,
      height: 308,
      widths: [622, 933],
      sizes: PHONE_SHEET_SIZES,
    },
  };
}
