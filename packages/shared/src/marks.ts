export const MARK_STATUSES = [
  "available",
  "with_technician",
  "applied",
  "removed",
  "found_broken",
  "spoiled",
  "lost",
  "stolen",
  "returned",
  "cancelled",
] as const;
export type MarkStatus = (typeof MARK_STATUSES)[number];

export const MARK_CLOSED_STATUSES = [
  "spoiled",
  "lost",
  "stolen",
  "returned",
  "cancelled",
] as const satisfies readonly MarkStatus[];
export type MarkClosedStatus = (typeof MARK_CLOSED_STATUSES)[number];

export const MARK_ACCOUNTABILITY_STATUSES = [
  "pending",
  "reported",
  "not_required",
] as const;
export type MarkAccountabilityStatus =
  (typeof MARK_ACCOUNTABILITY_STATUSES)[number];

export const MARK_NOTICE_STATUSES = [
  "pending",
  "communicated",
  "dismissed",
] as const;
export type MarkNoticeStatus = (typeof MARK_NOTICE_STATUSES)[number];

export const SUPPLY_MODELS = [
  "authority_fee_slip",
  "approved_supplier",
  "accreditation_body",
  "authority_free",
  "own",
] as const;
export type SupplyModel = (typeof SUPPLY_MODELS)[number];

export function isSupplyModel(value: unknown): value is SupplyModel {
  return SUPPLY_MODELS.some((model) => model === value);
}

export const MARK_ROLES = [
  "repair",
  "sealing",
  "verification",
  "rejection",
] as const;
export type MarkRole = (typeof MARK_ROLES)[number];

export const MARK_TRACKINGS = ["serial", "count", "tool"] as const;
export type MarkTracking = (typeof MARK_TRACKINGS)[number];

export const MARK_ENTRY_ACTIONS = ["removed", "applied"] as const;
export type MarkEntryAction = (typeof MARK_ENTRY_ACTIONS)[number];

export const MARK_ENTRY_ORIGINS = [
  "own_stock",
  "own_unlisted",
  "other",
] as const;
export type MarkEntryOrigin = (typeof MARK_ENTRY_ORIGINS)[number];

export const MARK_FOUND_CONDITIONS = [
  "intact",
  "broken",
  "illegible",
  "absent",
] as const;
export type MarkFoundCondition = (typeof MARK_FOUND_CONDITIONS)[number];

export const MARK_NUMBER_MISSING_REASONS = [
  "illegible",
  "absent",
  "not_numbered",
] as const;
export type MarkNumberMissingReason =
  (typeof MARK_NUMBER_MISSING_REASONS)[number];

export const MARK_CONTROL_STUB_PLACES = [
  "service_order",
  "instrument",
] as const;
export type MarkControlStubPlace = (typeof MARK_CONTROL_STUB_PLACES)[number];

export const MARK_ENTRY_SOURCES = ["cloud", "desktop"] as const;
export type MarkEntrySource = (typeof MARK_ENTRY_SOURCES)[number];

export const MARK_SPOIL_REASONS = [
  "damaged",
  "application_error",
  "manufacturing_defect",
  "other",
] as const;
export type MarkSpoilReason = (typeof MARK_SPOIL_REASONS)[number];

export const MARK_NOTICE_KINDS = [
  "seal_not_intact",
  "irregularity",
  "rejection_mark_present",
] as const;
export type MarkNoticeKind = (typeof MARK_NOTICE_KINDS)[number];

export const MARK_HANDOVER_METHODS = ["picked_up", "posted"] as const;
export type MarkHandoverMethod = (typeof MARK_HANDOVER_METHODS)[number];

export const MARK_DELIVERY_WARNINGS = [
  "repair_mark_missing",
  "removed_marks_undeclared",
] as const;
export type MarkDeliveryWarning = (typeof MARK_DELIVERY_WARNINGS)[number];

export const MARK_JOB_NOT_APPLICABLE_REASONS = [
  "not_legal",
  "no_authorization",
  "category_not_covered",
] as const;
export type MarkJobNotApplicableReason =
  (typeof MARK_JOB_NOT_APPLICABLE_REASONS)[number];

export const MARK_SEALING_POINT_SOURCES = ["approval", "laboratory"] as const;
export type MarkSealingPointSource =
  (typeof MARK_SEALING_POINT_SOURCES)[number];

export const MAX_MARK_LOT_SIZE = 5000;

export const MARK_CLOSE_COMMANDS = [
  "spoil",
  "lose",
  "report_stolen",
  "return_to_authority",
  "cancel",
] as const;
export type MarkCloseCommand = (typeof MARK_CLOSE_COMMANDS)[number];
