import { labelAccreditationMark } from "@calibra-facil/certificate-data";
import { createRouter } from "../../../server/router";
import { jobEndpoints, toApiErrorJson } from "@calibra-facil/contracts";
import { isOneOf } from "@calibra-facil/shared/status-vocabulary";
import { zValidator } from "@hono/zod-validator";
import { DomainError, invalid } from "../../../lib/domain-errors";
import {
  renderLabel,
  defaultRenderOptions,
} from "@calibra-facil/label-rendering";
import { enqueueBackgroundJob } from "../../../lib/background-jobs";
import {
  jobNotFound,
  requireJobRouteId,
  resolveJobRouteId,
} from "../job-access";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import { loadJobFinancialContexts } from "../../finance";
import { loadJobRecordPublicIds } from "../job-record-public-ids";
import { jobListCondition } from "../job-list-condition";
import { resolveTextSearch } from "../../../lib/search";
import type { IntegrationsEnv } from "../../finance";
import {
  calibrationJob,
  asset,
  assetType,
  certificateInput,
  customer,
  organization,
  service,
  user,
  member,
  type AssetSnapshot,
} from "@calibra-facil/db/schema";
import {
  OPEN_JOB_STATUSES,
  CreateJobSchema,
  ListJobsQuerySchema,
  AssignTechnicianSchema,
  SubmitForReviewSchema,
  ApproveJobSchema,
  RejectJobSchema,
  CancelJobSchema,
  ExecuteJobSchema,
  AmendJobSchema,
  WithdrawCertificateSchema,
  FlagJobOutOfToleranceSchema,
} from "@calibra-facil/schemas";
import type {
  JobAmendResponse,
  JobWithdrawCertificateResponse,
  JobDetail,
  JobCreateResponse,
  JobDownloadUrlResponse,
  JobFlagOotResponse,
  JobGenerateLabelResponse,
  JobMutationResponse,
  JobTechniciansResponse,
  JobsListResponse,
  ServerShape,
} from "@calibra-facil/contracts";
import { flagJobOutOfTolerance } from "../oot/oot-notifications";
import { loadJobActivity } from "../job-activity";
import { syncJobStandardLinks } from "../job-standards";
import {
  memberTimeZone,
  requireRole,
  withLabPermission,
  type AuthVariables,
} from "../../../middleware/permission";
import {
  isCalendarDatePast,
  labDayCounter,
  labDaysUntil,
} from "@calibra-facil/shared";
import { eq, and, desc, count, inArray, ne, sql } from "drizzle-orm";
import { assignableMemberCondition } from "../../../lib/tenant-refs";
import {
  createR2Client,
  generatePresignedUrl,
  extractKeyFromUrl,
} from "../../../lib/storage";
import { createCalibrationJob } from "../jobs";
import {
  frozenAccreditationBodyCodeColumn,
  frozenSealColumn,
  frozenSealJoin,
  frozenSealOf,
} from "../certificates/frozen-seal";
import {
  CERTIFICATE_FORMAT_LOCALES,
  certificateLanguageOrDefault,
  resolveCertificateLanguage,
  resolveCertificateLanguageWithSource,
} from "@calibra-facil/shared/certificate-language";
import { documentLanguageOfCertificate } from "@calibra-facil/shared/document-language";
import {
  formatCalendarDate,
  withFormatLocale,
} from "@calibra-facil/shared/format";
import { serviceOrderDocumentMessages } from "@calibra-facil/documents";
import { alias } from "drizzle-orm/pg-core";
import { classifyJobScopeCompliance } from "../../quality";
import { buildUnitScopeCondition } from "../../../lib/units";
import { r2EnvFromUnknown } from "../commands/helpers";
import { approveJob } from "../commands/approve-job";
import { approvalRefusalError } from "../commands/approval-refusals";
import { amendJob } from "../commands/amend-job";
import { withdrawCertificateIn } from "../commands/withdraw-certificate";
import { loadCertificateLifecycles } from "../certificates/certificate-lifecycle";
import { assignJobIn } from "../commands/assign-job";
import { cancelJob } from "../commands/cancel-job";
import { requireJobCommandOk } from "../commands/job-command-result";
import { userJobActor } from "../commands/job-actor";
import { rejectJobIn } from "../commands/reject-job";
import { retryRenderIn } from "../commands/retry-render";
import {
  executeJob,
  submitJob,
  type JobExecutionResult,
} from "../commands/submit-job";
import { jobStatusConflict } from "../commands/job-status-transitions";
import { certificateVerificationUrl } from "@calibra-facil/shared/public-urls";
import { clientIp } from "../../../lib/client-ip";

