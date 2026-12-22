import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { calibrationJob, certificateInput } from "@calibra-facil/db/schema";
import {
  accreditationBodyName,
  normalizeAccreditationNumber,
  resolveAccreditationScheme,
  issuedScopeVerdict,
  resolveIssuedAccreditationSeal,
  type AccreditationProfile,
  type ScopeVerdict,
} from "@calibra-facil/shared";
import { and, eq, sql } from "drizzle-orm";
import { isRecord } from "@calibra-facil/shared/record";

export const frozenSealJoin = and(
  eq(certificateInput.jobId, calibrationJob.id),
  eq(certificateInput.organizationId, calibrationJob.organizationId),
);

export const frozenSealColumn = sql<unknown>`${certificateInput.input} -> 'seal'`;

export const frozenAccreditationNumberColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationNumber}'`;

export const frozenAccreditationBodyCodeColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationBodyCode}'`;

const frozenAccreditationBodyColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationBody}'`;

export type FrozenAccreditationBody = {
  code: string | null;
  name: string | null;
};

export async function loadFrozenSeal(
  executor: Pick<OrgExecutor, "select">,
  job: { id: number; organizationId: string },
): Promise<{
  frozenSeal: unknown;
  frozenAccreditationNumber: string | null;
  frozenAccreditationBody: FrozenAccreditationBody;
}> {
  const [row] = await executor
    .select({
      frozenSeal: frozenSealColumn,
      frozenAccreditationNumber: frozenAccreditationNumberColumn,
      frozenAccreditationBodyCode: frozenAccreditationBodyCodeColumn,
      frozenAccreditationBody: frozenAccreditationBodyColumn,
    })
    .from(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, job.id),
        eq(certificateInput.organizationId, job.organizationId),
      ),
    )
    .limit(1);
  return {
    frozenSeal: row?.frozenSeal ?? null,
    frozenAccreditationNumber: row?.frozenAccreditationNumber ?? null,
    frozenAccreditationBody: {
      code: row?.frozenAccreditationBodyCode ?? null,
      name: row?.frozenAccreditationBody ?? null,
    },
  };
}

export type IssuedSeal = {
  accredited: boolean;
  withheldReason: string | null;
  verdict: ScopeVerdict;
  source: "frozen" | "unfrozen";
  accreditationNumber: string | null;
  accreditationBodyCode: string;
  accreditationBodyName: string | null;
};

export function publicAccreditationOf(seal: IssuedSeal): {
  accredited: boolean;
  number: string | null;
  bodyCode: string;
  bodyName: string | null;
  verdict: ScopeVerdict;
} {
  const number = !seal.accredited
    ? null
    : seal.accreditationBodyCode === "cgcre"
      ? normalizeAccreditationNumber(seal.accreditationNumber ?? "")
      : seal.accreditationNumber?.trim() || null;
  return {
    accredited: seal.accredited,
    number: number || null,
    bodyCode: seal.accreditationBodyCode,
    bodyName: seal.accreditationBodyName,
    verdict: seal.verdict,
  };
}

export function frozenSealOf(
  frozenSeal: unknown,
  frozenBodyCode?: string | null,
): {
  accredited: boolean;
  withheldReason: string | null;
  evaluatedAt: string;
  bodyCode: string;
  verdict: ScopeVerdict;
  outsidePointsMarked: boolean;
} | null {
  if (!isRecord(frozenSeal) || typeof frozenSeal.accredited !== "boolean") {
    return null;
  }
  const withheldReason =
    !frozenSeal.accredited && typeof frozenSeal.withheldReason === "string"
      ? frozenSeal.withheldReason
      : null;
  return {
    accredited: frozenSeal.accredited,
    withheldReason,
    evaluatedAt:
      typeof frozenSeal.evaluatedAt === "string" ? frozenSeal.evaluatedAt : "",
    bodyCode: frozenBodyCode ?? "cgcre",
    verdict: issuedScopeVerdict({
      accredited: frozenSeal.accredited,
      verdict: frozenSeal.verdict,
      withheldReason,
    }),
    outsidePointsMarked: frozenSeal.outsidePointsMarked === true,
  };
}

export function issuedSealOf(params: {
  frozenSeal: unknown;
  frozenAccreditationNumber?: string | null;
  frozenAccreditationBody?: FrozenAccreditationBody;
  lab: AccreditationProfile;
  atDate?: Date;
}): IssuedSeal {
  const { accredited, withheldReason, verdict, source } =
    resolveIssuedAccreditationSeal({
      frozenSeal: isRecord(params.frozenSeal) ? params.frozenSeal : null,
      lab: params.lab,
      ...(params.atDate ? { atDate: params.atDate } : {}),
    });
  const frozenNumber = params.frozenAccreditationNumber;
  const accreditationNumber =
    source === "frozen" && typeof frozenNumber === "string"
      ? frozenNumber
      : (params.lab.accreditationNumber ?? null);
  const frozenBody =
    source === "frozen" ? params.frozenAccreditationBody : undefined;
  const scheme = resolveAccreditationScheme(
    frozenBody?.code
      ? {
          accreditationBodyCode: frozenBody.code,
          accreditationBody: frozenBody.name,
        }
      : {},
  );
  return {
    accredited,
    withheldReason,
    verdict,
    source,
    accreditationNumber,
    accreditationBodyCode: scheme.bodyCode ?? "cgcre",
    accreditationBodyName:
      scheme.kind === "text" ? scheme.bodyName : accreditationBodyName({}),
  };
}
