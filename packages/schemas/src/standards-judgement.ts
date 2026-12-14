import { isCalibrationValidOn, isStandardValidOn } from "./standard-validity";

export type StandardsJudgementMode =
  | "cloud"
  | "public_api"
  | "desktop_explicit"
  | "desktop_legacy";

export type StandardsJudgementInput = {
  standardIds: readonly number[];
  performedAt: Date | null;
  today: Date;
  backdateReason?: string | null;
  mode: StandardsJudgementMode;
  requireBackdateReason?: boolean;
  timeZone?: string;
};

export type JudgedStandardFacts = {
  id: number;
  name: string;
  status: string;
  deletedAt: Date | string | null;
  nextCalibrationDate: Date | string | null;
  calibrations?: ReadonlyArray<{
    calibrationDate: Date | string | null;
    nextCalibrationDate: Date | string;
  }>;
  inScope: boolean;
};

const STANDARDS_JUDGEMENT_REFUSAL_CODES = [
  "standard_not_found",
  "standard_deleted",
  "standard_inactive",
  "standard_expired",
  "standard_backdate_reason_required",
] as const;

export type StandardsJudgementRefusalCode =
  (typeof STANDARDS_JUDGEMENT_REFUSAL_CODES)[number];

export type StandardsJudgement =
  | {
      ok: true;
      standardIds: number[];
      standardsJudgedAt: Date;
      reasonRequired: boolean;
      validOnlyBecauseBackdated: Array<{ id: number; name: string }>;
    }
  | {
      ok: false;
      code: StandardsJudgementRefusalCode;
      standardIds: number[];
      standardNames: string[];
    };

export function judgeExecutionStandards(
  input: StandardsJudgementInput,
  facts: readonly JudgedStandardFacts[],
): StandardsJudgement {
  const standardIds = [...new Set(input.standardIds)];
  const judgedAt =
    input.mode === "cloud" || input.mode === "desktop_explicit"
      ? (input.performedAt ?? input.today)
      : input.today;

  const factsById = new Map(facts.map((fact) => [fact.id, fact]));
  const judged: JudgedStandardFacts[] = [];
  const notFound: number[] = [];
  for (const id of standardIds) {
    const fact = factsById.get(id);
    if (fact && fact.inScope) judged.push(fact);
    else notFound.push(id);
  }

  const refuse = (
    code: StandardsJudgementRefusalCode,
    offending: readonly JudgedStandardFacts[],
  ): StandardsJudgement => ({
    ok: false,
    code,
    standardIds: offending.map((fact) => fact.id),
    standardNames: offending.map((fact) => fact.name),
  });

  if (notFound.length > 0) {
    return {
      ok: false,
      code: "standard_not_found",
      standardIds: notFound,
      standardNames: [],
    };
  }

  const deleted = judged.filter((fact) => Boolean(fact.deletedAt));
  if (deleted.length > 0) return refuse("standard_deleted", deleted);

  const inactive = judged.filter((fact) => fact.status !== "ACTIVE");
  if (inactive.length > 0) return refuse("standard_inactive", inactive);

  const validAt = (fact: JudgedStandardFacts, at: Date) =>
    fact.calibrations && fact.calibrations.length > 0
      ? fact.calibrations.some((calibration) =>
          isCalibrationValidOn(calibration, at, input.timeZone),
        )
      : fact.nextCalibrationDate !== null &&
        isStandardValidOn(fact.nextCalibrationDate, at, input.timeZone);

  const expired = judged.filter((fact) => !validAt(fact, judgedAt));
  if (expired.length > 0) return refuse("standard_expired", expired);

  const validOnlyBecauseBackdated = judged.filter(
    (fact) => !validAt(fact, input.today),
  );
  const reasonRequired = validOnlyBecauseBackdated.length > 0;
  if (
    reasonRequired &&
    (input.requireBackdateReason ?? true) &&
    !input.backdateReason?.trim()
  ) {
    return refuse(
      "standard_backdate_reason_required",
      validOnlyBecauseBackdated,
    );
  }

  return {
    ok: true,
    standardIds,
    standardsJudgedAt: judgedAt,
    reasonRequired,
    validOnlyBecauseBackdated: validOnlyBecauseBackdated.map((fact) => ({
      id: fact.id,
      name: fact.name,
    })),
  };
}

const STANDARDS_DRAFT_WARNING_REASONS = [
  "standard_deleted",
  "standard_inactive",
  "standard_expired",
] as const satisfies readonly StandardsJudgementRefusalCode[];

type StandardsDraftWarningReason =
  (typeof STANDARDS_DRAFT_WARNING_REASONS)[number];

export type StandardsDraftWarning = {
  code: "standard_no_longer_valid";
  reason: StandardsDraftWarningReason;
  standardIds: number[];
  standardNames: string[];
};

export type DraftStandardsJudgementInput = Omit<
  StandardsJudgementInput,
  "requireBackdateReason"
> & {
  savedStandardIds: readonly number[];
};

export type DraftStandardsJudgement =
  | (Extract<StandardsJudgement, { ok: true }> & {
      warnings: StandardsDraftWarning[];
    })
  | Extract<StandardsJudgement, { ok: false }>;

function isDraftWarningReason(
  code: StandardsJudgementRefusalCode,
): code is StandardsDraftWarningReason {
  return (
    code === "standard_deleted" ||
    code === "standard_inactive" ||
    code === "standard_expired"
  );
}

export function judgeDraftExecutionStandards(
  input: DraftStandardsJudgementInput,
  facts: readonly JudgedStandardFacts[],
): DraftStandardsJudgement {
  const { savedStandardIds, ...rest } = input;
  const standardIds = [...new Set(rest.standardIds)];
  const saved = new Set(savedStandardIds);
  const judge = (ids: readonly number[]) =>
    judgeExecutionStandards(
      { ...rest, standardIds: ids, requireBackdateReason: false },
      facts,
    );

  const added = judge(standardIds.filter((id) => !saved.has(id)));
  if (!added.ok) return added;

  const notFound: number[] = [];
  const staleIds = new Set<number>();
  const byReason = new Map<
    StandardsDraftWarningReason,
    { ids: number[]; names: string[] }
  >();
  for (const id of standardIds.filter((candidate) => saved.has(candidate))) {
    const carried = judge([id]);
    if (carried.ok) continue;
    if (!isDraftWarningReason(carried.code)) {
      notFound.push(id);
      continue;
    }
    staleIds.add(id);
    const group = byReason.get(carried.code) ?? { ids: [], names: [] };
    group.ids.push(...carried.standardIds);
    group.names.push(...carried.standardNames);
    byReason.set(carried.code, group);
  }
  if (notFound.length > 0) {
    return {
      ok: false,
      code: "standard_not_found",
      standardIds: notFound,
      standardNames: [],
    };
  }

  const warnings: StandardsDraftWarning[] = [];
  for (const reason of STANDARDS_DRAFT_WARNING_REASONS) {
    const group = byReason.get(reason);
    if (!group) continue;
    warnings.push({
      code: "standard_no_longer_valid",
      reason,
      standardIds: group.ids,
      standardNames: group.names,
    });
  }

  const valid = judge(standardIds.filter((id) => !staleIds.has(id)));
  if (!valid.ok) return valid;
  return { ...valid, warnings };
}
