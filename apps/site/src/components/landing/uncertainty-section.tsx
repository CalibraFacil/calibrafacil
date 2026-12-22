import { useRef, useState, type ReactNode } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { CheckIcon, type LucideIcon } from "lucide-react";

import {
  LoadCellIcon,
  MultimeterIcon,
  TachometerIcon,
  ThermoHygrometerIcon,
  VolumetricFlaskIcon,
  WeighingScaleIcon,
} from "@calibra-facil/ui/metrology-icons";
import { cn } from "@calibra-facil/ui/utils";

import { REPOSITORY_URL, VALIDATION_URL } from "@/lib/site";

import {
  BUDGET,
  COVERAGE_PROBABILITY,
  ENGINE_VERSION,
  EXAMPLE_INPUTS,
  POINTS,
  fixed,
  localDecimal,
  type BudgetComponent,
  type ExamplePoint,
} from "./calibration-example";
import { GumSymbol, NUMERIC, percent } from "./drawing";
import {
  MAX_DIVISIONS,
  loadEngine,
  readingText,
  recompute,
  recordedDivisions,
  recordedResult,
  type PointResult,
} from "./live-budget";
import {
  formatCombinedMg,
  formatUncertaintyMg,
  truncatedDof,
} from "./report-format";
import { BODY, Band, EXTERNAL, SectionHead, TEXT_LINK } from "./section";

function coverageProbability(): string {
  return percent(fixed(COVERAGE_PROBABILITY * 100, 2));
}

function degreesOfFreedom(veff: number): string {
  return Number.isFinite(veff) ? truncatedDof(veff) : "∞";
}

const DISTRIBUTIONS: Record<
  NonNullable<BudgetComponent["distribution"]>,
  MessageDescriptor
> = {
  Normal: msg`Normal`,
  Retangular: msg`Retangular`,
};

type EngineState = "recorded" | "loading" | "live" | "failed";

