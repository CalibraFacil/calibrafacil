/**
 * Readout: a measured value with its expanded uncertainty, coverage factor,
 * coverage probability and the decision-rule result.
 *
 * The UI re-presents engine output and never computes: every number arrives
 * formatted (pt-BR decimal comma, the engine's digits), so the readout shows
 * exactly what the engine returned. Geist Sans with tabular figures: the value
 * large and calm, U, k and the coverage probability as muted secondary text
 * (never hidden for the sake of calm, spec §7.2), the verdict as a status
 * badge.
 *
 * Kept light on purpose (React, `cn`, the status tones and the coss `Badge`):
 * the portal renders it in its initial graph.
 */

import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { LABEL_CLASS } from "./record-styles";
import { StatusBadge } from "./status-badge";

export type ReadoutUncertainty = {
  /** Expanded uncertainty U, formatted ("0,012"). */
  value: string;
  /** Unit of U when it differs from the value's unit (e.g. "%"). */
  unit?: string;
  /** Coverage factor k, formatted ("2,00"). */
  k?: string;
  /** Coverage probability, formatted with its sign ("95 %", "≈95 %"). */
  coverage?: string;
};

export type ReadoutDecision = {
  /** Tone of the verdict: ok = conforme, critical = não conforme, warning = indeterminado. */
  tone: SignalTone;
  /** Verdict text ("Conforme", "Não conforme", "Indeterminado (zona de guarda)"). */
  label: string;
  /** The rule applied ("Aceitação simples · tolerância ±0,050 bar"). */
  rule?: ReactNode;
  /** The comparison behind the verdict ("|0,005| ≤ 0,050"), a numeric reading in mono. */
  detail?: ReactNode;
};

export type ReadoutSize = "sm" | "md" | "lg";

export type ReadoutProps = Omit<ComponentProps<"div">, "children"> & {
  /** What the value is ("Erro", "Ponto 3 · 2,000 bar · prévia"). Names the group. */
  label: string;
  /** Whether the label is shown (lg/md) or only announced. Default: shown. */
  showLabel?: boolean;
  /** The value, formatted, with its sign when signed ("+0,005"). */
  value: string;
  /** Unit of the value ("bar", "°C", "rpm"). */
  unit?: string;
  uncertainty?: ReadoutUncertainty;
  decision?: ReadoutDecision;
  /** A line under the value ("Erro com 2 de 3 leituras", "Prévia: ..."). */
  caption?: ReactNode;
  /**
   * `lg` is the one hero number per screen (`text-readout`, 36/40), `md` a
   * panel value (24/32), `sm` one inline line
   * (`+0,005 ± 0,012 bar · k = 2,00 · 95 %`).
   */
  size?: ReadoutSize;
  /**
   * Announce changes politely (a live preview while readings are typed).
   * Off by default: a static readout must not chatter.
   */
  live?: boolean;
};

const VALUE_SIZE: Record<ReadoutSize, string> = {
  lg: "text-readout font-semibold",
  md: "font-semibold text-2xl leading-8 tracking-[-0.015em]",
  sm: "font-medium text-sm leading-5",
};

/**
 * A unit next to its value: muted, 2 px after it (X2). Only a display figure
 * (the Readout's `lg`/`md` value, 24 px and up) draws it at 0.75× the value's
 * size; at body size the unit keeps the text's size and is only muted, so
 * "°C", "%UR" or "hPa" never shrinks below legibility. The space between value
 * and unit stays in the text (copy, screen readers, tests read "22,4 °C") but
 * takes no width; the 2 px gap is the margin.
 */
const UNIT_CLASS = "ms-0.5 font-normal text-muted-foreground tracking-normal";

function Unit({
  children,
  scaled = false,
}: {
  children: ReactNode;
  /** 0.75× the value's size: display figures only. */
  scaled?: boolean;
}) {
  return (
    <span
      className={cn(UNIT_CLASS, scaled && "text-[0.75em]")}
      data-slot="quantity-unit"
    >
      <span className="sr-only"> </span>
      {children}
    </span>
  );
}

export type QuantityProps = Omit<ComponentProps<"span">, "children"> & {
  /** The value, formatted ("22,4", "+0,10006"). */
  value: ReactNode;
  /** Its unit ("°C", "g", "dias", "%"). None: the bare value. */
  unit?: ReactNode;
};

/**
 * A figure with its unit: the value in the foreground with tabular figures,
 * the unit muted at the same size (`22,4 °C`, `5 dias`, `86 %`). Size it with
 * the parent's font size; the unit follows. For table cells, KPI values and
 * result rows.
 */
export function Quantity({ value, unit, className, ...props }: QuantityProps) {
  return (
    <span
      className={cn(
        "whitespace-nowrap text-foreground tabular-nums",
        className,
      )}
      data-slot="quantity"
      {...props}
    >
      {value}
      {unit === undefined || unit === null || unit === "" ? null : (
        <Unit>{unit}</Unit>
      )}
    </span>
  );
}

/** "U = 0,012 bar · k = 2,00 · 95 %", the parts that were given. */
function uncertaintyParts(
  uncertainty: ReadoutUncertainty,
  unit: string | undefined,
): string[] {
  const uUnit = uncertainty.unit ?? unit;
  const parts = [`U = ${uncertainty.value}${uUnit ? ` ${uUnit}` : ""}`];
  if (uncertainty.k !== undefined) parts.push(`k = ${uncertainty.k}`);
  if (uncertainty.coverage !== undefined) parts.push(uncertainty.coverage);
  return parts;
}

