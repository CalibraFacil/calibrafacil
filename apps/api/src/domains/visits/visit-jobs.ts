import type { ApiErrorCode } from "@calibra-facil/contracts";
import type { JobStatus } from "@calibra-facil/db/schema";
import { DomainError } from "../../lib/domain-errors";

type VisitLike = {
  status: string;
  customerId: number;
};

type AssetLike = {
  customerId: number;
};

type JobLike = {
  status: JobStatus;
  visitId: number | null;
};

type GuardOk = { ok: true };
type GuardError = {
  ok: false;
  status: 400 | 404 | 409;
  code: ApiErrorCode;
  body: string;
};
type GuardResult = GuardOk | GuardError;

export function canAddJobToVisit(visit: VisitLike): GuardResult {
  if (visit.status !== "PROPOSED") {
    return {
      ok: false,
      status: 409,
      code: "visit_not_proposed",
      body: "Instrumentos so podem ser adicionados a visitas com status PROPOSED",
    };
  }
  return { ok: true };
}

export function assertAssetBelongsToVisitCustomer(
  asset: AssetLike,
  visit: VisitLike,
): GuardResult {
  if (asset.customerId !== visit.customerId) {
    return {
      ok: false,
      status: 400,
      code: "invalid_request",
      body: "Ativo nao pertence ao cliente da visita",
    };
  }
  return { ok: true };
}

export function resolveVisitJobRemoval({
  visitStatus,
  job,
  visitId,
}: {
  visitStatus: string;
  job: JobLike | null;
  visitId: number;
}): GuardResult {
  if (visitStatus !== "PROPOSED") {
    return {
      ok: false,
      status: 409,
      code: "visit_not_proposed",
      body: "Instrumentos so podem ser removidos de visitas com status PROPOSED",
    };
  }

  if (!job || job.visitId !== visitId) {
    return {
      ok: false,
      status: 404,
      code: "job_not_found",
      body: "Job nao encontrado nesta visita",
    };
  }

  if (job.status !== "DRAFT") {
    return {
      ok: false,
      status: 409,
      code: "job_not_cancelable",
      body: "Apenas jobs com status DRAFT podem ser removidos da visita",
    };
  }

  return { ok: true };
}

export function assertGuard(guard: GuardResult): void {
  if (!guard.ok) {
    throw new DomainError({
      code: guard.code,
      status: guard.status,
      message: guard.body,
    });
  }
}
