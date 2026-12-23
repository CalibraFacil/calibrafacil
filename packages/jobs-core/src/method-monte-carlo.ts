import { db } from "@calibra-facil/db";
import {
  forOrg,
  type OrgDb,
  type OrgExecutor,
} from "@calibra-facil/db/for-org";
import {
  calibrationMethod,
  methodAuditLog,
  methodMonteCarloRun,
} from "@calibra-facil/db/schema";
import { loadMathEngine, type MathEngine } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  methodContentFingerprint,
  runMonteCarloValidationStepwise,
  storedMethodDraft,
  type MethodPreviewScenario,
  type MonteCarloRunStop,
} from "@calibra-facil/method-definition";
import type { MethodMonteCarloValidationBackgroundJobMessage } from "@calibra-facil/schemas";
import {
  ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
  METHOD_MACHINE,
  METHOD_MONTE_CARLO_RUN_MACHINE,
  type MethodMonteCarloRunStatus,
} from "@calibra-facil/schemas/machines";
import { isRecord } from "@calibra-facil/shared/record";
import { and, eq, inArray } from "drizzle-orm";
import {
  threadSimulator,
  type MonteCarloSimulator,
} from "./monte-carlo-simulator";

export const MONTE_CARLO_RUN_DEADLINE_MS = 5 * 60_000;

export type MethodMonteCarloDeps = {
  readonly application: OrgExecutor;
  readonly engine: () => Promise<MathEngine>;
  readonly simulator: (engine: MathEngine) => MonteCarloSimulator;
  readonly now: () => Date;
};

let loadedEngine: Promise<MathEngine> | undefined;

async function verifiedEngine(): Promise<MathEngine> {
  const engine = await loadMathEngine();
  if (!engine.identity.verified) {
    throw new Error(
      `The calculation engine module ${engine.identity.moduleSha256} was loaded without checking its SHA-256; the worker refuses to run a Monte Carlo validation on it`,
    );
  }
  return engine;
}

const defaultDeps: MethodMonteCarloDeps = {
  application: db,
  engine: () => {
    loadedEngine ??= verifiedEngine().catch((error: unknown) => {
      loadedEngine = undefined;
      throw error;
    });
    return loadedEngine;
  },
  simulator: threadSimulator,
  now: () => new Date(),
};

function previewScenarios(value: unknown): MethodPreviewScenario[] | null {
  if (!Array.isArray(value)) return null;
  const scenarios: MethodPreviewScenario[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.key !== "string" ||
      typeof item.label !== "string" ||
      !isRecord(item.inputs)
    ) {
      return null;
    }
    scenarios.push({ key: item.key, label: item.label, inputs: item.inputs });
  }
  return scenarios;
}

function isActive(status: MethodMonteCarloRunStatus): boolean {
  return ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES.some(
    (active) => active === status,
  );
}

async function settle(
  lab: OrgDb,
  runId: number,
  from: MethodMonteCarloRunStatus,
  command: "fail" | "time_out",
  values: { failure?: string; slots?: number },
  now: Date,
): Promise<void> {
  const to = command === "fail" ? "FAILED" : "TIMED_OUT";
  await lab.transaction((tx) =>
    tx
      .update(methodMonteCarloRun)
      .set({
        status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
          from,
          command,
          to,
        ),
        finishedAt: now,
        ...values,
      })
      .where(
        and(
          eq(methodMonteCarloRun.id, runId),
          eq(methodMonteCarloRun.status, from),
        ),
      ),
  );
}

async function loadMethod(lab: OrgDb, methodId: number) {
  const [method] = await lab.transaction((tx) =>
    tx
      .select({
        id: calibrationMethod.id,
        version: calibrationMethod.version,
        status: calibrationMethod.status,
        name: calibrationMethod.name,
        description: calibrationMethod.description,
        assetTypeId: calibrationMethod.assetTypeId,
        dataFields: calibrationMethod.dataFields,
        variableBindings: calibrationMethod.variableBindings,
        formulas: calibrationMethod.formulas,
        measurementModels: calibrationMethod.measurementModels,
        coverage: calibrationMethod.coverage,
        pooledRepeatabilities: calibrationMethod.pooledRepeatabilities,
        curveFits: calibrationMethod.curveFits,
        validations: calibrationMethod.validations,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId)),
  );
  return method ?? null;
}

function methodIsOpen(status: string): boolean {
  return (
    METHOD_MACHINE.canTransition(status, "edit") ||
    METHOD_MACHINE.canTransition(status, "technical_review") ||
    METHOD_MACHINE.canTransition(status, "publish")
  );
}

