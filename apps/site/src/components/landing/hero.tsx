import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import { homePath } from "@/i18n";
import { REPOSITORY_URL, runLocallyLabel, runLocallyUrl } from "@/lib/site";

import { type ExamplePoint, POINTS, fixed } from "./calibration-example";
import { Nowrap } from "./citation";
import { GithubIcon } from "./github-icon";
import { formatGrams, formatUncertaintyGrams } from "./report-format";
import {
  BUTTON_PRIMARY,
  BUTTON_QUIET,
  Container,
  DISPLAY,
  EXTERNAL,
  LEAD,
} from "./section";
import { Shot } from "./shot";
import { deskShot } from "./shots";

const BODY_DIAMETERS_MM = [10, 13, 18, 22, 28];
const COLUMN_MM = 40;
const LARGEST_EXPANDED = Math.max(...POINTS.map((point) => point.expanded));
const HALF_CHART_REM = 2.75;

function Interval({ point, index }: { point: ExamplePoint; index: number }) {
  const rem = (milligrams: number) =>
    (milligrams / LARGEST_EXPANDED) * HALF_CHART_REM;
  const width = ((BODY_DIAMETERS_MM[index] ?? 10) / COLUMN_MM) * 100;
  return (
    <span
      aria-hidden
      className="relative block"
      style={{ height: `${HALF_CHART_REM * 2 + 1.5}rem` }}
    >
      <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
      <span
        className="absolute left-1/2 block -translate-x-1/2 border-y-2 border-signal bg-signal/15 transition-colors duration-200 ease-out group-hover:bg-signal/35"
        style={{
          width: `${width}%`,
          height: `${rem(point.expanded * 2)}rem`,
          top: `calc(50% - ${rem(point.error + point.expanded)}rem)`,
        }}
      />
    </span>
  );
}

function PointColumn({
  point,
  index,
  onChoose,
}: {
  point: ExamplePoint;
  index: number;
  onChoose: (index: number) => void;
}) {
  const nominal = point.nominal;
  const expanded = formatUncertaintyGrams(point.expanded);
  const error = formatGrams(point.error, point.expanded, true);
  const k = fixed(point.k, 2);
  return (
    <li className="min-w-0">
      <a
        href={`${homePath()}#incerteza`}
        onClick={() => onChoose(index)}
        aria-label={t`Ponto de ${nominal} g: erro ${error} g, incerteza ${expanded} g, k ${k}. Refazer esta conta`}
        className="group block text-center"
      >
        <span className="block text-[0.9375rem] font-medium text-tx sm:text-xl">
          {nominal} g
        </span>
        <Interval point={point} index={index} />
        <span className="block text-[0.6875rem] font-medium text-tx-2 tabular-nums transition-colors duration-200 ease-out group-hover:text-tx sm:text-[0.9375rem]">
          ±{expanded}
          <span className="max-sm:hidden"> g</span>
        </span>
      </a>
    </li>
  );
}

export function Hero({ onChoose }: { onChoose: (index: number) => void }) {
  return (
    <section id="produto" aria-labelledby="hero-title">
      <Container className="pt-12 pb-12 sm:pt-16 lg:pt-20">
        <h1 id="hero-title" className={cn(DISPLAY, "max-w-[48rem]")}>
          <Trans>Calibração com os cálculos à vista</Trans>
        </h1>
        <div className="mt-7 flex flex-wrap items-end justify-between gap-x-16 gap-y-7">
          <p className={cn(LEAD, "max-w-[30rem]")}>
            <Trans>
              O sistema de código aberto para laboratórios sob a{" "}
              <Nowrap>ISO/IEC 17025</Nowrap>, do pedido ao certificado.
            </Trans>
          </p>
          <div className="flex flex-wrap gap-2.5 max-sm:w-full">
            <a
              href={runLocallyUrl()}
              className={cn(BUTTON_PRIMARY, "max-sm:w-full")}
            >
              {runLocallyLabel()}
            </a>
            <a
              href={REPOSITORY_URL}
              {...EXTERNAL}
              className={cn(BUTTON_QUIET, "max-sm:w-full")}
            >
              <GithubIcon aria-hidden className="size-4" />
              <Trans>Ver no GitHub</Trans>
            </a>
          </div>
        </div>
      </Container>

      <div className="mx-auto max-w-[120rem] sm:px-6 lg:px-8">
        <div className="overflow-hidden sm:rounded-2xl">
          <Shot spec={deskShot()} />
        </div>
      </div>

      <Container className="pt-8 pb-10 sm:pt-12">
        <figure className="m-0">
          <figcaption className="mb-8 flex flex-wrap justify-between gap-x-10 gap-y-1 text-[0.9375rem] leading-[1.6] text-tx-2">
            <span>
              <Trans>
                Os cinco pontos do certificado CAL-2026-0054, com a incerteza de
                cada um.
              </Trans>
            </span>
            <span className="text-tx">
              <Trans>Escolha um peso para refazer a conta</Trans>
            </span>
          </figcaption>
          <ol className="grid grid-cols-5">
            {POINTS.map((point, index) => (
              <PointColumn
                key={point.nominal}
                point={point}
                index={index}
                onChoose={onChoose}
              />
            ))}
          </ol>
        </figure>
      </Container>
    </section>
  );
}
