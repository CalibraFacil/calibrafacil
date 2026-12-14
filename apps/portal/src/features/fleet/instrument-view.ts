const INSTRUMENT_VIEWS = ["calendar", "reliability"] as const;
export type InstrumentView = (typeof INSTRUMENT_VIEWS)[number];

export function isInstrumentView(value: unknown): value is InstrumentView {
  return INSTRUMENT_VIEWS.some((view) => view === value);
}