import {
  laboratoryIsAccredited,
  selfApprovalBlocked,
  unexaminedDoubtsAtApproval,
} from "../commands/approval-gates";
import { allowedJobActions } from "../commands/allowed-actions";
import { requireFreshSession } from "../../../middleware/fresh-session";
import { customerPrimaryIdentifier } from "../../../lib/party-identifiers";
import { methodEngine } from "../../../lib/method-engine";
const approverUser = alias(user, "approverUser");
const rejectorUser = alias(user, "rejectorUser");
const supersedesJob = alias(calibrationJob, "supersedesJob");
const supersededByJob = alias(calibrationJob, "supersededByJob");

function statusConflictFor(jobId: number, organizationId: string) {
  return orgDb(organizationId).transaction((o) => jobStatusConflict(jobId, o));
}

async function jobExecutionRefusal(
  jobId: number,
  organizationId: string,
  result: Exclude<JobExecutionResult, { status: "ok" }>,
): Promise<DomainError> {
  switch (result.status) {
    case "not_found":
      return jobNotFound();
    case "concurrent_update":
      return statusConflictFor(jobId, organizationId);
    case "official_execution_failed":
      return new DomainError({
        code: result.error.code,
        status: result.error.status,
        message: result.error.message,
        details: {
          ...result.error.details,
          diagnostics: toApiErrorJson(result.failure.diagnostics),
        },
      });
    case "precondition_failed":
      return invalid("invalid_request", result.reason);
    case "illegal_transition":
    case "status_payload_mismatch":
    case "invalid_performed_at":
    case "standards_refused":
    case "asset_unavailable":
    case "record_incomplete":
    case "weight_unfit":
    case "competence_missing":
    case "certificate_refused":
      return result.error;
  }
}

const PREFIX = "/api/jobs";

export const jobsRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: IntegrationsEnv;
}>();

mount(jobsRouter, PREFIX, jobEndpoints.list, async (c, { query: filters }) => {
  const memberData = c.get("member");
  const { page, limit } = filters;
  const offset = (page - 1) * limit;
  const timeZone = memberTimeZone(memberData);

  const { countResult, jobs, financialContexts } = await orgDb(
    memberData.organizationId,
  ).transaction(async (o) => {
    const search = await resolveTextSearch(o, "calibration_job", filters.query);
    const whereCondition = jobListCondition(
      memberData,
      { ...filters, search },
      timeZone,
    );
    const [countResult] = await o
      .select({ total: count() })
      .from(calibrationJob)
      .where(whereCondition);

    const pageRows = await o
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(whereCondition)
      .orderBy(desc(calibrationJob.createdAt), desc(calibrationJob.id))
      .limit(limit)
      .offset(offset);
    const pageIds = pageRows.map((row) => row.id);

    const rows =
      pageIds.length === 0
        ? []
        : await o
            .select({
              id: calibrationJob.id,
              publicId: calibrationJob.publicId,
              jobId: calibrationJob.jobId,
              certificateName: calibrationJob.certificateName,
              status: calibrationJob.status,
              dueDate: calibrationJob.dueDate,
              performedAt: calibrationJob.performedAt,
              createdAt: calibrationJob.createdAt,
              updatedAt: calibrationJob.updatedAt,
              approvedAt: calibrationJob.approvedAt,
              customerId: calibrationJob.customerId,
              customerPublicId: customer.publicId,
              customerName: customer.name,
              assetId: calibrationJob.assetId,
              assetPublicId: asset.publicId,
              assetName: asset.name,
              assetTag: asset.tag,
              serviceId: calibrationJob.serviceId,
              serviceName: service.name,
              technicianId: calibrationJob.technicianId,
              technicianName: user.name,
              methodName: calibrationJob.methodName,
              methodVersion: calibrationJob.methodVersion,
            })
            .from(calibrationJob)
            .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
            .innerJoin(asset, eq(calibrationJob.assetId, asset.id))
            .leftJoin(service, eq(calibrationJob.serviceId, service.id))
            .leftJoin(user, eq(calibrationJob.technicianId, user.id))
            .where(inArray(calibrationJob.id, pageIds));
    const rowsById = new Map(rows.map((row) => [row.id, row]));
    const jobs = pageIds.flatMap((id) => {
      const row = rowsById.get(id);
      return row ? [row] : [];
    });

    const financialContexts = await loadJobFinancialContexts(
      memberData.organizationId,
      jobs.map((job) => job.id),
      o,
      timeZone,
    );
    return { countResult, jobs, financialContexts };
  });

  const dueDays = labDayCounter(new Date(), timeZone);
  const jobsWithComputedFields = jobs.map((job) => ({
    ...job,
    methodName: job.methodName ?? undefined,
    methodVersion: job.methodVersion ?? undefined,
    isOverdue: job.dueDate
      ? dueDays.isPast(job.dueDate) && isOneOf(OPEN_JOB_STATUSES, job.status)
      : null,
    daysUntilDue: job.dueDate ? dueDays.daysUntil(job.dueDate) : null,
    ...financialContexts.get(job.id),
  }));

  return {
    data: jobsWithComputedFields,
    pagination: {
      page,
      limit,
      total: countResult?.total ?? 0,
      totalPages: Math.ceil((countResult?.total ?? 0) / limit),
    },
  };
});

