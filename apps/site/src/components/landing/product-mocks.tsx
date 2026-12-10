import type { ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  CloudOffIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";

import {
  AnalyticalBalanceIcon,
  DigitalSignatureIcon,
  EnvironmentalConditionsIcon,
  MassStandardSetIcon,
  UncertaintyBudgetIcon,
} from "@calibra-facil/ui/metrology-icons";
import { StatusBadge } from "@calibra-facil/ui/status-badge";
import { cn } from "@calibra-facil/ui/utils";

import {
  BUDGET,
  BUDGET_POINT,
  ENGINE_VERSION,
  INPUT_FINGERPRINT,
  POINTS,
  fixed,
  grams,
  share,
  signed,
} from "./calibration-example";
import { Nowrap } from "./citation";
import { Bench, MockLabel, MockWindow } from "./mock";

/*
 * One illustration per product surface. The execution table, the budget and
 * the certificate all show the same calibration, whose numbers come from the
 * math engine (see calibration-example.ts).
 */

const NUMERIC = "font-mono tabular-nums";

/** "0,23 mg" style: the expanded uncertainty to two decimals of a mg. */
const mg2 = (value: number) => fixed(value, 2);

// --- 01 Execution ------------------------------------------------------------

export function ExecutionMock() {
  return (
    <Bench label="Tela de execução de uma calibração de balança: por ponto, a indicação, o erro, a incerteza expandida e o fator k; o padrão vinculado, válido; a tentativa de vincular um padrão com certificado vencido, recusada; e as condições ambientais dentro dos limites do laboratório.">
      <MockWindow
        title="Calibrações / CAL-2026-0231 / Execução"
        trailing={
          <StatusBadge tone="info" className="shrink-0">
            Em execução
          </StatusBadge>
        }
      >
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary">
            <HugeiconsIcon icon={AnalyticalBalanceIcon} className="size-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-foreground">
              Balança analítica · 220 g / 0,1 mg
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              <span className="hidden sm:inline">Farmacêutica Ipê Roxo · </span>
              Método NAWI (<Nowrap>EURAMET cg-18</Nowrap>)
            </span>
          </span>
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="px-4 py-2 font-medium">Ponto</th>
              <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
                Indicação (g)
              </th>
              <th className="px-3 py-2 text-right font-medium">Erro (mg)</th>
              <th className="px-3 py-2 text-right font-medium">
                <i className="font-serif">U</i> (mg)
              </th>
              <th className="py-2 pr-4 pl-3 text-right font-medium">
                <i className="font-serif">k</i>
              </th>
            </tr>
          </thead>
          <tbody>
            {POINTS.map((point) => {
              const current = point === BUDGET_POINT;
              return (
                <tr
                  key={point.nominal}
                  className={cn("border-t", current && "bg-primary/5")}
                >
                  <td
                    className={cn(
                      NUMERIC,
                      "px-4 py-2 font-medium whitespace-nowrap text-foreground",
                    )}
                  >
                    {current ? (
                      <span className="mr-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" />
                    ) : null}
                    {point.nominal} g
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "hidden px-3 py-2 text-right whitespace-nowrap text-muted-foreground sm:table-cell",
                    )}
                  >
                    {grams(point.indication)}
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "px-3 py-2 text-right text-foreground",
                    )}
                  >
                    {signed(point.error, 2)}
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "px-3 py-2 text-right",
                      current
                        ? "font-semibold text-primary"
                        : "text-foreground",
                    )}
                  >
                    {mg2(point.expanded)}
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "py-2 pr-4 pl-3 text-right text-muted-foreground",
                    )}
                  >
                    {fixed(point.k, 2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="grid gap-px border-t bg-border sm:grid-cols-[1.4fr_1fr]">
          <div className="bg-card px-4 py-3">
            <MockLabel>Padrões vinculados</MockLabel>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-foreground">
                <HugeiconsIcon
                  icon={MassStandardSetIcon}
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="truncate">
                  Jogo de pesos E2{" "}
                  <span className="font-mono text-muted-foreground">
                    PAD-014
                  </span>
                </span>
              </span>
              <StatusBadge tone="ok">Válido</StatusBadge>
            </div>
          </div>
          <div className="bg-card px-4 py-3">
            <MockLabel>Condições ambientais</MockLabel>
            <div className="mt-2 flex items-center gap-2 text-xs text-foreground">
              <HugeiconsIcon
                icon={EnvironmentalConditionsIcon}
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className={NUMERIC}>20,4 °C · 48 %UR</span>
            </div>
            <p className="mt-1.5 text-[0.6875rem] text-success-foreground">
              Dentro dos limites do laboratório
            </p>
          </div>
        </div>

        {/* The refused attempt: never in the linked list, only as a refusal. */}
        <div className="flex items-start gap-2 border-t bg-destructive/5 px-4 py-2.5 text-[0.6875rem]">
          <HugeiconsIcon
            icon={CancelCircleIcon}
            className="mt-px size-3.5 shrink-0 text-destructive-foreground"
          />
          <span className="text-foreground">
            <span className="font-mono">PAD-009</span> recusado: certificado
            vencido.{" "}
            <span className="text-muted-foreground">
              O padrão não entra na calibração.
            </span>
          </span>
        </div>
      </MockWindow>
    </Bench>
  );
}

