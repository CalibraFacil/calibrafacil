import type { ReactNode } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ArrowUpRightIcon, CheckIcon, type LucideIcon } from "lucide-react";

import {
  LoadCellIcon,
  MultimeterIcon,
  TachometerIcon,
  ThermoHygrometerIcon,
  VolumetricFlaskIcon,
  WeighingScaleIcon,
} from "@calibra-facil/ui/metrology-icons";
import { decimalSeparator } from "@calibra-facil/shared/format";
import { cn } from "@calibra-facil/ui/utils";

import { REPOSITORY_URL, VALIDATION_URL } from "@/lib/site";

import {
  BUDGET,
  BUDGET_POINT,
  COVERAGE_PROBABILITY,
  ENGINE_VERSION,
  fixed,
  localDecimal,
  share,
  type BudgetComponent,
} from "./calibration-example";
import { Drawing, GumSymbol, NUMERIC, percent } from "./drawing";
import {
  formatCombinedMg,
  formatUncertaintyMg,
  truncatedDof,
} from "./report-format";
import {
  Container,
  EXTERNAL,
  LEDE,
  PROOF_LINK,
  SectionTitle,
  SubTitle,
  reveal,
} from "./section";

/*
 * The uncertainty of one point, said as a statement: the expanded
 * uncertainty as the page's one oversized number, set in the same mono as
 * every other number on the page, then the seven components with their
 * shares at full width, then the engine against the GUM's own table. Real
 * text and real tables: a screen reader reads the budget as a metrologist
 * would.
 */

// The result line, typeset as the GUM writes it, in the page's one face
// with proportional figures (a tabular comma takes a digit's width, which
// gaps a display number; tables keep tabular figures so columns align). U comes last in the markup
// (u_c, ν_eff, k, then U = k·u_c) and is moved first by the layout. Built
// at render, so the numbers follow the page's language.
function resultItems(): {
  key: string;
  label: ReactNode;
  value: string;
  unit?: string;
}[] {
  const probability = coverageProbability();
  return [
    {
      key: "uc",
      label: (
        <>
          <i>u</i>
          <sub>c</sub>
        </>
      ),
      value: formatCombinedMg(BUDGET_POINT.uc),
      unit: "mg",
    },
    {
      key: "veff",
      label: (
        <>
          <i>ν</i>
          <sub>eff</sub>
        </>
      ),
      value: truncatedDof(BUDGET_POINT.veff),
    },
    {
      key: "k",
      label: (
        <>
          <i>k</i> (<i>p</i> ≈ {probability})
        </>
      ),
      value: fixed(BUDGET_POINT.k, 2),
    },
    {
      key: "U",
      label: (
        <>
          <i>U</i> = <i>k</i>·<i>u</i>
          <sub>c</sub>
        </>
      ),
      value: formatUncertaintyMg(BUDGET_POINT.expanded),
      unit: "mg",
    },
  ];
}

/** The coverage probability every k is for, as a percentage: "95,45 %". */
function coverageProbability(): string {
  return percent(fixed(COVERAGE_PROBABILITY * 100, 2));
}

/** A display number with a little room on each side of its decimal mark. */
function DisplayNumber({ value }: { value: string }) {
  const separator = decimalSeparator();
  const [whole, fraction] = value.split(separator);
  if (fraction === undefined) return <>{value}</>;
  return (
    <>
      {whole}
      <span className="mx-[0.035em]">{separator}</span>
      {fraction}
    </>
  );
}

