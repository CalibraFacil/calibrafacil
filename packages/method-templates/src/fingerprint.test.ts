import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  type MethodDraft,
  createMethodExecutionEngine,
  methodEngineMetadata,
} from "@calibra-facil/method-definition";

import { buildDraft as buildMassBalanceDraft } from "./templates/mass-balance";
import type { BuildDraftArgs } from "./types";

const FINGERPRINT_FIXTURES: ReadonlyArray<{
  label: string;
  buildDraft: (args?: BuildDraftArgs) => MethodDraft;
  methodId: number;
  version: number;
  fingerprint: string;
}> = [
  {
    label: "mass-balance (example lab method, id=6)",
    buildDraft: buildMassBalanceDraft,
    methodId: 6,
    version: 1,
    fingerprint:
      "method:20ece65dfc4c701b8002d039bf1e0cdfb99d361d8a2a63feb34bcf209ad235a3",
  },
];

describe("lab-method fingerprint stability", () => {
  const engine = createMethodExecutionEngine();
  const engineMetadata = methodEngineMetadata();

  for (const fixture of FINGERPRINT_FIXTURES) {
    it(`${fixture.label} reproduces the pinned fingerprint`, () => {
      const result = compileMethodDraft(
        fixture.buildDraft({
          methodId: fixture.methodId,
          version: fixture.version,
        }),
        { engine, engineMetadata },
      );
      if (!result.ok) {
        throw new Error(
          `compile failed:\n${result.diagnostics
            .map((d) => `  ${d.code}: ${d.message}`)
            .join("\n")}`,
        );
      }
      expect(result.method.methodFingerprint).toBe(fixture.fingerprint);
    });
  }
});