type Part = { key: string; node: ReactNode };

/** "0,012 bar" with the unit muted, or the bare text without a unit. */
function withUnit(text: string, u: string | undefined): ReactNode {
  return u ? (
    <>
      {text}
      <Unit>{u}</Unit>
    </>
  ) : (
    text
  );
}

/**
 * The one-line form, in parts that wrap between each other but never inside:
 * ["+0,005 ± 0,012 bar", "k = 2,00", "95 %"]. When U has its own unit the
 * value keeps its unit first: "+0,005 bar ± 0,3 %". Units are muted (X2).
 */
function inlineParts(
  value: string,
  unit: string | undefined,
  uncertainty: ReadoutUncertainty | undefined,
): Part[] {
  if (uncertainty === undefined) {
    return [{ key: "value", node: withUnit(value, unit) }];
  }
  const ownUnit = uncertainty.unit !== undefined && uncertainty.unit !== unit;
  const head = ownUnit ? (
    <>
      {withUnit(value, unit)} ± {withUnit(uncertainty.value, uncertainty.unit)}
    </>
  ) : (
    withUnit(`${value} ± ${uncertainty.value}`, unit)
  );
  return [
    { key: "value", node: head },
    ...uncertaintyParts(uncertainty, unit)
      .slice(1)
      .map((part) => ({ key: part, node: part })),
  ];
}

/**
 * Parts separated by "·", wrapping only between parts. Each part carries its
 * leading dot in a 2ch slot and the row is shifted left under a clip, so a
 * wrapped line never starts (or ends) with "·" (the `PageMeta` technique).
 */
function Parts({ parts }: { parts: ReadonlyArray<Part> }) {
  return (
    <span className="block overflow-hidden">
      <span className="-ms-[2ch] flex flex-wrap">
        {parts.map((part) => (
          <span
            className="whitespace-nowrap"
            data-slot="readout-part"
            key={part.key}
          >
            <span
              aria-hidden="true"
              className="inline-block w-[2ch] text-center opacity-48"
            >
              ·
            </span>
            {part.node}
          </span>
        ))}
      </span>
    </span>
  );
}

/** The verdict: a coss status badge, tone dot plus text (colour never alone). */
export function DecisionPill({
  tone,
  label,
  className,
}: {
  tone: SignalTone;
  label: string;
  className?: string;
}) {
  return (
    <StatusBadge className={className} data-slot="decision-pill" tone={tone}>
      {label}
    </StatusBadge>
  );
}

export function Readout({
  label,
  showLabel = true,
  value,
  unit,
  uncertainty,
  decision,
  caption,
  size = "lg",
  live = false,
  className,
  ...props
}: ReadoutProps) {
  const liveProps: Pick<
    ComponentProps<"div">,
    "aria-live" | "aria-atomic"
  > = live ? { "aria-live": "polite", "aria-atomic": true } : {};

  if (size === "sm") {
    return (
      <div
        aria-label={label}
        className={cn(
          "inline-flex flex-wrap items-center gap-x-2 gap-y-1",
          className,
        )}
        data-size="sm"
        data-slot="readout"
        role="group"
        {...liveProps}
        {...props}
      >
        <span
          className={cn(
            "min-w-0 max-w-full text-foreground tabular-nums",
            VALUE_SIZE.sm,
          )}
        >
          <Parts parts={inlineParts(value, unit, uncertainty)} />
        </span>
        {decision === undefined ? null : (
          <DecisionPill label={decision.label} tone={decision.tone} />
        )}
      </div>
    );
  }

  return (
    <div
      aria-label={label}
      className={cn(
        "flex min-w-0 flex-col",
        size === "lg" ? "gap-4" : "gap-3",
        className,
      )}
      data-size={size}
      data-slot="readout"
      role="group"
      {...liveProps}
      {...props}
    >
      <div className="flex flex-col gap-1">
        {showLabel ? (
          <div aria-hidden="true" className={LABEL_CLASS}>
            {label}
          </div>
        ) : null}
        <div
          className={cn(
            "whitespace-nowrap text-foreground tabular-nums",
            VALUE_SIZE[size],
          )}
          data-slot="readout-value"
        >
          {value}
          {unit === undefined ? null : <Unit scaled>{unit}</Unit>}
        </div>
        {uncertainty === undefined ? null : (
          <div
            className="text-muted-foreground text-sm leading-5 tabular-nums"
            data-slot="readout-uncertainty"
          >
            <Parts
              parts={uncertaintyParts(uncertainty, unit).map((part) => ({
                key: part,
                node: part,
              }))}
            />
          </div>
        )}
        {caption === undefined ? null : (
          <div className="text-muted-foreground text-xs leading-4">
            {caption}
          </div>
        )}
      </div>
      {decision === undefined ? null : (
        <div className="flex flex-col gap-1.5" data-slot="readout-decision">
          <div className="flex flex-wrap items-center gap-2">
            <DecisionPill label={decision.label} tone={decision.tone} />
            {decision.detail === undefined ? null : (
              <span className="font-mono text-muted-foreground text-xs tabular-nums">
                {decision.detail}
              </span>
            )}
          </div>
          {decision.rule === undefined ? null : (
            <div className="text-muted-foreground text-xs leading-4">
              {decision.rule}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
