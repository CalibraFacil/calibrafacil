import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { calibrationJob, certificateInput } from "@calibra-facil/db/schema";
import {
  accreditationBodyName,
  normalizeAccreditationNumber,
  resolveAccreditationScheme,
  resolveIssuedAccreditationSeal,
  type AccreditationSealEligibilityParams,
} from "@calibra-facil/shared";
import { and, eq, sql } from "drizzle-orm";
import { isRecord } from "@calibra-facil/shared/record";

/**
 * The accreditation-seal decision of an issued certificate is the one frozen at
 * approval (`certificate_input.seal`); the screens that show it (public
 * verification, the portal, the lab's job page) read it through this module and
 * never re-decide it from the lab's live accreditation fields.
 */

// The seal as the frozen input stores it, and the accreditation number printed on
// the PDF (`certificate_input.input.job.lab.accreditationNumber`), whatever the
// lab's profile says today. `jobs.ts` selects them next to the job row; the other
// domains read them with `loadFrozenSeal`.
export const frozenSealJoin = and(
  eq(certificateInput.jobId, calibrationJob.id),
  eq(certificateInput.organizationId, calibrationJob.organizationId),
);

export const frozenSealColumn = sql<unknown>`${certificateInput.input} -> 'seal'`;

export const frozenAccreditationNumberColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationNumber}'`;

// The accrediting body the certificate was frozen with: absent on an input
// frozen before the body was modelled (a Cgcre certificate).
export const frozenAccreditationBodyCodeColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationBodyCode}'`;

const frozenAccreditationBodyColumn = sql<
  string | null
>`${certificateInput.input} #>> '{job,lab,accreditationBody}'`;

/** The accrediting body frozen with a certificate (both null: none recorded). */
export type FrozenAccreditationBody = {
  code: string | null;
  name: string | null;
};

/**
 * The frozen seal decision and accreditation number of one issued job, to be
 * handed to `issuedSealOf` (a record approved before the input was frozen has no
 * row: both are null). The query carries the organization predicate.
 */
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

/** The seal as the lab's job page and the public pages show it. */
export type IssuedSeal = {
  accredited: boolean;
  /** Reason code when the seal was withheld (frozen decisions only). */
  withheldReason: string | null;
  /** The frozen decision, or the pre-freeze rule for a record that has none. */
  source: "frozen" | "legacy";
  /**
   * The accreditation number to show: the one frozen with the certificate when
   * there is one, else (a record approved before the input existed) the lab's
   * current number. Null when neither exists.
   */
  accreditationNumber: string | null;
  /**
   * How the certificate printed the accreditation: "cgcre" (the seal) for a
   * Cgcre certificate, for an input frozen before the body was modelled and
   * for a record approved before the input existed; otherwise the body the
   * input was frozen with.
   */
  accreditationBodyCode: string;
  /** The body's name as printed. */
  accreditationBodyName: string | null;
};

/**
 * The accreditation as the public pages (verification, portal) return it: the
 * number only when the certificate is accredited. A Cgcre number is the digits
 * the page prints after "CAL", as it always was; any other body's number is
 * the stored text, exactly.
 */
export function publicAccreditationOf(seal: IssuedSeal): {
  accredited: boolean;
  number: string | null;
  bodyCode: string;
  bodyName: string | null;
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
  };
}

/**
 * The frozen decision as the job detail DTO carries it (`accreditationSeal`),
 * or null when there is none (the job is not approved yet, or was approved
 * before the decision was frozen).
 */
export function frozenSealOf(
  frozenSeal: unknown,
  /** `certificate_input.input.job.lab.accreditationBodyCode`; absent before 0147. */
  frozenBodyCode?: string | null,
): {
  accredited: boolean;
  withheldReason: string | null;
  evaluatedAt: string;
  /** The body the certificate was frozen with; "cgcre" for one frozen before the body existed. */
  bodyCode: string;
} | null {
  if (!isRecord(frozenSeal) || typeof frozenSeal.accredited !== "boolean") {
    return null;
  }
  return {
    accredited: frozenSeal.accredited,
    withheldReason:
      !frozenSeal.accredited && typeof frozenSeal.withheldReason === "string"
        ? frozenSeal.withheldReason
        : null,
    evaluatedAt:
      typeof frozenSeal.evaluatedAt === "string" ? frozenSeal.evaluatedAt : "",
    bodyCode: frozenBodyCode ?? "cgcre",
  };
}

/**
 * The issued certificate's seal: the frozen decision, or, for a record
 * approved before the input existed, the rule it was issued under.
 */
export function issuedSealOf(params: {
  frozenSeal: unknown;
  /** `certificate_input.input.job.lab.accreditationNumber`, when the input exists. */
  frozenAccreditationNumber?: string | null;
  /** The body the input was frozen with, when the input exists. */
  frozenAccreditationBody?: FrozenAccreditationBody;
  legacy: AccreditationSealEligibilityParams;
}): IssuedSeal {
  const { accredited, withheldReason, source } = resolveIssuedAccreditationSeal(
    {
      frozenSeal: isRecord(params.frozenSeal) ? params.frozenSeal : null,
      legacy: params.legacy,
    },
  );
  const frozenNumber = params.frozenAccreditationNumber;
  const accreditationNumber =
    source === "frozen" && typeof frozenNumber === "string"
      ? frozenNumber
      : (params.legacy.lab.accreditationNumber ?? null);
  // A record approved before the input existed, and an input frozen before the
  // body was modelled, were issued under the Cgcre scheme. A frozen null body
  // cannot have been sealed (the decision reads it as incomplete).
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
    source,
    accreditationNumber,
    accreditationBodyCode: scheme.bodyCode ?? "cgcre",
    accreditationBodyName:
      scheme.kind === "text" ? scheme.bodyName : accreditationBodyName({}),
  };
}
