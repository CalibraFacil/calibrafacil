import { describe, expect, it } from "vitest";
import type { AssetSnapshot, MethodSnapshot } from "@calibra-facil/db/schema";
import { certificateResultGapsOfJob } from "@calibra-facil/jobs-core/certificate-input";
import {
  compileMethodDraft,
  engineCoverageFactorOf,
} from "@calibra-facil/method-definition";
import type { JobStatus } from "@calibra-facil/schemas";
import {
  JOB_TRANSITIONS,
  type JobCommand,
} from "@calibra-facil/schemas/job-transitions";
import { testMethodEngine } from "../../../test/method-engine";
import {
  certifiableMethodSnapshot,
  certifiableReviewJob,
} from "../../../test/integration/certifiable-job";

const coverageFactorOf = engineCoverageFactorOf(testMethodEngine);

const SETTLED: ReadonlySet<JobStatus> = new Set([
  "APPROVED",
  "CANCELED",
  "SUPERSEDED",
]);

const CERTIFICATE_GUARDED: ReadonlySet<JobCommand> = new Set([
  "submit",
  "approve",
]);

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

type MethodKind = {
  name: string;
  methodSnapshot: MethodSnapshot;
  data: Record<string, unknown>;
  results: Record<string, unknown>;
};

const CERTIFIABLE: MethodKind = (() => {
  const job = certifiableReviewJob();
  return {
    name: "a method that fills a certificate",
    methodSnapshot: methodSnapshotOf(job.methodSnapshot),
    data: job.data,
    results: job.results,
  };
})();

const WITHOUT_CERTIFICATE: MethodKind = (() => {
  const job = certifiableReviewJob();
  const method = methodSnapshotOf(certifiableMethodSnapshot());
  return {
    name: "a method with no certificate results table",
    methodSnapshot: {
      ...method,
      formulas: method.formulas.map((formula) => ({
        ...formula,
        reporting: { ...formula.reporting, includeInCertificate: false },
      })),
    },
    data: job.data,
    results: job.results,
  };
})();

function certificateAccepts(kind: MethodKind): boolean {
  return (
    certificateResultGapsOfJob(
      {
        methodSnapshot: kind.methodSnapshot,
        data: kind.data,
        results: kind.results,
        assetSnapshot: ASSET,
      },
      coverageFactorOf,
    ).length === 0
  );
}

function movesFrom(status: JobStatus, kind: MethodKind): JobStatus[] {
  const accepts = certificateAccepts(kind);
  return JOB_TRANSITIONS.flatMap((transition) =>
    transition.from === status &&
    transition.to !== status &&
    (accepts || !CERTIFICATE_GUARDED.has(transition.command))
      ? [transition.to]
      : [],
  );
}

function reachableFrom(start: JobStatus, kind: MethodKind): Set<JobStatus> {
  const seen = new Set<JobStatus>([start]);
  const queue: JobStatus[] = [start];
  for (let status = queue.shift(); status; status = queue.shift()) {
    for (const next of movesFrom(status, kind)) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

describe("no job reaches a state it cannot leave", () => {
  for (const kind of [CERTIFIABLE, WITHOUT_CERTIFICATE]) {
    it(`for ${kind.name}, every reachable state reaches a settled one`, () => {
      const reachable = reachableFrom("DRAFT", kind);
      for (const status of reachable) {
        const settles = [...reachableFrom(status, kind)].some((next) =>
          SETTLED.has(next),
        );
        expect(settles, `${status} cannot settle`).toBe(true);
      }
    });
  }

  it("a method that fills a certificate goes through review to approval", () => {
    const reachable = reachableFrom("DRAFT", CERTIFIABLE);
    expect(reachable.has("REVIEW")).toBe(true);
    expect(reachable.has("APPROVED")).toBe(true);
  });

  it("a method with no certificate table is refused at submission, so its job never waits in review", () => {
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot: WITHOUT_CERTIFICATE.methodSnapshot,
          data: WITHOUT_CERTIFICATE.data,
          results: WITHOUT_CERTIFICATE.results,
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([{ gap: "no_results_table" }]);
    expect(reachableFrom("DRAFT", WITHOUT_CERTIFICATE).has("REVIEW")).toBe(
      false,
    );
  });

  it("a job with no point is refused at submission, as the certificate would refuse it at approval", () => {
    expect(
      certificateResultGapsOfJob(
        {
          methodSnapshot: CERTIFIABLE.methodSnapshot,
          data: { pontos: [] },
          results: {
            ...CERTIFIABLE.results,
            erro: [],
            u_c: [],
            u_expandida: [],
          },
          assetSnapshot: ASSET,
        },
        coverageFactorOf,
      ),
    ).toEqual([
      { gap: "no_result_points", tableKey: "pontos", tableLabel: "Pontos" },
    ]);
  });

  it("and such a method is not published in the first place", () => {
    const published = compileMethodDraft(
      {
        id: "sem_certificado",
        version: 1,
        status: "draft",
        name: "Sem certificado",
        inputs: [
          {
            kind: "scalar",
            key: "indicacao",
            label: "Indicação",
            unit: "g",
            required: true,
          },
        ],
        formulas: [
          {
            key: "erro",
            label: "Erro",
            expression: "indicacao - 10",
            outputUnit: "g",
          },
        ],
        measurementModels: [],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { indicacao: "10.1" },
          },
        ],
        metadata: { validationStatus: "pending_revalidation" },
      },
      { engine: testMethodEngine, requirePublishable: true },
    );
    expect(published.ok).toBe(false);
    expect(published.diagnostics.map((item) => item.code)).toContain(
      "METHOD_CERTIFICATE_TABLE_MISSING",
    );
  });
});
