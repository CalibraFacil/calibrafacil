import { DomainError } from "../../../../lib/domain-errors";
import { createRouter } from "../../../../server/router";
import { orgDb } from "../../../../lib/org-db";
import { reportServerError } from "../../../../lib/observability";
import { zValidator } from "@hono/zod-validator";
import {
  ExecuteJobSchema,
  SubmitForReviewSchema,
} from "@calibra-facil/schemas";
import {
  buildPublicApiError,
  getResourceExternalId,
  upsertResourceExternalId,
} from "../../public-api";
import {
  emitPublicApiWebhookEvent,
  stagePublicApiWebhookEvent,
} from "../../public-api-webhooks";
import { requireApiScope } from "../../../../middleware/api-key-auth";
import {
  createCalibrationJob,
  executeJob,
  submitJob,
  editJob,
} from "../../../jobs";
import { type PublicApiRouteEnv } from "./env";
import { JobCreatePublicSchema, PublicUpdateJobSchema } from "./schemas";
import { apiKeyActor } from "./actor";
import { withIdempotentCommand, withIdempotentMutation } from "./idempotency";
import {
  resolveAssetId,
  resolveExternalResourceId,
  resolveUnitIdForWrite,
} from "./resolvers";
import {
  jobStatusConflictBody,
  publicApiJobActor,
  publicApiJobExecutionRefusal,
} from "./job-support";
import { methodEngine } from "../../../../lib/method-engine";

