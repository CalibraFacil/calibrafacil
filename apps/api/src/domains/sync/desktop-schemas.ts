import { CreateAssetSchema } from "@calibra-facil/schemas";

export const DesktopCreateAssetSchema = CreateAssetSchema.extend({
  manufacturer: CreateAssetSchema.shape.manufacturer.nullable(),
  model: CreateAssetSchema.shape.model.nullable(),
  comments: CreateAssetSchema.shape.comments.nullable(),
  lastCalibrationDate: CreateAssetSchema.shape.lastCalibrationDate.nullable(),
  installedAt: CreateAssetSchema.shape.installedAt.nullable(),
  specifications: CreateAssetSchema.shape.specifications.nullable(),
});

export const DESKTOP_SERVICE_ORDER_NULLABLE_KEYS = [
  "clientContactSnapshot",
  "assetSnapshot",
] as const;

export function stripDesktopNullEntries(
  payload: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const cleaned = { ...payload };
  for (const key of keys) {
    if (cleaned[key] === null) delete cleaned[key];
  }
  return cleaned;
}