function Result() {
  return (
    <dl className="flex flex-wrap items-end gap-x-8 gap-y-5 sm:gap-x-12">
      {resultItems().map((item) => {
        const expanded = item.key === "U";
        return (
          <div
            key={item.key}
            className={cn(
              "min-w-0",
              expanded ? "order-first basis-full" : "pb-1",
            )}
          >
            <dt className="text-[0.8125rem] whitespace-nowrap text-tx-2 [&_sub]:text-[0.6875rem]">
              {item.label}
            </dt>
            <dd
              className={cn(
                "mt-1 text-tx",
                expanded
                  ? "font-sans text-[clamp(4rem,2rem+7vw,8.5rem)] leading-[0.92] font-semibold tracking-[-0.032em] whitespace-nowrap"
                  : "font-sans text-xl font-medium whitespace-nowrap",
              )}
            >
              {/* The display size needs air around ± and the comma that
                  text sizes do not. */}
              {expanded ? <span className="mr-[0.06em]">±</span> : null}
              {expanded ? <DisplayNumber value={item.value} /> : item.value}
              {/* The space sits inside the small unit, so the gap before
                  "mg" stays a text space, not a display-size one. */}
              {item.unit ? (
                <span
                  className={cn(
                    "font-normal text-tx-2",
                    expanded
                      ? "ml-1 text-[0.28em] font-medium tracking-normal"
                      : "text-sm",
                  )}
                >
                  {" "}
                  {item.unit}
                </span>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

const LARGEST_SHARE = Math.max(
  ...BUDGET.map((component) => share(component, BUDGET_POINT.uc)),
);

const DISTRIBUTIONS: Record<
  NonNullable<BudgetComponent["distribution"]>,
  MessageDescriptor
> = {
  Normal: msg`Normal`,
  Retangular: msg`Retangular`,
};

function BudgetTable() {
  const { uc, nominal } = BUDGET_POINT;
  return (
    <div className="c-frame bg-s1">
      <table className="w-full border-collapse text-[0.8125rem] normal-nums sm:text-sm">
        <caption className="border-b border-line px-4 py-3 text-left text-xs text-tx-2 sm:px-6 sm:text-[0.8125rem]">
          <span className="font-medium text-tx">
            <Trans>Orçamento do ponto de {nominal} g</Trans>
          </span>
          <span className="max-sm:hidden">
            {" "}
            · <i>E</i> = <i>I</i> − <i>m</i>
            <sub>ref</sub> ·{" "}
            <span className="whitespace-nowrap">EURAMET cg-18</span> §7.1
          </span>
        </caption>
        <thead>
          <tr className="text-left text-xs text-tx-2">
            <th scope="col" className="py-2.5 pr-2 pl-4 font-medium sm:pl-6">
              <Trans>Componente</Trans>
            </th>
            <th scope="col" className="px-1.5 py-2.5 text-center font-medium">
              <Trans>Tipo</Trans>
            </th>
            <th scope="col" className="px-2 py-2.5 font-medium max-md:hidden">
              <Trans>Distribuição</Trans>
            </th>
            <th
              scope="col"
              className="px-2 py-2.5 text-right font-medium max-sm:hidden"
            >
              <i>ν</i>
            </th>
            <th
              scope="col"
              className="px-2 py-2.5 text-right font-medium whitespace-nowrap"
            >
              <i>u</i> (mg)
            </th>
            <th
              scope="col"
              className="py-2.5 pr-4 pl-2 font-medium sm:w-[38%] sm:pr-6"
            >
              <Trans>Contribuição</Trans>
            </th>
          </tr>
        </thead>
        <tbody>
          {BUDGET.map((component) => {
            const contribution = share(component, uc);
            return (
              <tr key={component.key} className="border-t border-line">
                <td className="py-2 pr-2 pl-4 leading-snug text-tx sm:py-3 sm:pl-6">
                  {i18n._(component.source)}{" "}
                  <span className="ml-1 text-tx-2 max-sm:hidden">
                    <GumSymbol symbol={component.symbol} />
                  </span>
                </td>
                <td className="px-1.5 py-2.5 text-center">
                  <span
                    className={cn(
                      NUMERIC,
                      "inline-flex size-5 items-center justify-center rounded border text-[0.6875rem] font-medium",
                      "border-line-2 text-tx-2",
                    )}
                  >
                    {component.type}
                  </span>
                </td>
                <td className="px-2 py-2.5 whitespace-nowrap text-tx-2 max-md:hidden">
                  {component.distribution ? (
                    i18n._(DISTRIBUTIONS[component.distribution])
                  ) : (
                    <Trans>
                      <i>u</i> informada
                    </Trans>
                  )}
                </td>
                <td
                  className={cn(
                    NUMERIC,
                    "px-2 py-2.5 text-right text-tx-2 max-sm:hidden",
                  )}
                >
                  {Number.isFinite(component.dof) ? component.dof : "∞"}
                </td>
                <td className={cn(NUMERIC, "px-2 py-2.5 text-right text-tx")}>
                  {fixed(component.u, 3)}
                </td>
                <td className="py-2.5 pr-4 pl-2 sm:pr-6">
                  {/* A static bar: its width is the share, drawn by CSS
                      alone, so it shows without JavaScript and in print. A
                      component the test found to be zero says so instead
                      of drawing an empty bar. */}
                  {component.u === 0 ? (
                    <span className="text-xs text-tx-2">
                      <Trans>zero neste ponto</Trans>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2.5">
                      <span aria-hidden className="c-track max-sm:hidden">
                        <span
                          className="c-bar"
                          style={{
                            width: `${(contribution / LARGEST_SHARE) * 100}%`,
                          }}
                        />
                      </span>
                      <span
                        className={cn(
                          NUMERIC,
                          "w-11 shrink-0 text-right text-xs whitespace-nowrap text-tx-2",
                        )}
                      >
                        {percent(fixed(contribution, 1))}
                      </span>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * GUM Table G.2 (p = 95,45 %) beside the engine's own k, as the validation
 * dossier of this engine version prints them (validation/math-engine/
 * v0.6.0/dossier.tex, "Quantis da distribuição t-Student"). app.test.tsx
 * checks every row against the dossier and recomputes the engine column.
 */
export const GUM_TABLE_G2: readonly {
  dof: number;
  table: string;
  engine: string;
}[] = [
  { dof: 3, table: "3,307", engine: "3,307" },
  { dof: 5, table: "2,649", engine: "2,649" },
  { dof: 10, table: "2,284", engine: "2,284" },
  { dof: 20, table: "2,133", engine: "2,133" },
  { dof: 50, table: "2,051", engine: "2,051" },
  { dof: 100, table: "2,025", engine: "2,025" },
  { dof: 500, table: "2,005", engine: "2,005" },
  { dof: Number.POSITIVE_INFINITY, table: "2,000", engine: "2,000" },
];

const DOSSIER_URL = `${VALIDATION_URL}/v${ENGINE_VERSION}`;

// The spec that fails when a byte of the engine's sources changes.
const ENGINE_PIN_URL = `${REPOSITORY_URL}/blob/main/packages/math-engine/src/audit/engine-source-pin.spec.ts`;

// The chart: k against ν on a true log scale from ν = 3 to 500, and ∞ set
// apart past a break in the axis. The GUM's Table G.2 and the engine give the
// same k at every ν, so each ν is one dot; this page's point (ν_eff = 138)
// is the accent dot. Gridlines every 0,5 from 2,0 to 3,5, so k = 3,307 sits
// inside the scale.
const parse = (value: string) => Number(value.replace(",", "."));
const CHART = {
  width: 560,
  height: 240,
  left: 40,
  right: 20,
  top: 30,
  bottom: 44,
};
const K_MIN = 1.85;
const K_MAX = 3.55;
const LOG_MIN = Math.log10(3);
const LOG_MAX = Math.log10(500);
// ∞ sits 44px right of ν = 500, past a break drawn on the axis.
const PLOT_RIGHT = CHART.width - CHART.right - 44;
function chartX(dof: number): number {
  if (!Number.isFinite(dof)) return CHART.width - CHART.right - 6;
  const span = PLOT_RIGHT - CHART.left - 6;
  return (
    CHART.left + 6 + ((Math.log10(dof) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * span
  );
}
function chartY(k: number): number {
  const span = CHART.height - CHART.top - CHART.bottom;
  return CHART.top + (1 - (k - K_MIN) / (K_MAX - K_MIN)) * span;
}

function CoverageChart() {
  const probability = coverageProbability();
  const nominal = BUDGET_POINT.nominal;
  const veff = Math.floor(BUDGET_POINT.veff);
  const k = fixed(BUDGET_POINT.k, 2);
  const exampleX = chartX(BUDGET_POINT.veff);
  const exampleY = chartY(BUDGET_POINT.k);
  const axisY = CHART.height - CHART.bottom;
  // The label sits between the 2,0 and 2,5 gridlines, never on one.
  const labelY = chartY(2.28);
  const breakX = PLOT_RIGHT + 18;
  return (
    <Drawing
      label={t`Gráfico do fator de abrangência k contra os graus de liberdade ν, em escala logarítmica, para p = ${probability}: os valores do motor coincidem com os da Tabela G.2 do GUM em todos os pontos, de ν = 3 a ν = ∞; marcado, o ponto de ${nominal} g desta página, com ν_eff = ${veff} e k = ${k}.`}
    >
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="block h-auto w-full"
        aria-hidden
      >
        {[2, 2.5, 3, 3.5].map((gridline) => (
          <g key={gridline}>
            <line
              x1={CHART.left}
              x2={CHART.width - CHART.right}
              y1={chartY(gridline)}
              y2={chartY(gridline)}
              stroke="var(--c-line)"
            />
            <text
              x={CHART.left - 10}
              y={chartY(gridline) + 4}
              textAnchor="end"
              className="fill-tx-2 text-[11px] tabular-nums"
            >
              {fixed(gridline, 1)}
            </text>
          </g>
        ))}
        {/* The baseline stops either side of the break. */}
        <line
          x1={CHART.left}
          x2={breakX - 7}
          y1={axisY}
          y2={axisY}
          stroke="var(--c-line-2)"
        />
        <line
          x1={breakX + 7}
          x2={CHART.width - CHART.right}
          y1={axisY}
          y2={axisY}
          stroke="var(--c-line-2)"
        />
        {/* The break between ν = 500 and ∞. */}
        <g stroke="var(--c-tx-2)" strokeWidth="1">
          <line x1={breakX - 5} x2={breakX - 1} y1={axisY + 5} y2={axisY - 5} />
          <line x1={breakX + 1} x2={breakX + 5} y1={axisY + 5} y2={axisY - 5} />
        </g>
        {GUM_TABLE_G2.map((row) => (
          <g key={row.dof}>
            <line
              x1={chartX(row.dof)}
              x2={chartX(row.dof)}
              y1={axisY}
              y2={axisY + 4}
              stroke="var(--c-line-2)"
            />
            <text
              x={chartX(row.dof)}
              y={axisY + 18}
              textAnchor="middle"
              className="fill-tx-2 text-[11px] tabular-nums"
            >
              {Number.isFinite(row.dof) ? row.dof : "∞"}
            </text>
            <circle
              cx={chartX(row.dof)}
              cy={chartY(parse(row.engine))}
              r="3.5"
              fill="var(--c-tx)"
            />
          </g>
        ))}
        <text
          x={CHART.width - CHART.right}
          y={CHART.height - 4}
          textAnchor="end"
          className="fill-tx-2 text-[12px]"
        >
          <Trans>
            <tspan fontStyle="italic">ν</tspan>, escala logarítmica
          </Trans>
        </text>
        <text
          x={CHART.left - 10}
          y={12}
          textAnchor="end"
          className="fill-tx-2 text-[12px] italic"
        >
          k
        </text>
        <line
          x1={exampleX}
          x2={exampleX}
          y1={labelY + 6}
          y2={exampleY - 7}
          stroke="var(--c-signal)"
          strokeWidth="1.25"
        />
        <circle cx={exampleX} cy={exampleY} r="5" fill="var(--c-signal)" />
        <text
          x={exampleX}
          y={labelY}
          textAnchor="middle"
          className="fill-tx text-[13px]"
        >
          {BUDGET_POINT.nominal} g: <tspan fontStyle="italic">ν</tspan>
          <tspan fontSize="10" dy="3">
            eff
          </tspan>
          <tspan dy="-3"> = {Math.floor(BUDGET_POINT.veff)}, </tspan>
          <tspan fontStyle="italic">k</tspan> = {fixed(BUDGET_POINT.k, 2)}
        </text>
      </svg>
    </Drawing>
  );
}

function Validation() {
  const version = ENGINE_VERSION;
  const nominal = BUDGET_POINT.nominal;
  const probability = coverageProbability();
  return (
    <>
      <div className="grid gap-10 border-t border-line pt-10 sm:pt-14 lg:grid-cols-2 lg:gap-16">
        <div {...reveal()} className="min-w-0">
          <SubTitle>
            <Trans>O motor refaz cada número</Trans>
          </SubTitle>
          <p className="mt-3 max-w-[34rem] text-[0.9375rem] leading-[1.6] text-tx-2">
            <Trans>
              Com as entradas guardadas na calibração, o motor {version}, fixado
              por hash, chega aos mesmos valores, até a última casa.
            </Trans>
          </p>
          <a
            href={ENGINE_PIN_URL}
            {...EXTERNAL}
            className={cn(PROOF_LINK, "mt-3")}
          >
            <Trans>O teste que fixa o motor</Trans>
            <ArrowUpRightIcon
              aria-hidden
              className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </a>
        </div>
        <div {...reveal(1)} className="min-w-0">
          <SubTitle>
            <Trans>E confere com a tabela do GUM</Trans>
          </SubTitle>
          <p className="mt-3 max-w-[34rem] text-[0.9375rem] leading-[1.6] text-tx-2">
            <Trans>
              Os mesmos <i>k</i>, até a terceira casa, de{" "}
              <span className="whitespace-nowrap">
                <i>ν</i> = 3
              </span>{" "}
              a{" "}
              <span className="whitespace-nowrap">
                <i>ν</i> = ∞
              </span>
              . A cada versão, o motor também roda os exemplos resolvidos do{" "}
              <span className="whitespace-nowrap">EA-4/02</span>.
            </Trans>
          </p>
          <a
            href={DOSSIER_URL}
            {...EXTERNAL}
            className={cn(PROOF_LINK, "mt-3")}
          >
            <Trans>Dossiê de validação do motor {version}</Trans>
            <ArrowUpRightIcon
              aria-hidden
              className="size-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </a>
        </div>
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-14">
        {/* A phone reads the table instead: the chart's labels would fall
            under 8px. */}
        <div {...reveal()} className="min-w-0 max-sm:hidden">
          <CoverageChart />
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-tx-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-tx" />
              <Trans>Tabela G.2 e motor {version}: o mesmo valor</Trans>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-signal" />
              <Trans>Esta calibração, {nominal} g</Trans>
            </span>
          </p>
        </div>
        <div {...reveal(1)} className="min-w-0">
          <table className="w-full border-collapse text-[0.8125rem] normal-nums">
            <caption className="sr-only">
              <Trans>
                Fator de abrangência k para p = {probability}: Tabela G.2 do GUM
                e motor {version}
              </Trans>
            </caption>
            <thead>
              <tr className="text-xs text-tx-2">
                <th scope="col" className="py-2 pr-2 text-left font-medium">
                  <i>ν</i>
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  <Trans>Tabela G.2</Trans>
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  <Trans>Motor</Trans>
                </th>
                <th scope="col" className="py-2 pl-2 text-right font-medium">
                  <span className="sr-only">
                    <Trans>Confere</Trans>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className={NUMERIC}>
              {GUM_TABLE_G2.map((row) => (
                <tr key={row.dof} className="border-t border-line">
                  <td className="py-1.5 pr-2 text-tx-2">
                    {Number.isFinite(row.dof) ? row.dof : "∞"}
                  </td>
                  <td className="px-2 py-1.5 text-right text-tx">
                    {localDecimal(row.table)}
                  </td>
                  <td className="px-2 py-1.5 text-right text-tx">
                    {localDecimal(row.engine)}
                  </td>
                  <td className="py-1.5 pl-2 text-right">
                    <CheckIcon
                      aria-hidden
                      className="ml-auto size-3.5 text-tx-2"
                    />
                    <span className="sr-only">
                      <Trans>confere</Trans>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/**
 * The platform catalog in packages/method-templates, one entry per template
 * in TEMPLATE_REGISTRY (app.test.tsx keeps the two in step). Every template
 * there is a draft pending metrologist review.
 */
export const FAMILIES: {
  template: string;
  icon: LucideIcon;
  name: MessageDescriptor;
}[] = [
  {
    template: "weighing-instrument",
    icon: WeighingScaleIcon,
    name: msg`Pesagem`,
  },
  {
    template: "force-indication",
    icon: LoadCellIcon,
    name: msg`Força`,
  },
  {
    template: "electrical-indication",
    icon: MultimeterIcon,
    name: msg`Elétrica`,
  },
  {
    template: "volume-glassware",
    icon: VolumetricFlaskIcon,
    name: msg`Volume`,
  },
  {
    template: "humidity-magnus",
    icon: ThermoHygrometerIcon,
    name: msg`Umidade`,
  },
  {
    template: "frequency-indication",
    icon: TachometerIcon,
    name: msg`Frequência`,
  },
];

/**
 * The catalog's method templates, as one plain line where the reader is
 * about to install: what the demo laboratory starts with.
 */
export function Methods() {
  return (
    <div id="metodos" className="text-sm leading-[1.6] text-tx-2">
      <p>
        <span className="font-medium text-tx">
          <Trans>Modelos de método no catálogo:</Trans>
        </span>
      </p>
      <ul className="mt-1 grid grid-cols-3 gap-x-3 gap-y-1">
        {FAMILIES.map((family) => (
          <li
            key={family.template}
            data-template={family.template}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-tx"
          >
            <family.icon aria-hidden className="size-4 shrink-0 text-tx-2" />
            {i18n._(family.name)}
          </li>
        ))}
      </ul>
      <p className="mt-1">
        <Trans>Todos são rascunhos: o metrologista revisa e publica.</Trans>
      </p>
    </div>
  );
}

export function UncertaintySection() {
  const nominal = BUDGET_POINT.nominal;
  const dof = truncatedDof(BUDGET_POINT.veff);
  const k = fixed(BUDGET_POINT.k, 2);
  const uc = formatCombinedMg(BUDGET_POINT.uc);
  const expanded = formatUncertaintyMg(BUDGET_POINT.expanded);
  return (
    <section
      id="incerteza"
      aria-labelledby="incerteza-title"
      className="border-y border-line bg-band"
    >
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="incerteza-title">
            <Trans>O cálculo de incerteza sai pronto</Trans>
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            <Trans>
              Nenhuma planilha para montar ou conferir. O sistema calcula a
              incerteza de cada ponto a partir do método, conforme o GUM, e
              mostra de onde vem cada parte.
            </Trans>
          </p>
        </div>

        {/* The statement in two columns: the number and its three facts,
            and beside it what they are, in plain words. */}
        <div
          {...reveal(1)}
          className="mt-10 grid gap-6 sm:mt-16 sm:gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-16"
        >
          <Result />
          <div className="max-w-[30rem] text-[0.9375rem] leading-[1.6] text-tx-2 lg:border-l lg:border-line lg:pl-10">
            <p>
              <Trans>
                É a incerteza expandida do ponto de {nominal} g da balança desta
                página, como o registro e o certificado a escrevem.
              </Trans>
            </p>
            <p className="mt-3 max-sm:hidden">
              <Trans>
                O fator <i>k</i> vem dos {dof} graus de liberdade efetivos, e{" "}
                <span className="whitespace-nowrap">
                  {k} × {uc}
                </span>{" "}
                dá os <span className="whitespace-nowrap">{expanded} mg</span>.
                Abaixo, as sete fontes que a compõem.
              </Trans>
            </p>
          </div>
        </div>

        <div {...reveal(2)} className="mt-10 sm:mt-14">
          <BudgetTable />
        </div>

        <div className="mt-12 sm:mt-16">
          <Validation />
        </div>
      </Container>
    </section>
  );
}