export const jobWriteRoutes = createRouter<PublicApiRouteEnv>()
  .post(
    "/jobs",
    requireApiScope("jobs:write"),
    zValidator("json", JobCreatePublicSchema),
    async (c) => {
      const apiKey = c.get("apiKey");
      const input = c.req.valid("json");

      return withIdempotentMutation(
        c,
        input,
        async (ctx) => {
          const assetId = await resolveAssetId(
            {
              organizationId: apiKey.organizationId,
              assetId: input.assetId,
              assetExternalId: input.assetExternalId,
            },
            ctx.o,
          );

          if (!assetId) {
            return {
              status: 404,
              body: buildPublicApiError({
                code: "asset_not_found",
                message: "Ativo não encontrado",
              }),
            };
          }

          const unitId = await resolveUnitIdForWrite(
            {
              organizationId: apiKey.organizationId,
              requestedUnitId: input.unitId,
            },
            ctx.o,
          );

          const created = await createCalibrationJob({
            organizationId: apiKey.organizationId,
            unitId,
            createdBy: ctx.actor.userId,
            assetId,
            serviceId: input.serviceId,
            technicianId: input.technicianId,
            dueDate: input.dueDate,
            ipAddress: ctx.actor.ipAddress,
            executor: ctx.tx,
          });

          const externalId = input.externalId?.trim();
          if (externalId) {
            await upsertResourceExternalId(
              {
                organizationId: apiKey.organizationId,
                apiKeyId: apiKey.id,
                resourceType: "job",
                resourceId: created.id,
                externalId,
              },
              ctx.o,
            );
          }

          const body = {
            data: {
              id: created.id,
              jobId: created.jobId,
              status: created.status,
              dueDate: created.dueDate,
              externalId: externalId ?? null,
            },
          };

          if (input.technicianId) {
            const technicianId = input.technicianId;
            await ctx.notify("JOB_ASSIGNED", {
              jobId: created.id,
              technicianId,
              assignedByUserId: ctx.actor.userId,
            });
          }
          await stagePublicApiWebhookEvent(ctx, {
            organizationId: apiKey.organizationId,
            eventType: "job.created",
            payload: body.data,
          });

          return {
            status: 201,
            body,
            resourceType: "job" as const,
            resourceId: created.id,
          };
        },
        {
          mapError: (error) => {
            if (error instanceof DomainError && error.status < 500) {
              return {
                status: error.status,
                body: buildPublicApiError({
                  code: error.code,
                  message: error.message,
                }),
              };
            }
            reportServerError(error, {
              surface: "public-api",
              tags: {
                step: "job-create",
                organizationId: apiKey.organizationId,
              },
            });
            return {
              status: 500,
              body: buildPublicApiError({
                code: "job_create_failed",
                message: "Falha ao criar OS",
              }),
            };
          },
        },
      );
    },
  )
  .patch(
    "/jobs/:id",
    requireApiScope("jobs:write"),
    zValidator("json", PublicUpdateJobSchema),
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

      const result = await editJob({
        actor: publicApiJobActor(apiKey, c),
        jobId: resolvedId,
        organizationId: apiKey.organizationId,
        unitScope: null,
        technicianId: input.technicianId,
        dueDate: input.dueDate,
      });
      switch (result.status) {
        case "not_found":
          return c.json(
            buildPublicApiError({
              code: "job_not_found",
              message: "OS não encontrada",
            }),
            404,
          );
        case "illegal_transition":
          return c.json(
            buildPublicApiError({
              code: result.error.code,
              message: `Não é possível atualizar uma OS com status ${result.currentStatus}`,
            }),
            409,
          );
        case "technician_not_found":
          return c.json(
            buildPublicApiError({
              code: result.error.code,
              message: "Técnico não encontrado ou sem permissão",
            }),
            400,
          );
        case "competence_missing":
          return c.json(
            buildPublicApiError({
              code: result.error.code,
              message: result.error.message,
            }),
            422,
          );
        case "concurrent_update":
          return c.json(jobStatusConflictBody(), 409);
        case "ok":
          break;
      }
      const updated = result.job;

      const externalId = input.externalId?.trim();
      if (externalId) {
        await orgDb(apiKey.organizationId).transaction((o) =>
          upsertResourceExternalId(
            {
              organizationId: apiKey.organizationId,
              apiKeyId: apiKey.id,
              resourceType: "job",
              resourceId: resolvedId,
              externalId,
            },
            o,
          ),
        );
      }

      const body = {
        data: {
          ...updated,
          externalId:
            externalId ??
            (await orgDb(apiKey.organizationId).transaction((o) =>
              getResourceExternalId(
                {
                  organizationId: apiKey.organizationId,
                  resourceType: "job",
                  resourceId: resolvedId,
                },
                o,
              ),
            )),
        },
      };

      await emitPublicApiWebhookEvent(apiKeyActor(apiKey, c), {
        organizationId: apiKey.organizationId,
        eventType: "job.updated",
        payload: body.data,
      });

      return c.json(body);
    },
  )
  .post(
    "/jobs/:id/results",
    requireApiScope("jobs:write"),
    zValidator("json", ExecuteJobSchema),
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
        const result = await executeJob({
          engine: methodEngine(),
          actor: publicApiJobActor(apiKey, c),
          jobId: resolvedId,
          organizationId: apiKey.organizationId,
          unitScope: null,
          data: input.data,
          clientResults: input.results,
          performedAt: input.performedAt,
          selectedStandardIds: input.selectedStandardIds,
          environment: input.environment,
          calibrationLocation: input.calibrationLocation,
          calibrationPhases: input.calibrationPhases,
          methodDeviations: input.methodDeviations,
        });
        if (result.status !== "ok") {
          return publicApiJobExecutionRefusal(
            result,
            "A OS não aceita atualização de resultados neste status",
          );
        }

        const updated = result.job;
        const body = { data: updated, warnings: result.warnings };

        afterCommit(() =>
          emitPublicApiWebhookEvent(apiKeyActor(apiKey, c), {
            organizationId: apiKey.organizationId,
            eventType: "job.results_submitted",
            payload: body.data,
          }),
        );

        return {
          status: 200,
          body,
          resourceType: "job" as const,
          resourceId: updated.id,
        };
      });
    },
  )
  .post(
    "/jobs/:id/submit",
    requireApiScope("jobs:write"),
    zValidator("json", SubmitForReviewSchema),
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
        const result = await submitJob({
          engine: methodEngine(),
          actor: publicApiJobActor(apiKey, c),
          jobId: resolvedId,
          organizationId: apiKey.organizationId,
          unitScope: null,
          data: input.data,
          clientResults: input.results,
          performedAt: input.performedAt,
          backdateReason: input.backdateReason,
          selectedStandardIds: input.selectedStandardIds,
          environment: input.environment,
          calibrationLocation: input.calibrationLocation,
          calibrationPhases: input.calibrationPhases,
        });
        if (result.status !== "ok") {
          return publicApiJobExecutionRefusal(
            result,
            "A OS não pode ser submetida neste status",
          );
        }

        return {
          status: 200,
          body: { data: result.job },
          resourceType: "job" as const,
          resourceId: result.job.id,
        };
      });
    },
  );
