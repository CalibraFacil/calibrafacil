const FIXTURE_ENGINE = {
  engineVersion: "1.0.0",
  contractVersion: "1.0",
  moduleSha256:
    "5cf4a50badb557280d3203a8b9ab60f6f549ea655a0f51c1f5ecf444e6567011",
  moduleVerified: true,
};

export function recordedExecution(
  options: {
    coverageProbability?: string;
    coverageFactor?: string;
    coverageFactorProbability?: string;
    resultFingerprint?: string;
  } = {},
): { __compiledExecution: Record<string, unknown> } {
  const coverageFactor = options.coverageFactor ?? "2";
  const fixedFactor =
    options.coverageProbability === undefined &&
    options.coverageFactor !== undefined;
  const claimed = options.coverageFactorProbability ?? "0.9545";
  return {
    __compiledExecution: {
      engine: { ...FIXTURE_ENGINE },
      coverage: fixedFactor
        ? { kind: "factor", factor: coverageFactor, probability: claimed }
        : {
            kind: "probability",
            probability: options.coverageProbability ?? "0.9545",
            degreesOfFreedomRule: "truncated",
          },
      resultFingerprint: options.resultFingerprint ?? "rfp-fixture",
      measurementModelResults: [
        {
          key: "u",
          ...(fixedFactor ? { coverageFactorProbability: claimed } : {}),
          result:
            options.coverageProbability === undefined &&
            options.coverageFactor !== undefined
              ? { value: "0", coverageFactor }
              : {
                  value: "0",
                  coverageFactor,
                  coverageProbability: options.coverageProbability ?? "0.9545",
                },
        },
      ],
    },
  };
}
