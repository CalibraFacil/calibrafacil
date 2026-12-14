export const RECORD_COMMENT_TYPES = [
  "calibration_job",
  "service_order",
  "asset",
  "reference_standard",
  "non_conformance",
  "corrective_action",
] as const;

export type RecordCommentType = (typeof RECORD_COMMENT_TYPES)[number];

export const RECORD_COMMENT_MAX_LENGTH = 4000;

export function isRecordCommentType(value: string): value is RecordCommentType {
  return RECORD_COMMENT_TYPES.some((type) => type === value);
}