mount(jobsRouter, PREFIX, jobEndpoints.get, async (c, { params }) => {
  const memberData = c.get("member");

  const loaded = await orgDb(memberData.organizationId).transaction(
    async (o) => {
      const id = await resolveJobRouteId(params.id, memberData, o);

      if (id === null) {
        return null;
      }

      const [job] = await o
        .select({
          id: calibrationJob.id,
          publicId: calibrationJob.publicId,
          jobId: calibrationJob.jobId,
          certificateName: calibrationJob.certificateName,
          certificateNumberingSnapshot:
            calibrationJob.certificateNumberingSnapshot,
          organizationId: calibrationJob.organizationId,
          unitId: calibrationJob.unitId,
          status: calibrationJob.status,
          dueDate: calibrationJob.dueDate,
          performedAt: calibrationJob.performedAt,
          asFoundConformity: calibrationJob.asFoundConformity,
          asFoundMargins: calibrationJob.asFoundMargins,
          data: calibrationJob.data,
          results: calibrationJob.results,
          standardsSnapshot: calibrationJob.standardsSnapshot,
          environmentalSnapshot: calibrationJob.environmentalSnapshot,
          calibrationLocationSnapshot:
            calibrationJob.calibrationLocationSnapshot,
          calibrationPhaseSnapshot: calibrationJob.calibrationPhaseSnapshot,
          scopeComplianceStatus: calibrationJob.scopeComplianceStatus,
          scopeComplianceFindings: calibrationJob.scopeComplianceFindings,
          scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
          methodDeviations: calibrationJob.methodDeviations,
          assetSnapshot: calibrationJob.assetSnapshot,
          certificateUrl: calibrationJob.certificateUrl,
          certificateSigned: sql<boolean>`${calibrationJob.signatureMetadata} is not null`,
          labelUrl: calibrationJob.labelUrl,
          methodSnapshot: calibrationJob.methodSnapshot,
          createdAt: calibrationJob.createdAt,
          createdBy: calibrationJob.createdBy,
          submittedBy: calibrationJob.submittedBy,
          updatedAt: calibrationJob.updatedAt,
          approvedBy: calibrationJob.approvedBy,
          approvedAt: calibrationJob.approvedAt,
          rejectedBy: calibrationJob.rejectedBy,
          rejectedAt: calibrationJob.rejectedAt,
          rejectionReason: calibrationJob.rejectionReason,
          renderFailure: calibrationJob.renderFailure,
          supersedesId: calibrationJob.supersedesId,
          supersedesPublicId: supersedesJob.publicId,
          supersededById: calibrationJob.supersededById,
          supersededByPublicId: supersededByJob.publicId,
          amendmentNumber: calibrationJob.amendmentNumber,
          amendmentReason: calibrationJob.amendmentReason,
          supersededAt: calibrationJob.supersededAt,
          customerId: calibrationJob.customerId,
          customerPublicId: customer.publicId,
          customerName: customer.name,
          customerTaxId: customerPrimaryIdentifier,
          customerAddress: customer.address,
          labName: organization.name,
          labStreet: organization.street,
          labNumber: organization.number,
          labComplement: organization.complement,
          labLocality: organization.locality,
          labCity: organization.city,
          labSubdivision: organization.subdivision,
          labPostalCode: organization.postalCode,
          assetId: calibrationJob.assetId,
          assetPublicId: asset.publicId,
          assetName: asset.name,
          assetTag: asset.tag,
          assetTypeId: asset.assetTypeId,
          assetSerialNumber: asset.serialNumber,
          assetManufacturer: asset.manufacturer,
          assetModel: asset.model,
          assetBaseMeasurementUnit: asset.baseMeasurementUnit,
          assetSpecifications: asset.specifications,
          assetTypeName: assetType.name,
          assetTypeSlug: assetType.slug,
          assetTypeDefinition: assetType.definition,
          serviceId: calibrationJob.serviceId,
          serviceName: service.name,
          servicePrice: service.price,
          serviceTat: service.tat,
          technicianId: calibrationJob.technicianId,
          technicianName: user.name,
          approverName: approverUser.name,
          rejectorName: rejectorUser.name,
          frozenSeal: frozenSealColumn,
          frozenAccreditationBodyCode: frozenAccreditationBodyCodeColumn,
          frozenCertificateLanguage: certificateInput.language,
          jobCertificateLanguage: calibrationJob.certificateLanguage,
          customerCertificateLanguage: customer.certificateLanguage,
          labCertificateLanguage: organization.certificateLanguage,
        })
        .from(calibrationJob)
        .innerJoin(customer, eq(calibrationJob.customerId, customer.id))
        .leftJoin(
          organization,
          eq(calibrationJob.organizationId, organization.id),
        )
        .innerJoin(asset, eq(calibrationJob.assetId, asset.id))
        .leftJoin(
          supersedesJob,
          eq(calibrationJob.supersedesId, supersedesJob.id),
        )
        .leftJoin(
          supersededByJob,
          eq(calibrationJob.supersededById, supersededByJob.id),
        )
        .leftJoin(assetType, eq(asset.assetTypeId, assetType.id))
        .leftJoin(service, eq(calibrationJob.serviceId, service.id))
        .leftJoin(user, eq(calibrationJob.technicianId, user.id))
        .leftJoin(approverUser, eq(calibrationJob.approvedBy, approverUser.id))
        .leftJoin(rejectorUser, eq(calibrationJob.rejectedBy, rejectorUser.id))
        .leftJoin(certificateInput, frozenSealJoin)
        .where(
          and(
            eq(calibrationJob.id, id),
            eq(calibrationJob.organizationId, memberData.organizationId),
            buildUnitScopeCondition(calibrationJob.unitId, memberData),
          ),
        )
        .limit(1);

      if (!job) {
        return null;
      }

      const financialContextMap = await loadJobFinancialContexts(
        memberData.organizationId,
        [job.id],
        o,
        memberTimeZone(memberData),
      );
      const certificateLifecycle =
        (await loadCertificateLifecycles(o, [job])).get(job.id) ?? null;
      const recordPublicIds = await loadJobRecordPublicIds(
        o,
        memberData.organizationId,
        job,
      );
      const [amendmentInProgress] =
        job.status === "APPROVED"
          ? await o
              .select({
                id: calibrationJob.id,
                publicId: calibrationJob.publicId,
                jobId: calibrationJob.jobId,
                status: calibrationJob.status,
              })
              .from(calibrationJob)
              .where(
                and(
                  eq(calibrationJob.supersedesId, job.id),
                  ne(calibrationJob.status, "CANCELED"),
                ),
              )
              .limit(1)
          : [];
      const approvalBlockedForMember =
        job.status === "REVIEW"
          ? await selfApprovalBlocked(
              {
                job,
                organizationId: memberData.organizationId,
                approverId: memberData.userId,
                accredited: await laboratoryIsAccredited(
                  memberData.organizationId,
                  o,
                ),
              },
              o,
            )
          : false;
      const scopeAssessment =
        job.status === "REVIEW" && job.methodSnapshot
          ? await classifyJobScopeCompliance(
              {
                organizationId: memberData.organizationId,
                unitId: job.unitId,
                methodSnapshot: job.methodSnapshot,
                assetSnapshot: job.assetSnapshot,
                data: job.data,
                results: job.results,
                atDate: new Date(),
              },
              o,
            )
          : null;
      const unexaminedFirstOrderDoubts =
        job.status === "REVIEW" && job.methodSnapshot
          ? await unexaminedDoubtsAtApproval(job, o)
          : [];
      return {
        job,
        recordPublicIds,
        financialContextMap,
        certificateLifecycle,
        amendmentInProgress: amendmentInProgress ?? null,
        approvalBlockedForMember,
        scopeAssessment,
        unexaminedFirstOrderDoubts,
      };
    },
  );
  if (!loaded) {
    throw jobNotFound();
  }
  const {
    job: loadedJob,
    recordPublicIds,
    financialContextMap,
    certificateLifecycle,
    amendmentInProgress,
    approvalBlockedForMember,
    scopeAssessment,
    unexaminedFirstOrderDoubts,
  } = loaded;
  const {
    frozenSeal,
    frozenAccreditationBodyCode,
    frozenCertificateLanguage,
    jobCertificateLanguage,
    customerCertificateLanguage,
    labCertificateLanguage,
    submittedBy: _submittedBy,
    ...job
  } = loadedJob;
  const derivedAssetSnapshot =
    job.assetSnapshot ??
    (job.status === "REJECTED" ||
    OPEN_JOB_STATUSES.some((status) => status === job.status)
      ? ({
          assetId: job.assetId,
          assetTypeId: job.assetTypeId ?? 0,
          assetTypeName: job.assetTypeName ?? "",
          assetTypeSlug: job.assetTypeSlug ?? "",
          baseMeasurementUnit: job.assetBaseMeasurementUnit ?? null,
          name: job.assetName ?? "",
          tag: job.assetTag ?? "",
          serialNumber: job.assetSerialNumber ?? "",
          manufacturer: job.assetManufacturer,
          model: job.assetModel,
          specifications: job.assetSpecifications,
          capturedAt: new Date().toISOString(),
        } satisfies AssetSnapshot)
      : null);

  const now = new Date();
  const timeZone = memberTimeZone(memberData);
  const result = {
    ...job,
    ...recordPublicIds,
    assetSnapshot: derivedAssetSnapshot,
    accreditationSeal: frozenSealOf(frozenSeal, frozenAccreditationBodyCode),
    unexaminedFirstOrderDoubts,
    scopeAssessment: scopeAssessment
      ? {
          verdict: scopeAssessment.verdict,
          status: scopeAssessment.compliance?.status ?? null,
          findings: scopeAssessment.compliance?.findings ?? [],
          pointsTotal: scopeAssessment.compliance?.pointsTotal ?? 0,
          pointsEvaluated: scopeAssessment.compliance?.pointsEvaluated ?? 0,
        }
      : null,
    certificateLanguage: frozenCertificateLanguage
      ? {
          language: certificateLanguageOrDefault(frozenCertificateLanguage),
          source: "frozen" as const,
        }
      : resolveCertificateLanguageWithSource({
          job: jobCertificateLanguage,
          customer: customerCertificateLanguage,
          laboratory: labCertificateLanguage,
        }),
    certificateLifecycle: certificateLifecycle
      ? {
          status: certificateLifecycle.status,
          changedAt: certificateLifecycle.latest
            ? new Date(certificateLifecycle.latest.occurredAt)
            : null,
          reason: certificateLifecycle.latest?.reason ?? null,
        }
      : null,
    amendmentInProgress,
    allowedActions: allowedJobActions({
      status: job.status,
      member: memberData,
      selfApprovalBlocked: approvalBlockedForMember,
      certificateStatus: certificateLifecycle?.status ?? null,
      amendmentInProgress: amendmentInProgress !== null,
    }),
    isOverdue: job.dueDate
      ? isCalendarDatePast(job.dueDate, now, timeZone) &&
        isOneOf(OPEN_JOB_STATUSES, job.status)
      : null,
    daysUntilDue: job.dueDate ? labDaysUntil(job.dueDate, now, timeZone) : null,
    ...financialContextMap.get(job.id),
  };

  return result;
});

