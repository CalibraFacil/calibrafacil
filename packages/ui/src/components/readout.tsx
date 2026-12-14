import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { LABEL_CLASS } from "./record-styles";
import { StatusBadge } from "./status-badge";

export type ReadoutUncertainty = {
  value: string;
  unit?: string;
  k?: string;
  coverage?: string;
};

export type ReadoutDecision = {
  tone: SignalTone;
  label: string;
  rule?: ReactNode;
  detail?: ReactNode;
};

export type ReadoutSize = "sm" | "md" | "lg";

export type ReadoutProps = Omit<ComponentProps<"div">, "children"> & {
  label: string;
  showLabel?: boolean;
  value: string;
  unit?: string;
  uncertainty?: ReadoutUncertainty;
  decision?: ReadoutDecision;
  caption?: ReactNode;
  size?: ReadoutSize;
  live?: boolean;
};

const VALUE_SIZE: Record<ReadoutSize, string> = {
  lg: "text-readout font-semibold",
  md: "font-semibold text-2xl leading-8 tracking-[-0.015em]",
  sm: "font-medium text-sm leading-5",
};

const UNIT_CLASS = "ms-0.5 font-normal text-muted-foreground tracking-normal";

function Unit({
  children,
  scaled = false,
}: {
  children: ReactNode;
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
  value: ReactNode;
  unit?: ReactNode;
};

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
