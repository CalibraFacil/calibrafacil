import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ClientIpContext } from "../../../../lib/client-ip";
import { buildPublicApiError, getPublicApiRequestIp } from "../../public-api";
import { type ApiKeyAuthVariables } from "../../../../middleware/api-key-auth";
import { type JobExecutionActor, type JobExecutionResult } from "../../../jobs";

export function jobStatusConflictBody() {
  return buildPublicApiError({
    code: "job_status_conflict",
    message:
      "O status da OS mudou durante a operação. Recarregue e tente novamente.",
  });
}

export function publicApiJobActor(
  apiKey: ApiKeyAuthVariables["apiKey"],
  c: ClientIpContext,
) {
  return {
    kind: "api_key",
    userId: apiKey.createdBy,
    apiKey: { id: apiKey.id, name: apiKey.name, keyPrefix: apiKey.keyPrefix },
    ipAddress: getPublicApiRequestIp(c),
  } satisfies JobExecutionActor;
}

export function publicApiJobExecutionRefusal(
  result: Exclude<JobExecutionResult, { status: "ok" }>,
  illegalTransitionMessage: string,
): { status: ContentfulStatusCode; body: Record<string, unknown> } {
  switch (result.status) {
    case "not_found":
      return {
        status: 404,
        body: buildPublicApiError({
          code: "job_not_found",
          message: "OS não encontrada",
        }),
      };
    case "concurrent_update":
      return { status: 409, body: jobStatusConflictBody() };
    case "illegal_transition":
      return {
        status: 409,
        body: buildPublicApiError({
          code: result.error.code,
          message: illegalTransitionMessage,
        }),
      };
    case "status_payload_mismatch":
      return {
        status: 409,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
        }),
      };
    case "standards_refused":
      return {
        status: 422,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
          details: { standardIds: result.refusal.standardIds },
        }),
      };
    case "official_execution_failed":
      return {
        status: 422,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
          details: { diagnostics: result.failure.diagnostics },
        }),
      };
    case "certificate_refused":
      return {
        status: 422,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
          details: { gaps: result.gaps },
        }),
      };
    case "competence_missing":
      return {
        status: 422,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
        }),
      };
    case "precondition_failed":
      return {
        status: 400,
        body: buildPublicApiError({
          code: "invalid_request",
          message: result.reason,
        }),
      };
    case "weight_unfit":
      return {
        status: 422,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
          details: result.error.details,
        }),
      };
    case "invalid_performed_at":
    case "asset_unavailable":
    case "record_incomplete":
      return {
        status: 400,
        body: buildPublicApiError({
          code: result.error.code,
          message: result.error.message,
        }),
      };
  }
}
