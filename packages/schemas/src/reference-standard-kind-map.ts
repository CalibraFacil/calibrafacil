import type { QuantityKind } from "@calibra-facil/shared/units";

import type { ReferenceStandardKind } from "./reference-standard-kind";

export const REFERENCE_STANDARD_QUANTITY_KINDS = {
  mass_single: ["mass"],
  mass_set: ["mass"],
  thermohygrometer: ["temperature", "humidity"],
  thermometer: ["temperature"],
  hygrometer: ["humidity"],
  barometer: ["pressure"],
  manometer: ["pressure"],
  dimensional: ["length"],
  electrical: ["voltage", "current", "resistance"],
  time_frequency: ["time", "frequency"],
  volume: ["volume"],
  force_torque: ["force", "torque"],
  rpm: ["frequency"],
  generic_scalar: [],
  generic_multi_channel: [],
} as const satisfies Record<ReferenceStandardKind, readonly QuantityKind[]>;

export function quantityKindForReferenceStandardKind(
  kind: ReferenceStandardKind,
): readonly QuantityKind[] {
  return REFERENCE_STANDARD_QUANTITY_KINDS[kind];
}