mount(jobsRouter, PREFIX, jobEndpoints.activity, async (c, { params }) => {
  const memberData = c.get("member");
  const activity = await orgDb(memberData.organizationId).transaction(
    async (o) => {
      const id = await resolveJobRouteId(params.id, memberData, o);
      if (id === null) return null;
      return loadJobActivity(o, memberData.organizationId, id);
    },
  );
  if (activity === null) throw jobNotFound();
  return activity;
});

mount(jobsRouter, PREFIX, jobEndpoints.create, async (c, { body }) => {
  const memberData = c.get("member");
  const input = body;

  const activeUnitId = memberData.activeUnitId;
  if (!activeUnitId) {
    throw invalid(
      "unit_active_required",
      "Selecione uma unidade específica para criar ordens",
    );
  }

  const newJob = await withOrg(
    memberData.organizationId,
    requestActor(c),
    async (ctx) => {
      const job = await createCalibrationJob({
        organizationId: ctx.org,
        unitId: activeUnitId,
        createdBy: ctx.actor.userId,
        assetId: input.assetId,
        serviceId: input.serviceId,
        technicianId: input.technicianId,
        dueDate: input.dueDate,
        sourceServiceOrderId: input.sourceServiceOrderId ?? null,
        ipAddress: ctx.actor.ipAddress,
        executor: ctx.tx,
      });

      const { technicianId } = job;
      if (technicianId) {
        await ctx.notify("JOB_ASSIGNED", {
          jobId: job.id,
          technicianId,
          assignedByUserId: ctx.actor.userId,
        });
      }
      return job;
    },
  );

  return newJob;
});

