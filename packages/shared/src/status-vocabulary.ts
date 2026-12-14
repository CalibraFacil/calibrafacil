import { translateUiText } from "./ui-text.js";

export type SignalTone = "ok" | "critical" | "warning" | "info" | "neutral";

export const SIGNAL_TONES = [
  "ok",
  "critical",
  "warning",
  "info",
  "neutral",
] as const satisfies readonly SignalTone[];

export const STATUS_GLYPHS = [
  "planned",
  "open",
  "progress",
  "review",
  "waiting",
  "steady",
  "paused",
  "done",
  "returned",
  "refused",
  "canceled",
  "failed",
] as const;

export type StatusGlyph = (typeof STATUS_GLYPHS)[number];

const GLYPH_BY_TONE: Record<SignalTone, StatusGlyph> = {
  ok: "done",
  critical: "failed",
  warning: "review",
  info: "progress",
  neutral: "planned",
};

export function defaultGlyphForTone(tone: SignalTone): StatusGlyph {
  return GLYPH_BY_TONE[tone];
}

export type StatusPresentation = {
  label: string;
  tone: SignalTone;
  glyph?: StatusGlyph;
  labelContext?: string;
};

export type StatusVocabulary<S extends string> = {
  readonly states: readonly S[];
  readonly presentation: Readonly<Record<S, StatusPresentation>>;
  label(state: S): string;
  tone(state: S): SignalTone;
  glyph(state: S): StatusGlyph;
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
    glyph: (state) =>
      presentation[state].glyph ??
      defaultGlyphForTone(presentation[state].tone),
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