function PointPicker({
  pointIndex,
  onChoose,
}: {
  pointIndex: number;
  onChoose: (index: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label={t`Ponto da calibração`}
      className="grid grid-cols-5 border-b border-line"
    >
      {POINTS.map((point, index) => (
        <button
          key={point.nominal}
          type="button"
          aria-pressed={index === pointIndex}
          onClick={() => onChoose(index)}
          className={cn(
            "relative h-14 cursor-pointer text-[0.9375rem] font-medium whitespace-nowrap text-tx-2 transition-colors duration-150 ease-out outline-none after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-transparent hover:text-tx focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            index === pointIndex && "text-tx after:bg-tx",
          )}
        >
          {point.nominal} g
        </button>
      ))}
    </div>
  );
}

const DIVISION_MARKS = Array.from(
  { length: MAX_DIVISIONS * 2 + 1 },
  (_, index) => index - MAX_DIVISIONS,
);

function Reading({
  number,
  divisions,
  onChange,
}: {
  number: number;
  divisions: number;
  onChange: (divisions: number) => void;
}) {
  const value = localDecimal(readingText(divisions).replace(".", ","));
  return (
    <label className="grid lg:py-2.5 grid-cols-[1.25rem_minmax(0,1fr)_6.25rem] items-center gap-3">
      <span className="text-[0.8125rem] text-tx-2 tabular-nums">{number}</span>
      <span className="relative block">
        <span
          aria-hidden
          className="absolute inset-x-[6px] top-1/2 flex -translate-y-1/2 justify-between"
        >
          {DIVISION_MARKS.map((mark) => (
            <span
              key={mark}
              className={cn(
                "w-px bg-line-2",
                mark === 0 ? "h-4 bg-tx-3" : "my-auto h-2",
              )}
            />
          ))}
        </span>
        <input
          type="range"
          min={-MAX_DIVISIONS}
          max={MAX_DIVISIONS}
          step={1}
          value={divisions}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
          aria-label={t`Leitura ${number}`}
          aria-valuetext={`${value} g`}
          className="c-range relative block"
        />
      </span>
      <span className="text-right text-[0.9375rem] font-medium text-tx tabular-nums">
        {value} g
      </span>
    </label>
  );
}

function Figure({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[0.8125rem] whitespace-nowrap text-tx-2 [&_sub]:text-[0.6875rem]">
        {label}
      </dt>
      <dd className="mt-0.5 text-lg font-medium whitespace-nowrap text-tx tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function Result({ result }: { result: PointResult }) {
  const probability = coverageProbability();
  return (
    <dl className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div>
        <dt className="text-[0.8125rem] text-tx-2 [&_sub]:text-[0.6875rem]">
          <i>U</i> = <i>k</i>·<i>u</i>
          <sub>c</sub>
        </dt>
        <dd className="mt-1 text-[clamp(3.75rem,2.2rem+6.4vw,8rem)] leading-[0.9] font-medium tracking-[-0.055em] whitespace-nowrap text-tx tabular-nums">
          ±{formatUncertaintyMg(result.expanded)}
          <span className="ml-[0.12em] text-[0.3em] font-medium tracking-normal text-tx-2">
            {" "}
            mg
          </span>
        </dd>
      </div>
      <div className="flex gap-x-8 sm:gap-x-10">
        <Figure
          label={
            <>
              <i>u</i>
              <sub>c</sub>
            </>
          }
          value={`${formatCombinedMg(result.uc)} mg`}
        />
        <Figure
          label={
            <>
              <i>ν</i>
              <sub>eff</sub>
            </>
          }
          value={degreesOfFreedom(result.veff)}
        />
        <Figure
          label={
            <>
              <i>k</i> (<i>p</i> ≈ {probability})
            </>
          }
          value={fixed(result.k, 2)}
        />
      </div>
    </dl>
  );
}

function shareOf(u: number, uc: number): number {
  return ((u * u) / (uc * uc)) * 100;
}

function BudgetTable({
  point,
  result,
}: {
  point: ExamplePoint;
  result: PointResult;
}) {
  const nominal = point.nominal;
  return (
    <table className="w-full border-collapse text-[0.8125rem] sm:text-sm">
      <caption className="sr-only">
        <Trans>Orçamento do ponto de {nominal} g</Trans>
      </caption>
      <thead>
        <tr className="text-left text-xs text-tx-2">
          <th scope="col" className="py-2 pr-2 font-medium">
            <Trans>Componente</Trans>
          </th>
          <th scope="col" className="px-2 py-2 text-center font-medium">
            <Trans>Tipo</Trans>
          </th>
          <th scope="col" className="px-2 py-2 font-medium max-xl:hidden">
            <Trans>Distribuição</Trans>
          </th>
          <th
            scope="col"
            className="px-2 py-2 text-right font-medium max-sm:hidden"
          >
            <i>ν</i>
          </th>
          <th
            scope="col"
            className="px-2 py-2 text-right font-medium whitespace-nowrap"
          >
            <i>u</i> (mg)
          </th>
          <th scope="col" className="w-[30%] py-2 pl-3 font-medium">
            <Trans>Contribuição</Trans>
          </th>
        </tr>
      </thead>
      <tbody>
        {BUDGET.map((component) => {
          const u = result.components[component.key] ?? 0;
          const contribution = shareOf(u, result.uc);
          return (
            <tr key={component.key} className="border-t border-line">
              <td className="py-2.5 pr-2 leading-snug text-tx">
                {i18n._(component.source)}{" "}
                <span className="ml-1 text-tx-2 max-md:hidden">
                  <GumSymbol symbol={component.symbol} />
                </span>
              </td>
              <td className="px-2 py-2.5 text-center text-tx-2">
                {component.type}
              </td>
              <td className="px-2 py-2.5 whitespace-nowrap text-tx-2 max-xl:hidden">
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
                {fixed(u, 3)}
              </td>
              <td className="py-2.5 pl-3">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden className="block h-2 min-w-0 flex-1">
                    <span
                      className="c-bar block h-full w-full rounded-[2px] bg-signal"
                      style={{ transform: `scaleX(${contribution / 100})` }}
                    />
                  </span>
                  <span
                    className={cn(
                      NUMERIC,
                      "w-12 shrink-0 text-right text-xs whitespace-nowrap text-tx-2",
                    )}
                  >
                    {percent(fixed(contribution, 1))}
                  </span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function EngineStatus({ state }: { state: EngineState }) {
  const version = ENGINE_VERSION;
  if (state === "loading") return <Trans>Carregando o motor de cálculo…</Trans>;
  if (state === "live") {
    return (
      <Trans>Recalculado agora pelo motor {version}, neste navegador</Trans>
    );
  }
  if (state === "failed") {
    return (
      <Trans>
        O motor não carregou neste navegador. Os números são os do certificado.
      </Trans>
    );
  }
  return (
    <Trans>As leituras do certificado, calculadas pelo motor {version}</Trans>
  );
}

function preloadEngine() {
  void loadEngine().catch(() => undefined);
}

function Calculator({ point }: { point: ExamplePoint }) {
  const recorded = recordedDivisions();
  const [divisions, setDivisions] = useState(recorded);
  const [result, setResult] = useState(() => recordedResult(point));
  const [engineState, setEngineState] = useState<EngineState>("recorded");
  const division = localDecimal(
    String(EXAMPLE_INPUTS.resolution).replace(".", ","),
  );
  const load = EXAMPLE_INPUTS.repeatabilityLoad;
  const latest = useRef(divisions);
  const changed = divisions.some((value, index) => value !== recorded[index]);

  const restore = (state: EngineState) => {
    latest.current = recorded;
    setDivisions(recorded);
    setResult(recordedResult(point));
    setEngineState(state);
  };

  const change = (index: number, value: number) => {
    const next = divisions.map((current, position) =>
      position === index ? value : current,
    );
    latest.current = next;
    setDivisions(next);
    if (engineState !== "live") setEngineState("loading");
    loadEngine().then(
      (engine) => {
        if (latest.current !== next) return;
        setResult(recompute(engine, point, next));
        setEngineState("live");
      },
      () => {
        if (latest.current === next) restore("failed");
      },
    );
  };

  return (
    <div className="grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
      <div
        onPointerEnter={preloadEngine}
        onFocus={preloadEngine}
        className="flex flex-col p-5 max-lg:border-b max-lg:border-line sm:p-8 lg:border-r lg:border-line"
      >
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-1 p-0 text-[0.9375rem] font-medium text-tx">
            <Trans>As cinco leituras da balança</Trans>
          </legend>
          <p className="mb-3 text-[0.8125rem] leading-[1.6] text-tx-2">
            <Trans>
              O ensaio de repetibilidade, com {load} g no prato, vale para os
              cinco pontos. Cada marca é uma divisão da balança, {division} g.
            </Trans>
          </p>
          {divisions.map((value, index) => (
            <Reading
              key={DIVISION_MARKS[index]}
              number={index + 1}
              divisions={value}
              onChange={(next) => change(index, next)}
            />
          ))}
        </fieldset>
        <div className="mt-auto pt-5">
          <button
            type="button"
            disabled={!changed}
            onClick={() => restore("recorded")}
            className={cn(
              TEXT_LINK,
              "min-h-9 cursor-pointer text-[0.875rem] disabled:cursor-default disabled:text-tx-3 disabled:no-underline",
            )}
          >
            <Trans>Voltar às leituras do certificado</Trans>
          </button>
        </div>
      </div>
      <div className="min-w-0 p-5 sm:p-8">
        <Result result={result} />
        <p role="status" className="mt-4 text-[0.8125rem] text-tx-2">
          <EngineStatus state={engineState} />
        </p>
        <div className="mt-6 sm:mt-8">
          <BudgetTable point={point} result={result} />
        </div>
      </div>
    </div>
  );
}

export const COVERAGE_FACTORS: readonly {
  dof: number;
  reference: string;
  engine: string;
}[] = [
  { dof: 3, reference: "3,307", engine: "3,307" },
  { dof: 5, reference: "2,649", engine: "2,649" },
  { dof: 10, reference: "2,284", engine: "2,284" },
  { dof: 20, reference: "2,133", engine: "2,133" },
  { dof: 50, reference: "2,051", engine: "2,051" },
  { dof: 100, reference: "2,025", engine: "2,025" },
  { dof: 500, reference: "2,005", engine: "2,005" },
  { dof: Number.POSITIVE_INFINITY, reference: "2,000", engine: "2,000" },
];

export const DOSSIER_URL = `${VALIDATION_URL}/v${ENGINE_VERSION}`;

export const ENGINE_PIN_URL = `${REPOSITORY_URL}/blob/main/packages/math-engine/rust/reproduce-wasm.mjs`;

function Validation() {
  const version = ENGINE_VERSION;
  const probability = coverageProbability();
  return (
    <div className="mt-16 grid gap-10 sm:mt-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
      <div>
        <h3 className="max-w-[24ch] text-[clamp(1.375rem,1.1rem+1vw,1.875rem)] leading-[1.12] font-medium tracking-[-0.03em] text-tx">
          <Trans>E confere com uma referência independente</Trans>
        </h3>
        <p className={cn(BODY, "mt-5 max-w-[34rem]")}>
          <Trans>
            Os mesmos <i>k</i>, até a terceira casa, de{" "}
            <span className="whitespace-nowrap">
              <i>ν</i> = 3
            </span>{" "}
            a{" "}
            <span className="whitespace-nowrap">
              <i>ν</i> = ∞
            </span>
            , como os de um cálculo independente de alta precisão. Da Tabela G.2
            do GUM, o motor reproduz os algarismos impressos de 167 das 168
            células; na outra, o GUM imprime 1,70 onde o valor é 1,69.
          </Trans>
        </p>
        <p className={cn(BODY, "mt-6 flex flex-wrap gap-x-7 gap-y-2")}>
          <a href={DOSSIER_URL} {...EXTERNAL} className={TEXT_LINK}>
            <Trans>Dossiê de validação do motor {version}</Trans>
          </a>
          <a href={ENGINE_PIN_URL} {...EXTERNAL} className={TEXT_LINK}>
            <Trans>O teste que fixa o motor</Trans>
          </a>
        </p>
      </div>
      <table className="w-full border-collapse self-start text-[0.9375rem]">
        <caption className="sr-only">
          <Trans>
            Fator de abrangência k para p = {probability}, com três casas:
            referência independente e motor {version}
          </Trans>
        </caption>
        <thead>
          <tr className="text-[0.8125rem] text-tx-2">
            <th scope="col" className="pb-2 text-left font-medium">
              <i>ν</i>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              <Trans>Referência</Trans>
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              <Trans>Motor</Trans>
            </th>
            <th scope="col" className="w-12 pb-2">
              <span className="sr-only">
                <Trans>Confere</Trans>
              </span>
            </th>
          </tr>
        </thead>
        <tbody className={NUMERIC}>
          {COVERAGE_FACTORS.map((row) => (
            <tr key={row.dof} className="border-t border-line">
              <td className="py-2 text-tx-2">
                {Number.isFinite(row.dof) ? row.dof : "∞"}
              </td>
              <td className="py-2 text-right text-tx">
                {localDecimal(row.reference)}
              </td>
              <td className="py-2 text-right text-tx">
                {localDecimal(row.engine)}
              </td>
              <td className="py-2">
                <CheckIcon aria-hidden className="ml-auto size-4 text-ok" />
                <span className="sr-only">
                  <Trans>confere</Trans>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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

export function Methods() {
  return (
    <div id="metodos">
      <h3 className="text-[0.9375rem] font-medium text-tx">
        <Trans>Modelos de método no catálogo</Trans>
      </h3>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
        {FAMILIES.map((family) => (
          <li
            key={family.template}
            data-template={family.template}
            className="flex items-center gap-2 text-[0.9375rem] whitespace-nowrap text-tx"
          >
            <family.icon aria-hidden className="size-[1.125rem] shrink-0" />
            {i18n._(family.name)}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.875rem] leading-[1.6] text-tx-2">
        <Trans>Todos são rascunhos: o metrologista revisa e publica.</Trans>
      </p>
    </div>
  );
}

export function UncertaintySection({
  pointIndex,
  onChoose,
}: {
  pointIndex: number;
  onChoose: (index: number) => void;
}) {
  const point = POINTS[pointIndex] ?? POINTS[0];
  if (!point) return null;
  return (
    <Band id="incerteza" labelledBy="incerteza-title">
      <SectionHead
        id="incerteza-title"
        title={<Trans>Mude uma leitura e veja a incerteza mudar</Trans>}
      >
        <Trans>
          O motor que calcula os certificados refaz a conta aqui, no seu
          navegador.
        </Trans>
      </SectionHead>
      <div className="c-window mt-10 sm:mt-14">
        <PointPicker pointIndex={pointIndex} onChoose={onChoose} />
        <Calculator key={point.nominal} point={point} />
      </div>
      <Validation />
    </Band>
  );
}
