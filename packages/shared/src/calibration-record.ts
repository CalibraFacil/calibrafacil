export const CALIBRATION_PHASE_MODES = [
  "before_and_after",
  "before_only",
  "after_only",
  "not_performed",
] as const;

export type CalibrationPhaseMode = (typeof CALIBRATION_PHASE_MODES)[number];

export function isCalibrationPhaseMode(
  mode: unknown,
): mode is CalibrationPhaseMode {
  return CALIBRATION_PHASE_MODES.some((candidate) => candidate === mode);
}

export const CALIBRATION_LOCATION_TYPES = [
  "customer_site",
  "lab",
  "other",
] as const;

export type CalibrationLocationType =
  (typeof CALIBRATION_LOCATION_TYPES)[number];

export type CalibrationLocationInput = {
  type: CalibrationLocationType;
  addressText: string;
  notes?: string | null;
};

export type CalibrationPhaseInput = {
  blocks: Record<
    string,
    {
      mode: CalibrationPhaseMode;
      reason?: string | null;
    }
  >;
};

export type CalibrationLocationSnapshot = {
  type: CalibrationLocationType;
  addressText: string;
  notes?: string | null;
  recordedAt: string;
  recordedBy: string;
};

export type CalibrationPhaseSnapshot = CalibrationPhaseInput & {
  recordedAt: string;
  recordedBy: string;
};
