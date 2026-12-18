import {
  buildLocalStandardsSnapshot,
  getLocalJobDetail,
  getLocalMethodDetail,
  localStandardsPerformedAt,
  resolveLocalDraftStandards,
  saveLocalJobExecution,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import {
  buildCalibrationLocationSnapshot,
  buildCalibrationPhaseSnapshot,
  isCalibrationLocationSnapshot,
  isCalibrationPhaseSnapshot,
  type MethodEngine,
} from "@calibra-facil/method-definition";
import {
  ExecuteJobSchema,
  resolveExecutionPerformedAt,
  SubmitForReviewSchema,
  validateCalibrationRecordForSubmit,
} from "@calibra-facil/schemas";
import { toRecord } from "@calibra-facil/shared/record";
import type { LocalServerConfig } from "./bootstrap";
import { executeLocalCompiledMethod } from "./execution";
import { getLocalRequestContext } from "./request-context";
import { errorBody, invalidBody } from "./error-body";

type JobCommandResult = {
  status: 200 | 400 | 404;
  body: object;
};

const submitBodySchema = SubmitForReviewSchema.extend({
  methodDeviations: ExecuteJobSchema.shape.methodDeviations,
});

type CommandContext = {
  config: LocalServerConfig;
  database: LocalDatabase;
  engine: MethodEngine;
};

export function executeLocalJob(
  context: CommandContext,
  routeId: string,
  body: unknown,
): JobCommandResult {
  const parsed = ExecuteJobSchema.safeParse(body);
  if (!parsed.success) return invalidJobBody(parsed.error.issues);
  const input = parsed.data;
  const { config, database } = context;

  const current = getLocalJobDetail(database, routeId);
  if (!current) return jobNotFound();

  const actorUserId = getLocalRequestContext(config, database).userId;
  const recordedBy = actorUserId ?? "local";
  const calibrationLocationSnapshot = buildCalibrationLocationSnapshot(
    input.calibrationLocation,
    storedLocation(current.calibrationLocationSnapshot),
    recordedBy,
  );
  const calibrationPhaseSnapshot = buildCalibrationPhaseSnapshot(
    input.calibrationPhases,
    storedPhases(current.calibrationPhaseSnapshot),
    recordedBy,
  );
  const { snapshot: standardsSnapshot, warnings } = resolveLocalDraftStandards(
    database,
    {
      selectedStandardIds: input.selectedStandardIds,
      data: input.data,
      performedAt: localStandardsPerformedAt(
        input.performedAt,
        current.performedAt,
      ),
      savedStandardsSnapshot: current.standardsSnapshot,
    },
  );
  const results = executeFrozenMethod(context.engine, database, current, {
    data: input.data,
    standardsSnapshot,
    fallbackResults: input.results,
    environment: input.environment,
    calibrationPhaseSnapshot,
    requireSuccess: false,
  });
  const job = saveLocalJobExecution(database, {
    routeId,
    data: input.data,
    results,
    selectedStandardIds: input.selectedStandardIds,
    environment: input.environment,
    calibrationLocationSnapshot,
    calibrationPhaseSnapshot,
    methodDeviations: input.methodDeviations,
    performedAt: input.performedAt,
    actorUserId,
    deviceId: config.deviceId,
  });

  return {
    status: 200,
    body: { message: "Dados salvos com sucesso", data: job, warnings },
  };
}

export function submitLocalJob(
  context: CommandContext,
  routeId: string,
  body: unknown,
): JobCommandResult {
  const parsed = submitBodySchema.safeParse(body);
  if (!parsed.success) return invalidJobBody(parsed.error.issues);
  const input = parsed.data;
  const { config, database } = context;

  const current = getLocalJobDetail(database, routeId);
  if (!current) return jobNotFound();

  const actorUserId = getLocalRequestContext(config, database).userId;
  const recordedBy = actorUserId ?? "local";
  const calibrationLocationSnapshot = buildCalibrationLocationSnapshot(
    input.calibrationLocation,
    storedLocation(current.calibrationLocationSnapshot),
    recordedBy,
  );
  const calibrationPhaseSnapshot = buildCalibrationPhaseSnapshot(
    input.calibrationPhases,
    storedPhases(current.calibrationPhaseSnapshot),
    recordedBy,
  );
  const calibrationRecordError = validateCalibrationRecordForSubmit({
    location: calibrationLocationSnapshot,
    phases: calibrationPhaseSnapshot,
  });
  if (calibrationRecordError) {
    return {
      status: 400,
      body: errorBody("invalid_request", calibrationRecordError),
    };
  }
  const performedAtError = resolveExecutionPerformedAt({
    performedAt: input.performedAt,
    backdateReason: input.backdateReason,
  });
  if (!performedAtError.ok) {
    return {
      status: 400,
      body: errorBody("invalid_request", performedAtError.message),
    };
  }
  const standardsSnapshot = buildLocalStandardsSnapshot(
    database,
    input.selectedStandardIds,
    input.data,
    localStandardsPerformedAt(input.performedAt, null),
  );
  const results = executeFrozenMethod(context.engine, database, current, {
    data: input.data,
    standardsSnapshot,
    fallbackResults: input.results,
    environment: input.environment,
    calibrationPhaseSnapshot,
    requireSuccess: true,
  });
  const job = saveLocalJobExecution(database, {
    routeId,
    data: input.data,
    results,
    selectedStandardIds: input.selectedStandardIds,
    environment: input.environment,
    calibrationLocationSnapshot,
    calibrationPhaseSnapshot,
    methodDeviations: input.methodDeviations,
    performedAt: input.performedAt,
    backdateReason: input.backdateReason,
    requireResults: true,
    actorUserId,
    deviceId: config.deviceId,
  });

  return {
    status: 200,
    body: { message: "Job submetido para revisao", data: job },
  };
}

type LocalJob = NonNullable<ReturnType<typeof getLocalJobDetail>>;

function executeFrozenMethod(
  engine: MethodEngine,
  database: LocalDatabase,
  job: LocalJob,
  params: {
    data: Record<string, unknown>;
    standardsSnapshot: unknown;
    fallbackResults: Record<string, unknown> | undefined;
    environment:
      | {
          temperature: number | null;
          humidity: number | null;
          pressure: number | null;
        }
      | undefined;
    calibrationPhaseSnapshot: ReturnType<typeof buildCalibrationPhaseSnapshot>;
    requireSuccess: boolean;
  },
) {
  const methodSnapshot = toRecord(job.methodSnapshot);
  return executeLocalCompiledMethod({
    engine,
    methodSnapshot,
    currentCompiledMethod: currentPublishedCompiledMethod(
      database,
      methodSnapshot,
    ),
    assetSnapshot: toRecord(job.assetSnapshot),
    standardsSnapshot:
      params.standardsSnapshot === undefined
        ? job.standardsSnapshot
        : params.standardsSnapshot,
    data: params.data,
    fallbackResults: recordOrNull(params.fallbackResults),
    environmentalSnapshot: params.environment,
    calibrationPhaseSnapshot: params.calibrationPhaseSnapshot,
    requireSuccess: params.requireSuccess,
  });
}

function currentPublishedCompiledMethod(
  database: LocalDatabase,
  methodSnapshot: Record<string, unknown>,
): unknown {
  const methodId = methodSnapshot.methodId;
  const methodVersion = methodSnapshot.methodVersion;
  if (typeof methodId !== "number") return null;
  const method = getLocalMethodDetail(database, String(methodId));
  if (!method) return null;
  if (typeof methodVersion === "number" && method.version !== methodVersion) {
    return null;
  }
  return method.compiledMethod;
}

function storedLocation(value: unknown) {
  return isCalibrationLocationSnapshot(value) ? value : null;
}

function storedPhases(value: unknown) {
  return isCalibrationPhaseSnapshot(value) ? value : null;
}

function recordOrNull(
  value: Record<string, unknown> | undefined,
): Record<string, unknown> | null {
  return value && Object.keys(value).length > 0 ? value : null;
}

function jobNotFound(): JobCommandResult {
  return { status: 404, body: errorBody("not_found", "Job nao encontrado") };
}

function invalidJobBody(issues: readonly unknown[]): JobCommandResult {
  return {
    status: 400,
    body: invalidBody("Dados invalidos para execucao do job", issues),
  };
}