// --- 02 Uncertainty budget ---------------------------------------------------

/** u(δI_rep), typeset as the GUM writes it: italic symbols, real subscripts. */
function GumSymbol({ symbol }: { symbol: readonly [string, string] }) {
  const [base, subscript] = symbol;
  return (
    <span className="font-serif whitespace-nowrap">
      <i>u</i>(<i>{base}</i>
      <sub className="text-[0.75em]">{subscript}</sub>)
    </span>
  );
}

// The result line, typeset as the GUM writes it.
const RESULT: {
  key: string;
  label: ReactNode;
  value: string;
  strong?: boolean;
}[] = [
  {
    key: "uc",
    label: (
      <>
        <i>u</i>
        <sub>c</sub>
      </>
    ),
    value: `${fixed(BUDGET_POINT.uc, 3)} mg`,
  },
  {
    key: "veff",
    label: (
      <>
        <i>ν</i>
        <sub>eff</sub>
      </>
    ),
    value: fixed(Math.floor(BUDGET_POINT.veff), 0),
  },
  {
    key: "k",
    label: (
      <>
        <i>k</i> (<i>p</i> ≈ 95,45 %)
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
    value: `${mg2(BUDGET_POINT.expanded)} mg`,
    strong: true,
  },
];

const LARGEST_SHARE = Math.max(
  ...BUDGET.map((component) => share(component, BUDGET_POINT.uc)),
);

export function BudgetMock() {
  const { uc } = BUDGET_POINT;
  return (
    <Bench
      label={`Orçamento de incerteza do ponto de 200 g pelo modelo E = I − m_ref: sete componentes com tipo, distribuição (ou incerteza-padrão informada), graus de liberdade, incerteza-padrão e contribuição relativa; incerteza combinada ${fixed(uc, 3)} mg, ${fixed(Math.floor(BUDGET_POINT.veff), 0)} graus de liberdade efetivos, k igual a ${fixed(BUDGET_POINT.k, 2)} para probabilidade de abrangência de 95,45 % e incerteza expandida de ${mg2(BUDGET_POINT.expanded)} mg.`}
    >
      <MockWindow
        className="max-w-[60rem]"
        title={
          <>
            <span className="hidden sm:inline">CAL-2026-0231 / Ponto </span>
            200 g / Orçamento
            <span className="hidden sm:inline"> de incerteza</span>
          </>
        }
        trailing={
          <span className="hidden shrink-0 font-mono text-[0.625rem] text-muted-foreground sm:inline">
            GUM · JCGM&nbsp;100
          </span>
        }
      >
        <div className="flex items-center gap-2 border-b px-3 py-2.5 text-xs text-muted-foreground sm:px-4">
          <HugeiconsIcon
            icon={UncertaintyBudgetIcon}
            className="size-4 shrink-0 text-primary"
          />
          <span className="font-serif text-sm whitespace-nowrap text-foreground">
            <i>E</i> = <i>I</i> − <i>m</i>
            <sub className="text-[0.75em]">ref</sub>
          </span>
          <span className="hidden truncate sm:inline">
            · <Nowrap>EURAMET cg-18</Nowrap> §7.1, componentes somados em
            quadratura (§7.1.3)
          </span>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-2 pr-2 pl-3 font-medium sm:pl-4">Componente</th>
              <th className="px-1.5 py-2 text-center font-medium">Tipo</th>
              <th className="hidden px-2 py-2 font-medium md:table-cell">
                Distribuição
              </th>
              <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">
                <i className="font-serif">ν</i>
              </th>
              <th className="px-2 py-2 text-right font-medium whitespace-nowrap">
                <i className="font-serif">u</i> (mg)
              </th>
              <th className="py-2 pr-3 pl-2 text-right font-medium sm:w-[30%] sm:pr-4 sm:text-left">
                <span className="sm:hidden">%</span>
                <span className="hidden sm:inline">Contribuição</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {BUDGET.map((component) => {
              const percent = share(component, uc);
              return (
                <tr key={component.key} className="border-t">
                  <td className="py-2 pr-2 pl-3 leading-snug text-foreground sm:pl-4">
                    {component.source}{" "}
                    <span className="ml-1 hidden text-muted-foreground sm:inline">
                      <GumSymbol symbol={component.symbol} />
                    </span>
                  </td>
                  <td className="px-1.5 py-2 text-center">
                    <span
                      className={cn(
                        "inline-flex size-5 items-center justify-center rounded font-mono text-[0.625rem] font-semibold",
                        component.type === "A"
                          ? "bg-primary/10 text-primary"
                          : "bg-foreground/6 text-foreground/80",
                      )}
                    >
                      {component.type}
                    </span>
                  </td>
                  <td className="hidden px-2 py-2 whitespace-nowrap text-muted-foreground md:table-cell">
                    {component.distribution ?? (
                      <>
                        <i className="font-serif">u</i> informada
                      </>
                    )}
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "hidden px-2 py-2 text-right text-muted-foreground sm:table-cell",
                    )}
                  >
                    {Number.isFinite(component.dof) ? component.dof : "∞"}
                  </td>
                  <td
                    className={cn(
                      NUMERIC,
                      "px-2 py-2 text-right text-foreground",
                    )}
                  >
                    {fixed(component.u, 3)}
                  </td>
                  <td className="py-2 pr-3 pl-2 sm:pr-4">
                    <span className="flex items-center justify-end gap-2">
                      <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/6 sm:block">
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{
                            width: `${(percent / LARGEST_SHARE) * 100}%`,
                          }}
                        />
                      </span>
                      <span
                        className={cn(
                          NUMERIC,
                          "shrink-0 text-right text-[0.6875rem] whitespace-nowrap text-muted-foreground sm:w-12",
                        )}
                      >
                        {fixed(percent, 1)} %
                      </span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-4">
          {RESULT.map((item) => (
            <div key={item.key} className="bg-card px-3 py-3 sm:px-4">
              <dt className="font-serif text-sm whitespace-nowrap text-muted-foreground [&_sub]:text-[0.6875rem]">
                {item.label}
              </dt>
              <dd
                className={cn(
                  NUMERIC,
                  "mt-1 text-base",
                  item.strong
                    ? "font-semibold text-primary"
                    : "text-foreground",
                )}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="flex items-center justify-between gap-3 border-t px-3 py-2 font-mono text-[0.625rem] text-muted-foreground sm:px-4">
          <span className="truncate">
            entradas sha256 {INPUT_FINGERPRINT.slice(0, 8)}…
            {INPUT_FINGERPRINT.slice(-6)}
          </span>
          <span className="shrink-0">motor {ENGINE_VERSION}</span>
        </div>
      </MockWindow>
    </Bench>
  );
}

// --- 03 Certificate ----------------------------------------------------------

/** A fixed, QR-looking pattern: 21 modules square with the three finders. */
function QrGlyph({ className }: { className?: string }) {
  const size = 21;
  const cells: { x: number; y: number }[] = [];
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (inFinder(x, y)) continue;
      // A deterministic scatter, so server and client render the same.
      if ((x * 7 + y * 13 + x * y) % 5 < 2) cells.push({ x, y });
    }
  }
  const finders = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ];
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} aria-hidden>
      {finders.map(([fx = 0, fy = 0]) => (
        <g key={`${fx}-${fy}`} fill="currentColor">
          <path
            fillRule="evenodd"
            d={`M${fx} ${fy}h7v7h-7zM${fx + 1} ${fy + 1}v5h5v-5z`}
          />
          <rect x={fx + 2} y={fy + 2} width={3} height={3} />
        </g>
      ))}
      {cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width={1}
          height={1}
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

// The rows of the public verification page's verdict, with its labels
// (apps/portal/src/features/verification/verification-page.tsx), for a
// certificate signed on a server with a time-stamp authority (ACT) configured
// and whose CRL could be fetched: the page shows "Carimbo do tempo" and
// "Revogação (LCR)" only when they apply.
const CHECKS: { label: string; hint?: string }[] = [
  { label: "Conteúdo" },
  { label: "Assinatura" },
  { label: "Cadeia ICP-Brasil" },
  { label: "Validade" },
  // As the portal shows it: the shared formatInstant(time, "date-time").
  { label: "Carimbo do tempo", hint: "14/08/2026, 10:42" },
  { label: "Revogação (LCR)" },
];

export function CertificateMock() {
  return (
    <Bench
      className="items-start"
      label="Certificado de calibração em PDF com o erro, a incerteza expandida e o fator k de cada ponto, a probabilidade de abrangência, o bloco de assinatura digital ICP-Brasil e o QR code; ao lado, a página pública de verificação confere conteúdo, assinatura, cadeia ICP-Brasil, validade, carimbo do tempo e revogação."
    >
      <div className="relative w-full max-w-[460px] pb-[8.75rem] sm:pb-[8.25rem]">
        {/* The PDF page. */}
        <div className="site-window rounded-md px-5 pt-5 pb-10 text-[0.6875rem] sm:px-6">
          <div className="flex items-start justify-between gap-3 border-b pb-3">
            <span>
              <span className="block text-xs font-semibold text-foreground">
                Laboratório Modelo
              </span>
              <span className="block text-muted-foreground">
                Laboratório de calibração
              </span>
            </span>
            <span className="shrink-0 text-right">
              <MockLabel className="whitespace-nowrap">
                Certificado nº
              </MockLabel>
              <span
                className={cn(
                  NUMERIC,
                  "block text-xs font-semibold text-foreground",
                )}
              >
                LRM-0231/26
              </span>
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-b py-3">
            {[
              ["Cliente", "Farmacêutica Ipê Roxo"],
              ["Instrumento", "Balança analítica"],
              ["Calibrado em", "12/08/2026"],
              ["Emitido em", "14/08/2026"],
            ].map(([term, value]) => (
              <div key={term} className="min-w-0">
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="truncate text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <table className="mt-2 w-full text-left">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Nominal</th>
                <th className="py-1 text-right font-medium">Erro (mg)</th>
                <th className="py-1 text-right font-medium">
                  <i className="font-serif">U</i> (mg)
                </th>
                <th className="py-1 text-right font-medium">
                  <i className="font-serif">k</i>
                </th>
              </tr>
            </thead>
            <tbody className={cn(NUMERIC, "text-foreground")}>
              {POINTS.map((point) => (
                <tr key={point.nominal} className="border-t">
                  <td className="py-1">{point.nominal} g</td>
                  <td className="py-1 text-right">{signed(point.error, 2)}</td>
                  <td className="py-1 text-right">{mg2(point.expanded)}</td>
                  <td className="py-1 text-right">{fixed(point.k, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 leading-snug text-muted-foreground">
            <span className="font-serif whitespace-nowrap">
              <i>U</i> = <i>k</i>·<i>u</i>
              <sub>c</sub>
            </span>
            , para uma probabilidade de abrangência de aproximadamente 95,45 %;{" "}
            <i className="font-serif">k</i> pela distribuição <i>t</i> de
            Student com os graus de liberdade efetivos de cada ponto.
          </p>
          <div className="mt-3 flex items-end justify-between gap-3 border-t pt-3">
            <span className="flex items-center gap-2">
              <HugeiconsIcon
                icon={DigitalSignatureIcon}
                className="size-5 shrink-0 text-primary"
              />
              <span>
                <span className="block font-medium text-foreground">
                  Carla Menezes · Signatária
                </span>
                <span className="block text-muted-foreground">
                  {/* Under 380 px the two do not fit on one line: the
                      credential takes its own, without the separator. */}
                  Assinado digitalmente
                  <span className="max-[379px]:hidden"> · </span>
                  <span className="whitespace-nowrap max-[379px]:block">
                    ICP-Brasil A1
                  </span>
                </span>
              </span>
            </span>
            <QrGlyph className="size-11 shrink-0 text-foreground" />
          </div>
        </div>

        {/* The public verification page, over the corner. */}
        <div className="site-window absolute right-0 bottom-0 w-[88%] sm:-right-6 sm:w-[62%]">
          <div className="flex items-center gap-2 border-b px-3.5 py-2.5">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              className="size-4 shrink-0 text-success"
            />
            <span className="text-xs font-semibold text-foreground">
              Certificado autêntico
            </span>
          </div>
          <dl className="space-y-0.5 px-3.5 py-2 text-[0.6875rem]">
            {CHECKS.map((check) => (
              <div key={check.label} className="flex items-center gap-2">
                <dt className="whitespace-nowrap text-muted-foreground">
                  {check.label}
                </dt>
                {/* The hint is part of the value, as on the portal's page. */}
                <dd className="ml-auto flex min-w-0 items-center gap-2">
                  {check.hint ? (
                    <span
                      className={cn(
                        NUMERIC,
                        "hidden min-w-0 truncate text-[0.625rem] text-muted-foreground sm:inline",
                      )}
                    >
                      {check.hint}
                    </span>
                  ) : null}
                  {/* A space for the text, which flex layout ignores. */}{" "}
                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-success-foreground">
                    <HugeiconsIcon
                      icon={CheckmarkCircle02Icon}
                      className="size-3"
                    />
                    OK
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Bench>
  );
}

// --- 04 Client portal --------------------------------------------------------

const PORTAL_TILES = [
  { label: "Em dia", value: "42", tone: "ok" },
  { label: "Vencem em 30 dias", value: "5", tone: "warning" },
  { label: "Vencidos", value: "1", tone: "critical" },
] as const;

const PORTAL_ROWS = [
  {
    name: "Paquímetro digital 150 mm",
    tag: "MET-0112",
    due: "Vencido há 3 dias",
    tone: "critical",
    status: "Vencido",
  },
  {
    name: "Manômetro 0–10 bar",
    tag: "MAN-0044",
    due: "Vence em 9 dias",
    tone: "warning",
    status: "A vencer",
  },
  {
    name: "Termo-higrômetro",
    tag: "TH-0007",
    due: "Vence em 21 dias",
    tone: "warning",
    status: "A vencer",
  },
  {
    name: "Balança 30 kg",
    tag: "BAL-0019",
    due: "Próxima em mar/2027",
    tone: "ok",
    status: "Em dia",
  },
] as const;

const TILE_VALUE = {
  ok: "text-success-foreground",
  warning: "text-warning-foreground",
  critical: "text-destructive-foreground",
} as const;

export function PortalMock() {
  return (
    <Bench label="Portal do cliente: contagem de equipamentos em dia, a vencer em 30 dias e vencidos, e a lista de equipamentos com vencimento, status e acesso ao certificado.">
      <MockWindow
        title="portal.laboratoriomodelo.com.br"
        trailing={
          <span className="hidden shrink-0 rounded-md bg-primary px-2 py-1 text-[0.625rem] font-medium text-primary-foreground sm:inline">
            Solicitar calibração
          </span>
        }
      >
        <div className="border-b px-4 py-3">
          <MockLabel>Metalúrgica Horizonte Azul</MockLabel>
          <p className="mt-0.5 text-sm font-semibold text-foreground">
            Seus equipamentos
          </p>
        </div>
        <div className="grid grid-cols-3 gap-px border-b bg-border">
          {PORTAL_TILES.map((tile) => (
            <div key={tile.label} className="bg-card px-4 py-3">
              <MockLabel className="line-clamp-1">{tile.label}</MockLabel>
              <p
                className={cn(
                  NUMERIC,
                  "mt-1 text-2xl font-semibold",
                  TILE_VALUE[tile.tone],
                )}
              >
                {tile.value}
              </p>
            </div>
          ))}
        </div>
        <ul className="divide-y text-xs">
          {PORTAL_ROWS.map((row) => (
            <li
              key={row.tag}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">
                  {row.name}
                </span>
                <span className="block truncate text-muted-foreground">
                  <span className="font-mono">{row.tag}</span> · {row.due}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
                <span className="hidden font-mono text-[0.625rem] text-primary sm:inline">
                  PDF
                </span>
              </span>
            </li>
          ))}
        </ul>
      </MockWindow>
    </Bench>
  );
}

// --- 05 Desktop, offline -----------------------------------------------------

const OUTBOX = [
  { what: "Leituras · CAL-2026-0244", when: "há 12 min" },
  { what: "Condições ambientais · CAL-2026-0244", when: "há 12 min" },
  { what: "Novo equipamento · Paquímetro 300 mm", when: "há 40 min" },
];

export function DesktopMock() {
  return (
    <Bench label="Aplicativo desktop sem conexão: aviso de modo offline e a fila de saída com três alterações que serão sincronizadas quando a internet voltar.">
      <MockWindow
        title="CalibraFácil Desktop · Visita em campo"
        trailing={
          <StatusBadge tone="warning" className="shrink-0">
            Offline
          </StatusBadge>
        }
      >
        <div className="flex items-start gap-3 border-b bg-warning/6 px-4 py-3">
          <HugeiconsIcon
            icon={CloudOffIcon}
            className="mt-0.5 size-4 shrink-0 text-warning"
          />
          <span className="text-xs">
            <span className="block font-medium text-foreground">
              Sem conexão. Você continua trabalhando.
            </span>
            <span className="block text-muted-foreground">
              As alterações ficam no computador e sincronizam ao reconectar.
            </span>
          </span>
        </div>
        <div className="px-4 pt-3 pb-1">
          <MockLabel>Fila de saída · 3</MockLabel>
        </div>
        <ul className="divide-y text-xs">
          {OUTBOX.map((item) => (
            <li
              key={item.what}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="size-1.5 shrink-0 rounded-full bg-warning" />
                <span className="truncate text-foreground">{item.what}</span>
              </span>
              <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">
                {item.when}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-[0.6875rem] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <HugeiconsIcon icon={RefreshIcon} className="size-3.5" />
            Última sincronização 08:14
          </span>
          <span className="font-mono">SQLite local</span>
        </div>
      </MockWindow>
    </Bench>
  );
}
