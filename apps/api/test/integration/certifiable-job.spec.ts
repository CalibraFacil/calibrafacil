import { describe, expect, it } from "vitest";
import type { AssetSnapshot, MethodSnapshot } from "@calibra-facil/db/schema";
import { certificateResultGapsOfJob } from "@calibra-facil/jobs-core/certificate-input";
import { engineCoverageFactorOf } from "@calibra-facil/method-definition";
import { testMethodEngine } from "../method-engine";
import { executeOfficialCompiledSnapshot } from "../../src/domains/jobs/commands/official-execution";
import {
  certifiableExecutableMethodSnapshot,
  certifiableReviewJob,
  certifiableWorksheet,
  withRecordedConformity,
} from "./certifiable-job";
import {
  executableMethodSnapshot,
  executablePoints,
} from "./executable-method";

const coverageFactorOf = engineCoverageFactorOf(testMethodEngine);

const ASSET: AssetSnapshot = {
  assetId: 1,
  assetTypeId: 1,
  assetTypeName: "Instrument",
  assetTypeSlug: "instrument",
  baseMeasurementUnit: "g",
  name: "Asset",
  tag: "TAG-1",
  serialNumber: "SN-1",
  manufacturer: null,
  model: null,
  specifications: {},
  capturedAt: "2026-01-01T00:00:00.000Z",
};

function isMethodSnapshot(value: unknown): value is MethodSnapshot {
  return typeof value === "object" && value !== null && "methodId" in value;
}

function methodSnapshotOf(value: unknown): MethodSnapshot {
  if (!isMethodSnapshot(value)) throw new Error("not a method snapshot");
  return value;
}

describe("the certifiable job fixture states a certificate the check accepts", () => {
  it("a job seeded in review with the recorded numbers has no gap", () => {
    const job = certifiableReviewJob();
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot: methodSnapshotOf(job.methodSnapshot),
          data: job.data,
          results: job.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([]);
  });

  it("a job seeded with a recorded as-found conformity has no gap", () => {
    const job = { ...certifiableReviewJob(), ...withRecordedConformity([0.2]) };
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot: methodSnapshotOf(job.methodSnapshot),
          data: job.data,
          results: job.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([]);
  });

  it("the executable method, run by the engine on the worksheet, has no gap", () => {
    const methodSnapshot = methodSnapshotOf(
      certifiableExecutableMethodSnapshot(),
    );
    const outcome = executeOfficialCompiledSnapshot({
      engine: testMethodEngine,
      methodSnapshot,
      data: certifiableWorksheet(),
      assetSnapshot: ASSET,
      standardsSnapshot: null,
      environmentalSnapshot: null,
      calibrationPhaseSnapshot: null,
      requireSuccess: true,
    });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot,
          data: certifiableWorksheet(),
          results: outcome.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([]);
    expect(outcome.results).toMatchObject({
      erro: [expect.stringMatching(/^0\.1/)],
      u_expandida: [expect.stringMatching(/^0\.1/)],
    });
  });

  it("an executable method whose U is not k · u_c is refused for that relation", () => {
    const methodSnapshot = methodSnapshotOf(
      certifiableExecutableMethodSnapshot({
        expandedUncertainty: "coverage_factor * u_c + 0.01",
      }),
    );
    const outcome = executeOfficialCompiledSnapshot({
      engine: testMethodEngine,
      methodSnapshot,
      data: certifiableWorksheet(),
      assetSnapshot: ASSET,
      standardsSnapshot: null,
      environmentalSnapshot: null,
      calibrationPhaseSnapshot: null,
      requireSuccess: true,
    });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot,
          data: certifiableWorksheet(),
          results: outcome.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([
      expect.objectContaining({ gap: "expanded_uncertainty_not_k_times_uc" }),
    ]);
  });

  it("the executable method the submission specs submit, run by the engine on their data, has no gap", () => {
    const methodSnapshot = methodSnapshotOf(executableMethodSnapshot());
    const data = { indication: "10", reference: "9", ...executablePoints() };
    const outcome = executeOfficialCompiledSnapshot({
      engine: testMethodEngine,
      methodSnapshot,
      data,
      assetSnapshot: ASSET,
      standardsSnapshot: null,
      environmentalSnapshot: null,
      calibrationPhaseSnapshot: null,
      requireSuccess: true,
    });
    if (!outcome.ok) throw new Error(outcome.message);
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot,
          data,
          results: outcome.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([]);
  });
});