export async function processMethodMonteCarloValidation(
  message: MethodMonteCarloValidationBackgroundJobMessage,
  deps: MethodMonteCarloDeps = defaultDeps,
): Promise<void> {
  const lab = forOrg(deps.application, message.organizationId);
  const [run] = await lab.transaction((tx) =>
    tx
      .select()
      .from(methodMonteCarloRun)
      .where(eq(methodMonteCarloRun.id, message.runId)),
  );
  if (!run || !isActive(run.status)) return;

  const method = await loadMethod(lab, run.methodId);
  if (
    method === null ||
    !methodIsOpen(method.status) ||
    methodContentFingerprint(method) !== run.contentFingerprint
  ) {
    await settle(
      lab,
      run.id,
      run.status,
      "fail",
      { failure: "method_changed" },
      deps.now(),
    );
    return;
  }
  const scenarios = previewScenarios(run.scenarios);
  if (scenarios === null || scenarios.length === 0) {
    await settle(
      lab,
      run.id,
      run.status,
      "fail",
      { failure: "no_scenarios" },
      deps.now(),
    );
    return;
  }

  const startedAt = run.startedAt ?? deps.now();
  const deadlineAt =
    run.deadlineAt ??
    new Date(startedAt.getTime() + MONTE_CARLO_RUN_DEADLINE_MS);
  const [started] = await lab.transaction((tx) =>
    tx
      .update(methodMonteCarloRun)
      .set({
        status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
          run.status,
          "start",
          "RUNNING",
        ),
        startedAt,
        deadlineAt,
      })
      .where(
        and(
          eq(methodMonteCarloRun.id, run.id),
          inArray(
            methodMonteCarloRun.status,
            ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
          ),
        ),
      )
      .returning({ id: methodMonteCarloRun.id }),
  );
  if (!started) return;

  const engine = await deps.engine();
  const compiled = compileMethodDraft(storedMethodDraft(method), {
    engine,
    requirePublishable: true,
    previewScenarios: scenarios,
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) {
    await settle(
      lab,
      run.id,
      "RUNNING",
      "fail",
      { failure: "compile_failed" },
      deps.now(),
    );
    return;
  }

  const stop = async (): Promise<MonteCarloRunStop | null> => {
    const [current] = await lab.transaction((tx) =>
      tx
        .select({ status: methodMonteCarloRun.status })
        .from(methodMonteCarloRun)
        .where(eq(methodMonteCarloRun.id, run.id)),
    );
    if (current?.status !== "RUNNING") return "cancelled";
    return deps.now().getTime() > deadlineAt.getTime() ? "timed_out" : null;
  };

  const simulator = deps.simulator(engine);
  const outcome = await runMonteCarloValidationStepwise({
    method: compiled.method,
    scenarios,
    engine,
    run: simulator.run,
    stop,
    progress: async (done, total) => {
      await lab.transaction((tx) =>
        tx
          .update(methodMonteCarloRun)
          .set({ slots: total, slotsDone: done })
          .where(
            and(
              eq(methodMonteCarloRun.id, run.id),
              eq(methodMonteCarloRun.status, "RUNNING"),
            ),
          ),
      );
    },
    ranBy: run.requestedBy,
    ranAt: () => deps.now().toISOString(),
  }).finally(simulator.close);

  if (outcome.kind === "refused") {
    await settle(
      lab,
      run.id,
      "RUNNING",
      "fail",
      { failure: outcome.refusal.kind, slots: outcome.refusal.count },
      deps.now(),
    );
    return;
  }
  if (outcome.kind === "stopped") {
    if (outcome.reason === "timed_out") {
      await settle(lab, run.id, "RUNNING", "time_out", {}, deps.now());
    }
    return;
  }

  const record = outcome.record;
  await lab.transaction(async (tx) => {
    const [current] = await tx
      .select({ status: methodMonteCarloRun.status })
      .from(methodMonteCarloRun)
      .where(eq(methodMonteCarloRun.id, run.id))
      .for("update");
    if (current?.status !== "RUNNING") return;
    const latest = await loadMethod(tx, run.methodId);
    if (
      latest === null ||
      !methodIsOpen(latest.status) ||
      methodContentFingerprint(latest) !== run.contentFingerprint
    ) {
      await tx
        .update(methodMonteCarloRun)
        .set({
          status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
            "RUNNING",
            "fail",
            "FAILED",
          ),
          failure: "method_changed",
          finishedAt: deps.now(),
        })
        .where(eq(methodMonteCarloRun.id, run.id));
      return;
    }
    await tx
      .update(calibrationMethod)
      .set({ monteCarloValidation: record })
      .where(
        and(
          eq(calibrationMethod.id, run.methodId),
          eq(calibrationMethod.status, latest.status),
        ),
      );
    await tx.insert(methodAuditLog).values({
      organizationId: message.organizationId,
      methodId: run.methodId,
      action: "monte_carlo_validation",
      changes: {
        methodFingerprint: record.methodFingerprint,
        verdict: record.verdict,
        runs: record.runs.length,
        runId: run.id,
      },
      performedBy: run.requestedBy,
    });
    await tx
      .update(methodMonteCarloRun)
      .set({
        status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
          "RUNNING",
          "complete",
          "COMPLETED",
        ),
        verdict: record.verdict,
        finishedAt: deps.now(),
      })
      .where(eq(methodMonteCarloRun.id, run.id));
  });
}
