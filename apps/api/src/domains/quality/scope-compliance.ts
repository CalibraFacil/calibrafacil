import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { readPrimaryAccreditation } from "@calibra-facil/db/primary-accreditation";
import {
  accreditedScopeLine,
  calibrationMethod,
  organization,
  type AssetSnapshot,
  type MethodSnapshot,
} from "@calibra-facil/db/schema";
import {
  evaluateScopeComplianceWithLines,
  extractScopeEvaluationPoints,
  getAccreditationStatus,
  isLabDayWithinBounds,
  scopeVerdictOf,
  type ScopeComplianceResult,
  type ScopeVerdict,
} from "@calibra-facil/shared";
import { and, eq } from "drizzle-orm";
import { laboratoryValidatedMethodIds } from "../methods";

export type JobScopeClassification = {
  compliance: ScopeComplianceResult | null;
  verdict: ScopeVerdict;
  matchedScopeLineIds: number[];
};

const MAX_METHOD_LINEAGE_DEPTH = 200;

async function methodRootIdOf(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  methodId: number,
): Promise<number | null> {
  let currentId = methodId;
  const seen = new Set<number>();
  for (let depth = 0; depth < MAX_METHOD_LINEAGE_DEPTH; depth += 1) {
    if (seen.has(currentId)) return currentId;
    seen.add(currentId);
    const [row] = await executor
      .select({ parentId: calibrationMethod.parentId })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.id, currentId),
          eq(calibrationMethod.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!row) return depth === 0 ? null : currentId;
    if (row.parentId == null) return currentId;
    const [parent] = await executor
      .select({ id: calibrationMethod.id })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.id, row.parentId),
          eq(calibrationMethod.organizationId, organizationId),
        ),
      )
      .limit(1);
    if (!parent) return currentId;
    currentId = parent.id;
  }
  return currentId;
}

export async function classifyJobScopeCompliance(
  input: {
    organizationId: string;
    unitId: number;
    methodSnapshot: MethodSnapshot;
    assetSnapshot: AssetSnapshot | null;
    data: Record<string, unknown> | null;
    results: Record<string, unknown> | null;
    atDate: Date;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<JobScopeClassification> {
  const accreditation = await readPrimaryAccreditation(
    executor,
    input.organizationId,
  );
  const [lab] = accreditation.accreditationActive
    ? await executor
        .select({ timeZone: organization.timeZone })
        .from(organization)
        .where(eq(organization.id, input.organizationId))
        .limit(1)
    : [];

  const profile = lab ? { ...accreditation, timeZone: lab.timeZone } : null;
  if (!profile || getAccreditationStatus(profile, input.atDate) !== "active") {
    return {
      compliance: null,
      verdict: "not_accredited",
      matchedScopeLineIds: [],
    };
  }

  const scopeLines = await executor
    .select()
    .from(accreditedScopeLine)
    .where(
      and(
        eq(accreditedScopeLine.organizationId, input.organizationId),
        eq(accreditedScopeLine.unitId, input.unitId),
      ),
    );

  const points = extractScopeEvaluationPoints({
    data: input.data,
    results: input.results,
    method: input.methodSnapshot,
    dataFields: input.methodSnapshot.dataFields ?? [],
    fallbackUnit: input.assetSnapshot?.baseMeasurementUnit ?? null,
  });

  const validated =
    scopeLines.length === 0 ||
    (
      await laboratoryValidatedMethodIds(executor, input.organizationId, [
        input.methodSnapshot.methodId,
      ])
    ).has(input.methodSnapshot.methodId);
  const evaluated = !validated
    ? {
        result: {
          status: "METHOD_NOT_VALIDATED",
          findings: [],
          pointsEvaluated: 0,
          pointsTotal: points.length,
        } satisfies ScopeComplianceResult,
        matchedScopeLineIds: [],
      }
    : scopeLines.length === 0
      ? {
          result: {
            status: "NO_SCOPE_LINES",
            findings: [],
            pointsEvaluated: 0,
            pointsTotal: points.length,
          } satisfies ScopeComplianceResult,
          matchedScopeLineIds: [],
        }
      : evaluateScopeComplianceWithLines({
          scopeLines,
          points,
          atDate: input.atDate,
          timeZone: profile.timeZone,
          service: {
            assetTypeId: input.assetSnapshot?.assetTypeId ?? null,
            methodRootId: await methodRootIdOf(
              executor,
              input.organizationId,
              input.methodSnapshot.methodId,
            ),
          },
        });

  const compliance: ScopeComplianceResult = evaluated.result;
  return {
    compliance,
    matchedScopeLineIds: evaluated.matchedScopeLineIds,
    verdict: scopeVerdictOf({
      lab: profile,
      atDate: input.atDate,
      scopeEvaluation: compliance,
    }),
  };
}

export type MethodScopeStatement = {
  at: string;
  inside: boolean;
  reason: "inside" | "lab_not_accredited" | "not_validated" | "no_scope_line";
  lines: number;
};

export async function methodScopeStatement(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  methodId: number,
  atDate: Date,
): Promise<MethodScopeStatement> {
  const at = atDate.toISOString();
  const accreditation = await readPrimaryAccreditation(
    executor,
    organizationId,
  );
  const [lab] = await executor
    .select({ timeZone: organization.timeZone })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const profile = { ...accreditation, timeZone: lab?.timeZone };
  if (getAccreditationStatus(profile, atDate) !== "active") {
    return { at, inside: false, reason: "lab_not_accredited", lines: 0 };
  }
  const rootId = await methodRootIdOf(executor, organizationId, methodId);
  const lines = (
    await executor
      .select({
        methodRootIds: accreditedScopeLine.methodRootIds,
        validFrom: accreditedScopeLine.validFrom,
        validUntil: accreditedScopeLine.validUntil,
      })
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, organizationId))
  ).filter(
    (line) =>
      isLabDayWithinBounds(
        line.validFrom,
        line.validUntil,
        atDate,
        lab?.timeZone,
      ) &&
      (line.methodRootIds == null ||
        (rootId !== null && line.methodRootIds.includes(rootId))),
  ).length;
  const validated = (
    await laboratoryValidatedMethodIds(executor, organizationId, [methodId])
  ).has(methodId);
  if (!validated) return { at, inside: false, reason: "not_validated", lines };
  if (lines === 0) return { at, inside: false, reason: "no_scope_line", lines };
  return { at, inside: true, reason: "inside", lines };
}