mount(jobsRouter, PREFIX, jobEndpoints.assign, async (c, { params, body }) => {
  const memberData = c.get("member");
  const id = await requireJobRouteId(params.id, memberData);
  const input = body;

  const assigned = await withOrg(
    memberData.organizationId,
    requestActor(c),
    async (ctx) => {
      const result = await requireJobCommandOk(
        ctx.o,
        id,
        await assignJobIn(ctx.o, {
          actor: userJobActor(ctx.actor),
          jobId: id,
          organizationId: ctx.org,
          unitScope: memberData,
          technicianId: input.technicianId,
        }),
      );
      await ctx.notify("JOB_ASSIGNED", {
        jobId: id,
        technicianId: input.technicianId,
        assignedByUserId: ctx.actor.userId,
      });
      return result;
    },
  );

  return {
    message: `Job atribuido a ${assigned.technicianName}`,
    data: assigned.job,
  };
});

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.submitExecution,
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const session = c.get("session");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const result = await submitJob({
      engine: methodEngine(),
      actor: {
        kind: "user",
        userId: session.user.id,
        ipAddress: clientIp(c),
      },
      jobId: id,
      organizationId: memberData.organizationId,
      timeZone: memberTimeZone(memberData),
      unitScope: memberData,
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
      throw await jobExecutionRefusal(id, memberData.organizationId, result);
    }

    return {
      message: "Job submetido para revisão",
      data: result.job,
    };
  },
);

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.saveExecution,
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const session = c.get("session");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const result = await executeJob({
      engine: methodEngine(),
      actor: {
        kind: "user",
        userId: session.user.id,
        ipAddress: clientIp(c),
      },
      jobId: id,
      organizationId: memberData.organizationId,
      timeZone: memberTimeZone(memberData),
      unitScope: memberData,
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
      throw await jobExecutionRefusal(id, memberData.organizationId, result);
    }

    return {
      message: "Dados salvos com sucesso",
      data: result.job,
      warnings: result.warnings,
    };
  },
);

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.approve,
  [requireFreshSession],
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const result = await approveJob({
      jobId: id,
      actor: { kind: "user", member: memberData },
      values: input,
      metadata: { ipAddress: clientIp(c) },
      completion: { kind: "generate_certificate_pdf", integrationsEnv: c.env },
    });
    if (result.status !== "approved") throw approvalRefusalError(result);

    return {
      message: "Gerando certificado...",
      data: result.job,
    };
  },
);

