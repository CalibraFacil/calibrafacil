import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  accreditedScopeLine,
  organization,
  type AssetSnapshot,
  type MethodSnapshot,
} from "@calibra-facil/db/schema";
import {
  evaluateScopeCompliance,
  extractScopeEvaluationPoints,
  isAccreditationSealEligible,
  resolveScopeEnforcementMode,
  type ScopeComplianceResult,
  type ScopeEnforcementMode,
} from "@calibra-facil/shared";
import { and, eq } from "drizzle-orm";

export type JobScopeClassification = {
  compliance: ScopeComplianceResult | null;
  enforcementMode: ScopeEnforcementMode;
};

export function isAdverseScopeCompliance(
  compliance: ScopeComplianceResult | null | undefined,
): boolean {
  return (
    compliance?.status === "OUT_OF_SCOPE" ||
    compliance?.status === "U_BELOW_CMC"
  );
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
  const [lab] = await executor
    .select({
      accreditationActive: organization.accreditationActive,
      accreditationNumber: organization.accreditationNumber,
      accreditationBodyCode: organization.accreditationBodyCode,
      accreditationBody: organization.accreditationBody,
      accreditationValidFrom: organization.accreditationValidFrom,
      accreditationValidUntil: organization.accreditationValidUntil,
      scopeEnforcementMode: organization.scopeEnforcementMode,
      timeZone: organization.timeZone,
    })
    .from(organization)
    .where(eq(organization.id, input.organizationId))
    .limit(1);
  const enforcementMode = resolveScopeEnforcementMode({
    stored: lab?.scopeEnforcementMode,
    accreditationActive: lab?.accreditationActive,
  });

  const sealWouldRender =
    lab !== undefined &&
    isAccreditationSealEligible({
      lab,
      methodAccreditedScope: input.methodSnapshot.accreditedScope ?? false,
      atDate: input.atDate,
    });
  if (!sealWouldRender) return { compliance: null, enforcementMode };

  const scopeLines = await executor
    .select()
    .from(accreditedScopeLine)
    .where(
      and(
        eq(accreditedScopeLine.organizationId, input.organizationId),
        eq(accreditedScopeLine.unitId, input.unitId),
      ),
    );
  if (scopeLines.length === 0) {
    return {
      compliance: {
        status: "NO_SCOPE_LINES",
        findings: [],
        pointsEvaluated: 0,
        pointsTotal: 0,
      },
      enforcementMode,
    };
  }

  const points = extractScopeEvaluationPoints({
    data: input.data,
    results: input.results,
    formulas: input.methodSnapshot.formulas ?? [],
    dataFields: input.methodSnapshot.dataFields ?? [],
    fallbackUnit: input.assetSnapshot?.baseMeasurementUnit ?? null,
  });

  return {
    compliance: evaluateScopeCompliance({
      scopeLines,
      points,
      atDate: input.atDate,
      timeZone: lab.timeZone,
    }),
    enforcementMode,
  };
}
