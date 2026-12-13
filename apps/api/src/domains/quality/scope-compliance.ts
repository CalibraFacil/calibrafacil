/**
 * Accredited-scope (CMC) classification for a calibration job — the server
 * side of the ISO/IEC 17025 §7.6/§7.8.3 · ILAC P14 guard.
 *
 * Runs at submit (technician warning) and at approval (authoritative,
 * frozen into `calibration_job.scope_compliance_*`). Server-side on purpose:
 * the check must not be bypassable by the client. Pure comparison logic lives
 * in `@calibra-facil/shared` (scope-compliance.ts) so desktop can share it.
 *
 * Returns `null` (nothing stamped) when the guard does not apply: the lab or the
 * method is not eligible for the accreditation seal at all (nothing to guard;
 * the seal is withheld for that reason). A unit WITHOUT scope lines is not
 * "nothing to guard": it yields the distinct `NO_SCOPE_LINES` status, which is
 * never positive — the certificate issues without the seal. Only
 * `enforce` mode blocks, and only on an adverse verdict.
 */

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
  /** Null when the guard does not apply (lab or method not eligible for the seal). */
  compliance: ScopeComplianceResult | null;
  /** Org-level guard behavior; 'warn' when the org is absent. */
  enforcementMode: ScopeEnforcementMode;
};

/** An adverse classification — the two statuses enforce mode blocks on. */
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
    /** Evaluation instant — emission date at approval, now at submit. */
    atDate: Date;
  },
  /** The org-bound handle of the caller's transaction (row-level security). */
  executor: Pick<OrgExecutor, "select">,
): Promise<JobScopeClassification> {
  const [lab] = await executor
    .select({
      accreditationActive: organization.accreditationActive,
      accreditationNumber: organization.accreditationNumber,
      // The body too, so the guard runs exactly when the approval would seal.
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
  // A lab that never chose a mode is enforced while it is accredited.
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
