import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  type MethodDraft,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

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
      "method:d03648b9b4d150b4433aeddaa12b2781abfa565a031f86a7d0cbcd0ce0482d60",
  },
];

const engine = await loadMathEngine();

describe("lab-method fingerprint stability", () => {
  for (const fixture of FINGERPRINT_FIXTURES) {
    it(`${fixture.label} reproduces the pinned fingerprint`, () => {
      const result = compileMethodDraft(
        fixture.buildDraft({
          methodId: fixture.methodId,
          version: fixture.version,
        }),
        { engine },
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

  it("does not depend on the engine build that compiled it", () => {
    const draft = buildMassBalanceDraft({ methodId: 6, version: 1 });
    const otherBuild = {
      identity: {
        ...engine.identity,
        engineVersion: "9.9.9",
        moduleSha256: "0".repeat(64),
      },
      batch: engine.batch,
    };
    const first = compileMethodDraft(draft, { engine });
    const second = compileMethodDraft(draft, { engine: otherBuild });
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.method.methodFingerprint).toBe(
      first.method.methodFingerprint,
    );
    expect(second.method.engine.moduleSha256).toBe("0".repeat(64));
  });
});
