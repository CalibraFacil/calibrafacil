import { createRouter } from "../../../../server/router";
import { zValidator } from "@hono/zod-validator";
import { calibrationJob } from "@calibra-facil/db/schema";
import {
  ApproveJobSchema,
  CancelJobSchema,
  RejectJobSchema,
} from "@calibra-facil/schemas";
import { and, eq } from "drizzle-orm";
import { buildPublicApiError, getPublicApiRequestIp } from "../../public-api";
import { emitPublicApiWebhookEvent } from "../../public-api-webhooks";
import { requireApiScope } from "../../../../middleware/api-key-auth";
import {
  approveJob,
  approvalStandardsRefusalDomainError,
  cancelJob,
  rejectJob,
} from "../../../jobs";
import { resolveApiKeyApprover } from "../../api-key-approver";
import { type PublicApiRouteEnv } from "./env";
import { resolveExternalResourceId } from "./resolvers";
import { withIdempotentCommand } from "./idempotency";
import { jobStatusConflictBody, publicApiJobActor } from "./job-support";
import { orgDb } from "../../../../lib/org-db";
import { withOrg } from "../../../../lib/org-context";
import { apiKeyActor } from "./actor";

export const jobDecisionRoutes = createRouter<PublicApiRouteEnv>()
  .post(
    "/jobs/:id/approve",
    requireApiScope("jobs:write"),
    zValidator("json", ApproveJobSchema),
    async (c) => {
      const apiKey = c.get("apiKey");
      const input = c.req.valid("json");
      const resolvedId = await orgDb(apiKey.organizationId).transaction((o) =>
        resolveExternalResourceId(
          {
            organizationId: apiKey.organizationId,
            resourceType: "job",
            value: c.req.param("id"),
          },
          o,
        ),
      );

      if (!resolvedId) {
        return c.json(
          buildPublicApiError({
            code: "job_not_found",
            message: "OS não encontrada",
          }),
          404,
        );
      }

      return withIdempotentCommand(c, input, async (afterCommit) => {
        const [job] = await orgDb(apiKey.organizationId).transaction((o) =>
          o
            .select({ unitId: calibrationJob.unitId })
            .from(calibrationJob)
            .where(
              and(
                eq(calibrationJob.id, resolvedId),
                eq(calibrationJob.organizationId, apiKey.organizationId),
              ),
            )
            .limit(1),
        );

        if (!job) {
          return {
            status: 404,
            body: buildPublicApiError({
              code: "job_not_found",
              message: "OS não encontrada",
            }),
          };
        }

        const approver = await orgDb(apiKey.organizationId).transaction((o) =>
          resolveApiKeyApprover(
            {
              organizationId: apiKey.organizationId,
              userId: apiKey.createdBy,
              unitId: job.unitId,
            },
            o,
          ),
        );

        const result = await approveJob({
          jobId: resolvedId,
          actor: {
            kind: "api_key",
            apiKey: {
              id: apiKey.id,
              name: apiKey.name,
              keyPrefix: apiKey.keyPrefix,
            },
            member: approver,
          },
          values: input,
          metadata: { ipAddress: getPublicApiRequestIp(c) },
          completion: {
            kind: "generate_certificate_pdf",
            integrationsEnv: c.env,
          },
        });

        switch (result.status) {
          case "not_found":
            return {
              status: 404,
              body: buildPublicApiError({
                code: "job_not_found",
                message: "OS não encontrada",
              }),
            };
          case "invalid_status":
            return {
              status: 409,
              body: buildPublicApiError({
                code: "job_not_approvable",
                message: "A OS precisa estar em revisão para ser aprovada",
              }),
            };
          case "dispatch_failed":
            return {
              status: 503,
              body: buildPublicApiError({
                code: "approval_dispatch_failed",
                message:
                  "Não foi possível enfileirar a geração do certificado; a aprovação foi revertida. Tente novamente",
              }),
            };
          case "concurrent_approval":
            return {
              status: 409,
              body: buildPublicApiError({
                code: "approval_conflict",
                message:
                  "A OS foi alterada por outra aprovação ou revisão em andamento",
              }),
            };
          case "signatory_roster_empty":
            return {
              status: 403,
              body: buildPublicApiError({
                code: "approval_requires_signatory",
                message:
                  "O laboratório acreditado não mantém signatários autorizados ativos: ninguém pode liberar o certificado. Cadastre ao menos um signatário autorizado",
              }),
            };
          case "standards_refused": {
            const refusal = approvalStandardsRefusalDomainError(result.refusal);
            return {
              status: 422,
              body: buildPublicApiError({
                code: refusal.code,
                message: refusal.message,
                details: { standardIds: result.refusal.standardIds },
              }),
            };
          }
          case "certificate_refused":
            return {
              status: 422,
              body: buildPublicApiError({
                code: "certificate_refused",
                message:
                  "O certificado não pode declarar estes resultados: corrija o método ou as leituras e reenvie a calibração",
                details: { gaps: result.gaps },
              }),
            };
          case "approval_requires_signatory":
          case "role_not_permitted":
          case "not_authorized_signatory":
            return {
              status: 403,
              body: buildPublicApiError({
                code: "approval_requires_signatory",
                message:
                  "O criador da chave de API precisa ser um signatário autorizado com permissão de aprovar calibrações",
              }),
            };
          case "self_approval_blocked":
            return {
              status: 403,
              body: buildPublicApiError({
                code: "self_approval_blocked",
                message:
                  "Separação de responsabilidades (ISO/IEC 17025): quem executou, criou ou submeteu a calibração para revisão não pode aprová-la, nem por chave de API",
              }),
            };
          case "environmental_justification_required":
            return {
              status: 400,
              body: buildPublicApiError({
                code: "environmental_justification_required",
                message:
                  "Condições ambientais fora dos limites. Forneça environmentalJustification para aprovar",
                details: {
                  environmentalSnapshot: result.environmentalSnapshot,
                },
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
          case "unexamined_doubts":
            return {
              status: 422,
              body: buildPublicApiError({
                code: "unexamined_first_order_doubt",
                message:
                  "O resultado desta calibração tem uma dúvida sobre o intervalo de primeira ordem que a validação por Monte Carlo do método não examinou. Aprove com unexaminedDoubtsConfirmed: true depois de revisá-la, e acrescente um cenário assim à validação do método",
                details: { doubts: result.doubts },
              }),
            };
          case "scope_violation":
            return {
              status: 422,
              body: buildPublicApiError({
                code: "scope_violation",
                message:
                  "O resultado não está inteiramente dentro do escopo da acreditação. Aprove com outsideScopeConfirmed: true (ou scopeOverrideJustification) para emitir fora do escopo, sem o símbolo de acreditação",
                details: {
                  scopeCompliance: result.scopeCompliance,
                  scopeVerdict: result.scopeVerdict,
                },
              }),
            };
          case "approved": {
            const updated = result.job;
            if (updated) {
              afterCommit(() =>
                emitPublicApiWebhookEvent(apiKeyActor(apiKey, c), {
                  organizationId: apiKey.organizationId,
                  eventType: "job.approved",
                  payload: {
                    id: updated.id,
                    jobId: updated.jobId,
                    status: updated.status,
                  },
                }),
              );
            }

            return {
              status: 200,
              body: { data: updated },
              resourceType: "job" as const,
              resourceId: updated?.id ?? resolvedId,
            };
          }
        }
      });
    },
  )
  .post(
    "/jobs/:id/reject",
    requireApiScope("jobs:write"),
    zValidator("json", RejectJobSchema),
    async (c) => {
      const apiKey = c.get("apiKey");
      const input = c.req.valid("json");
      const resolvedId = await orgDb(apiKey.organizationId).transaction((o) =>
        resolveExternalResourceId(
          {
            organizationId: apiKey.organizationId,
            resourceType: "job",
            value: c.req.param("id"),
          },
          o,
        ),
      );
      if (!resolvedId) {
        return c.json(
          buildPublicApiError({
            code: "job_not_found",
            message: "OS não encontrada",
          }),
          404,
        );
      }

      return withIdempotentCommand(c, input, async () => {
        const result = await rejectJob({
          actor: publicApiJobActor(apiKey, c),
          jobId: resolvedId,
          organizationId: apiKey.organizationId,
          unitScope: null,
          reason: input.reason,
        });
        switch (result.status) {
          case "not_found":
            return {
              status: 404,
              body: buildPublicApiError({
                code: "job_not_found",
                message: "OS não encontrada",
              }),
            };
          case "illegal_transition":
            return {
              status: 409,
              body: buildPublicApiError({
                code: result.error.code,
                message: "A OS precisa estar em revisão para ser rejeitada",
              }),
            };
          case "concurrent_update":
            return { status: 409, body: jobStatusConflictBody() };
          case "ok":
            return {
              status: 200,
              body: { data: result.job },
              resourceType: "job" as const,
              resourceId: result.job.id,
            };
        }
      });
    },
  )
  .delete(
    "/jobs/:id",
    requireApiScope("jobs:write"),
    zValidator("json", CancelJobSchema),
    async (c) => {
      const apiKey = c.get("apiKey");
      const input = c.req.valid("json");
      const resolvedId = await orgDb(apiKey.organizationId).transaction((o) =>
        resolveExternalResourceId(
          {
            organizationId: apiKey.organizationId,
            resourceType: "job",
            value: c.req.param("id"),
          },
          o,
        ),
      );
      if (!resolvedId) {
        return c.json(
          buildPublicApiError({
            code: "job_not_found",
            message: "OS não encontrada",
          }),
          404,
        );
      }

      return withIdempotentCommand(c, input, async (afterCommit) => {
        const result = await withOrg(
          apiKey.organizationId,
          apiKeyActor(apiKey, c),
          (ctx) =>
            cancelJob(ctx, {
              actor: publicApiJobActor(apiKey, c),
              jobId: resolvedId,
              organizationId: apiKey.organizationId,
              unitScope: null,
              reason: input.reason,
            }),
        );
        switch (result.status) {
          case "not_found":
            return {
              status: 404,
              body: buildPublicApiError({
                code: "job_not_found",
                message: "OS não encontrada",
              }),
            };
          case "illegal_transition":
            return {
              status: 409,
              body: buildPublicApiError({
                code: result.error.code,
                message:
                  result.currentStatus === "APPROVED"
                    ? "Não é possível cancelar uma OS aprovada"
                    : `Não é possível cancelar uma OS com status ${result.currentStatus}`,
              }),
            };
          case "concurrent_update":
            return { status: 409, body: jobStatusConflictBody() };
          case "ok":
            break;
        }
        const updated = result.job;

        afterCommit(() =>
          emitPublicApiWebhookEvent(apiKeyActor(apiKey, c), {
            organizationId: apiKey.organizationId,
            eventType: "job.canceled",
            payload: {
              id: updated.id,
              jobId: updated.jobId,
              status: updated.status,
            },
          }),
        );

        return {
          status: 200,
          body: { data: updated },
          resourceType: "job" as const,
          resourceId: updated.id,
        };
      });
    },
  );