mount(jobsRouter, PREFIX, jobEndpoints.reject, async (c, { params, body }) => {
  const memberData = c.get("member");
  const id = await requireJobRouteId(params.id, memberData);
  const input = body;

  const rejected = await withOrg(
    memberData.organizationId,
    requestActor(c),
    async (ctx) => {
      const result = await requireJobCommandOk(
        ctx.o,
        id,
        await rejectJobIn(ctx.o, {
          actor: userJobActor(ctx.actor),
          jobId: id,
          organizationId: ctx.org,
          unitScope: memberData,
          reason: input.reason,
        }),
      );
      await ctx.notify("JOB_REJECTED", {
        jobId: id,
        rejectedByUserId: ctx.actor.userId,
        reason: input.reason,
      });
      return result.job;
    },
  );

  return {
    message: "Job rejeitado",
    data: rejected,
  };
});

mount(jobsRouter, PREFIX, jobEndpoints.retryRender, async (c, { params }) => {
  const memberData = c.get("member");
  const id = await requireJobRouteId(params.id, memberData);

  const retried = await withOrg(
    memberData.organizationId,
    requestActor(c),
    async (ctx) =>
      requireJobCommandOk(
        ctx.o,
        id,
        await retryRenderIn(ctx, {
          actor: userJobActor(ctx.actor),
          jobId: id,
          organizationId: ctx.org,
          unitScope: memberData,
        }),
      ),
  );

  return {
    message: "Emissão do certificado reenviada",
    data: retried.job,
  };
});

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.flagOutOfTolerance,
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const flagged = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        const [scoped] = await ctx.o
          .select({
            id: calibrationJob.id,
            asFoundConformity: calibrationJob.asFoundConformity,
          })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.id, id),
              eq(calibrationJob.organizationId, ctx.org),
              buildUnitScopeCondition(calibrationJob.unitId, memberData),
            ),
          )
          .limit(1);

        if (!scoped) throw jobNotFound();

        const result = await flagJobOutOfTolerance(
          {
            organizationId: ctx.org,
            actorUserId: ctx.actor.userId,
            jobId: id,
            description: input.description,
            affectedScope: input.affectedScope,
            notifyCustomer: input.notifyCustomer,
            triggerSource:
              scoped.asFoundConformity === "NON_CONFORMING"
                ? "as_found_verdict"
                : "manual",
          },
          ctx,
        );
        if (!result.ok) {
          throw new DomainError({
            code: result.code,
            status: result.status,
            message: result.message,
          });
        }
        return result;
      },
    );

    return {
      message: "Não conformidade registrada",
      data: { nc: flagged.nc, notification: flagged.notification },
    };
  },
);

