import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import {
  CALIBRATION_LOCATION_TYPES,
  CALIBRATION_PHASE_MODES,
} from "@calibra-facil/shared/calibration-record";
import { isRecord } from "@calibra-facil/shared/record";
import { z } from "zod";

export function validateCalibrationLocationForSubmit(
  snapshot: unknown,
): string | null {
  if (!isRecord(snapshot))
    return translateUiText(uiText("Local da calibração é obrigatório"));
  if (
    snapshot.type !== "customer_site" &&
    snapshot.type !== "lab" &&
    snapshot.type !== "other"
  ) {
    return translateUiText(uiText("Tipo de local da calibração é inválido"));
  }
  if (
    typeof snapshot.addressText !== "string" ||
    !snapshot.addressText.trim()
  ) {
    return translateUiText(
      uiText("Endereço/local da calibração é obrigatório"),
    );
  }
  return null;
}

export function validateCalibrationPhasesForSubmit(
  snapshot: unknown,
): string | null {
  if (!isRecord(snapshot) || !isRecord(snapshot.blocks)) return null;

  for (const [blockKey, block] of Object.entries(snapshot.blocks)) {
    if (!isRecord(block) || block.mode !== "not_performed") continue;
    if (typeof block.reason !== "string" || !block.reason.trim()) {
      return `Informe o motivo para não executar o bloco ${blockKey}`;
    }
  }
  return null;
}

export function validateCalibrationRecordForSubmit(record: {
  location: unknown;
  phases: unknown;
}): string | null {
  return (
    validateCalibrationLocationForSubmit(record.location) ??
    validateCalibrationPhasesForSubmit(record.phases)
  );
}

export const DESKTOP_EXECUTION_PAYLOAD_VERSION = 2;

export function desktopEventCarriesCalibrationRecordRule(
  payload: Record<string, unknown>,
): boolean {
  const version = payload.executionPayloadVersion;
  return (
    typeof version === "number" &&
    Number.isInteger(version) &&
    version >= DESKTOP_EXECUTION_PAYLOAD_VERSION
  );
}

export const CalibrationLocationSnapshotSchema = z.object({
  type: z.enum(CALIBRATION_LOCATION_TYPES),
  addressText: z.string(),
  notes: z.string().nullable().optional(),
  recordedAt: z.string(),
  recordedBy: z.string(),
});

export const CalibrationPhaseSnapshotSchema = z.object({
  blocks: z.record(
    z.string(),
    z.object({
      mode: z.enum(CALIBRATION_PHASE_MODES),
      reason: z.string().nullable().optional(),
    }),
  ),
  recordedAt: z.string(),
  recordedBy: z.string(),
});

const EnvironmentalRangeSchema = z.object({ min: z.number(), max: z.number() });

export const EnvironmentalSnapshotSchema = z.object({
  temperature: z.number().nullable(),
  humidity: z.number().nullable(),
  pressure: z.number().nullable(),
  recordedAt: z.string(),
  recordedBy: z.string(),
  limits: z
    .object({
      temperature: EnvironmentalRangeSchema.optional(),
      humidity: EnvironmentalRangeSchema.optional(),
      pressure: EnvironmentalRangeSchema.optional(),
    })
    .nullable(),
  withinLimits: z.boolean(),
  outOfLimitsJustification: z.string().nullable(),
});
