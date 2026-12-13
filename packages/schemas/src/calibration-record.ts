import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import {
  CALIBRATION_LOCATION_TYPES,
  CALIBRATION_PHASE_MODES,
} from "@calibra-facil/shared/calibration-record";
import { isRecord } from "@calibra-facil/shared/record";
import { z } from "zod";
/**
 * The calibration record a submit must carry: where the work was done, and a
 * written reason for every phase block that was not performed.
 *
 * One rule, called by every place that submits: the cloud's submit command
 * (the lab app, the public API and the desktop sync apply), the desktop's
 * local database and the local server. Taking `unknown` keeps it usable on the
 * cloud's typed snapshots and on the JSON the desktop reads back from SQLite
 * without a cast.
 */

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

/** The first thing wrong with the record a submit carries, or null. */
export function validateCalibrationRecordForSubmit(record: {
  location: unknown;
  phases: unknown;
}): string | null {
  return (
    validateCalibrationLocationForSubmit(record.location) ??
    validateCalibrationPhasesForSubmit(record.phases)
  );
}

/**
 * The version a desktop build stamps on every execution event it writes
 * (`executionPayloadVersion`) once its own submit enforces the rule above.
 *
 * It is how the cloud tells a legacy event from a new one. Builds before this
 * one wrote no version; they also always wrote `calibrationLocationSnapshot`
 * (null when nothing had been recorded), so neither the key's absence nor an
 * explicit null identifies them. A positive stamp does: it is only ever written
 * by a build that refused to submit without the record.
 *
 * The legacy exemption ends once the cloud enforces a minimum desktop version
 * (`SYNC_MIN_DESKTOP_VERSION`; see DEPLOYMENT.md): from then on an unstamped
 * submit is held to the rule like every other.
 */
export const DESKTOP_EXECUTION_PAYLOAD_VERSION = 2;

/**
 * Whether the cloud must hold a desktop submit event to the calibration record
 * rule. False for the events a build that predates it left in the outbox: those
 * are applied as before instead of being dead-lettered on upgrade.
 */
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

/**
 * What a job froze about the calibration, as it is stored on the job and as a
 * desktop pushes it. Unlike the `*Input` schemas the request bodies use, nothing
 * is trimmed or defaulted: this proves a value that already is a record.
 */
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