mount(jobsRouter, PREFIX, jobEndpoints.cancel, async (c, { params, body }) => {
  const memberData = c.get("member");
  const id = await requireJobRouteId(params.id, memberData);
  const input = body;

  const canceled = await withOrg(
    memberData.organizationId,
    requestActor(c),
    async (ctx) =>
      requireJobCommandOk(
        ctx.o,
        id,
        await cancelJob(ctx, {
          actor: userJobActor(ctx.actor),
          jobId: id,
          organizationId: ctx.org,
          unitScope: memberData,
          reason: input.reason,
        }),
      ),
  );

  return {
    message: "Job cancelado",
    data: canceled.job,
  };
});

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.amend,
  [zValidator("json", AmendJobSchema)],
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const { originalJob, amendedJob, amendmentNumber } = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        const amended = await requireJobCommandOk(
          ctx.o,
          id,
          await amendJob(ctx, {
            actor: userJobActor(ctx.actor),
            jobId: id,
            organizationId: ctx.org,
            unitScope: memberData,
            reason: input.reason,
            ...(input.certificateLanguage
              ? { certificateLanguage: input.certificateLanguage }
              : {}),
          }),
        );

        await syncJobStandardLinks(
          amended.amendedJob.id,
          amended.originalJob.standardsSnapshot,
          amended.originalJob.performedAt,
          ctx.org,
          ctx.o,
        );
        return amended;
      },
    );

    return {
      message: "Retificação criada com sucesso",
      originalJob: {
        id: originalJob.id,
        jobId: originalJob.jobId,
        status: "APPROVED" as const,
      },
      amendedJob: {
        id: amendedJob.id,
        publicId: amendedJob.publicId,
        jobId: amendedJob.jobId,
        status: "DRAFT" as const,
        amendmentNumber,
      },
    };
  },
);

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.withdrawCertificate,
  [
    requireRole(["admin", "owner"]),
    zValidator("json", WithdrawCertificateSchema),
  ],
  async (c, { params, body }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);
    const input = body;

    const outcome = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) =>
        requireJobCommandOk(
          ctx.o,
          id,
          await withdrawCertificateIn(ctx.o, {
            actor: userJobActor(ctx.actor),
            jobId: id,
            organizationId: ctx.org,
            unitScope: memberData,
            reason: input.reason,
          }),
        ),
    );

    return {
      message: "Certificado retirado com sucesso",
      job: {
        id: outcome.jobId,
        jobId: outcome.jobNumber,
        status: outcome.jobStatus,
      },
      certificateStatus: "WITHDRAWN" as const,
      withdrawnAt: outcome.withdrawnAt.toISOString(),
    };
  },
);

mount(jobsRouter, PREFIX, jobEndpoints.listTechnicians, async (c) => {
  const memberData = c.get("member");

  const technicians = await orgDb(memberData.organizationId).transaction((o) =>
    o
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: member.role,
      })
      .from(member)
      .innerJoin(user, eq(member.userId, user.id))
      .where(
        assignableMemberCondition(
          {
            organizationId: memberData.organizationId,
            unitId: memberData.activeUnitId,
          },
          o,
        ),
      )
      .orderBy(user.name),
  );

  return {
    data: technicians,
  };
});

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.getCertificateDownloadUrl,
  async (c, { params }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);

    const [job] = await orgDb(memberData.organizationId).transaction((o) =>
      o
        .select({ certificateUrl: calibrationJob.certificateUrl })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, id),
            eq(calibrationJob.organizationId, memberData.organizationId),
            buildUnitScopeCondition(calibrationJob.unitId, memberData),
          ),
        )
        .limit(1),
    );

    if (!job) {
      throw jobNotFound();
    }

    if (!job.certificateUrl) {
      throw invalid(
        "certificate_not_ready",
        "Certificado ainda não foi gerado",
      );
    }

    const env = r2EnvFromUnknown(c.env);

    const key = extractKeyFromUrl(job.certificateUrl);
    const client = createR2Client(env);
    const url = await generatePresignedUrl(client, env.R2_BUCKET_NAME, key);

    return { url };
  },
);

