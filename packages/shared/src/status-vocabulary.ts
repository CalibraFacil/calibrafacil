export type SignalTone = "ok" | "critical" | "warning" | "info" | "neutral";

export const SIGNAL_TONES = [
  "ok",
  "critical",
  "warning",
  "info",
  "neutral",
] as const satisfies readonly SignalTone[];

import { translateUiText } from "./ui-text.js";

export type StatusPresentation = {
  label: string;
  tone: SignalTone;
  labelContext?: string;
};

export type StatusVocabulary<S extends string> = {
  readonly states: readonly S[];
  readonly presentation: Readonly<Record<S, StatusPresentation>>;
  label(state: S): string;
  tone(state: S): SignalTone;
  parse(value: unknown): S | null;
  is(value: unknown): value is S;
  require(value: unknown): S;
  readonly options: ReadonlyArray<{ value: S; label: string }>;
};

export function defineStatusVocabulary<S extends string>(
  states: readonly S[],
  presentation: Record<S, StatusPresentation>,
): StatusVocabulary<S> {
  const is = (value: unknown): value is S =>
    typeof value === "string" && states.some((state) => state === value);
  return {
    states,
    presentation,
    label: (state) =>
      translateUiText(
        presentation[state].label,
        presentation[state].labelContext,
      ),
    tone: (state) => presentation[state].tone,
    parse: (value) => (is(value) ? value : null),
    require: (value) => {
      if (is(value)) return value;
      throw new Error(`Unknown status: ${String(value)}`);
    },
    is,
    get options() {
      return states.map((value) => ({
        value,
        label: translateUiText(
          presentation[value].label,
          presentation[value].labelContext,
        ),
      }));
    },
  };
}

export function isOneOf<S extends string>(
  states: readonly S[],
  value: unknown,
): value is S {
  return states.some((state) => state === value);
}