mount(jobsRouter, PREFIX, jobEndpoints.generateLabel, async (c, { params }) => {
  const memberData = c.get("member");
  const session = c.get("session");
  const id = await requireJobRouteId(params.id, memberData);

  const [job] = await orgDb(memberData.organizationId).transaction((o) =>
    o
      .select({
        id: calibrationJob.id,
        status: calibrationJob.status,
        labelUrl: calibrationJob.labelUrl,
      })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.id, id),
          eq(calibrationJob.organizationId, memberData.organizationId),
          buildUnitScopeCondition(calibrationJob.unitId, memberData),
        ),
      )
      .limit(1),
  );

  if (!job) {
    throw jobNotFound();
  }

  if (job.status !== "APPROVED") {
    throw invalid(
      "invalid_request",
      "Apenas jobs aprovados podem ter etiquetas geradas",
    );
  }

  await enqueueBackgroundJob({
    type: "LABEL",
    jobId: id,
    userId: session.user.id,
  });

  return {
    message: "Gerando etiqueta...",
    jobId: id,
  };
});

mount(
  jobsRouter,
  PREFIX,
  jobEndpoints.getLabelDownloadUrl,
  async (c, { params }) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(params.id, memberData);

    const [job] = await orgDb(memberData.organizationId).transaction((o) =>
      o
        .select({ labelUrl: calibrationJob.labelUrl })
        .from(calibrationJob)
        .where(
          and(
            eq(calibrationJob.id, id),
            eq(calibrationJob.organizationId, memberData.organizationId),
            buildUnitScopeCondition(calibrationJob.unitId, memberData),
          ),
        )
        .limit(1),
    );

    if (!job) {
      throw jobNotFound();
    }

    if (!job.labelUrl) {
      throw invalid("invalid_request", "Etiqueta ainda não foi gerada");
    }

    const env = r2EnvFromUnknown(c.env);

    const key = extractKeyFromUrl(job.labelUrl);
    const client = createR2Client(env);
    const url = await generatePresignedUrl(client, env.R2_BUCKET_NAME, key);

    return { url };
  },
);

jobsRouter.get(
  "/:id/label-commands",
  ...withLabPermission({ calibration: ["read"] }),
  async (c) => {
    const memberData = c.get("member");
    const id = await requireJobRouteId(c.req.param("id"), memberData);

    const [job] = await orgDb(memberData.organizationId).transaction((o) =>
      o
        .select({
          jobId: calibrationJob.jobId,
          performedAt: calibrationJob.performedAt,
          verificationToken: calibrationJob.verificationToken,
          labName: organization.name,
          labTimeZone: organization.timeZone,
          labCertificateLanguage: organization.certificateLanguage,
          customerCertificateLanguage: customer.certificateLanguage,
          jobCertificateLanguage: calibrationJob.certificateLanguage,
          assetTag: asset.tag,
          frozenInputId: certificateInput.id,
          frozenLanguage: certificateInput.language,
          frozenInput: certificateInput.input,
        })
        .from(calibrationJob)
        .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
        .leftJoin(customer, eq(calibrationJob.customerId, customer.id))
        .leftJoin(
          organization,
          eq(calibrationJob.organizationId, organization.id),
        )
        .leftJoin(certificateInput, frozenSealJoin)
        .where(
          and(
            eq(calibrationJob.id, id),
            eq(calibrationJob.organizationId, memberData.organizationId),
            buildUnitScopeCondition(calibrationJob.unitId, memberData),
          ),
        )
        .limit(1),
    );

    if (!job) {
      throw jobNotFound();
    }

    const dpi = c.req.query("dpi") === "300" ? 300 : 203;
    const language = c.req.query("lang") === "tspl" ? "tspl" : "zpl";
    const certificateLanguage =
      job.frozenInputId !== null
        ? certificateLanguageOrDefault(job.frozenLanguage)
        : resolveCertificateLanguage({
            job: job.jobCertificateLanguage,
            customer: job.customerCertificateLanguage,
            laboratory: job.labCertificateLanguage,
          });
    const words = serviceOrderDocumentMessages(
      documentLanguageOfCertificate(certificateLanguage),
    ).label;
    const calibrationDateText = withFormatLocale(
      CERTIFICATE_FORMAT_LOCALES[certificateLanguage],
      () =>
        formatCalendarDate(job.performedAt, "date", {
          empty: "-",
          ...(job.labTimeZone ? { timeZone: job.labTimeZone } : {}),
        }),
    );
    const commands = renderLabel(
      {
        certNumber: job.jobId,
        labName: job.labName ?? "",
        assetTag: job.assetTag ?? "-",
        calibrationDateText,
        verifyUrl: certificateVerificationUrl(job.verificationToken),
        accreditationText:
          labelAccreditationMark(job.frozenInput)?.text ?? null,
        text: {
          calibrated: words.calibrated,
          tag: words.tag,
          date: words.date,
        },
      },
      defaultRenderOptions(language, dpi),
    );

    return c.text(commands);
  },
);
