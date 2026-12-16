import {
  CERTIFICATE_INPUT_SCHEMA_VERSION,
  ESIGN_INTENT_STATEMENT,
  certificateInputSha256,
} from "@calibra-facil/certificate-data";
import { describe, expect, it } from "vitest";

import { redatedCertificateInput } from "./certificate-date";

const SEEDED_AT = "2026-12-16T14:24:33.026Z";
const DECIDED = new Date("2026-12-09T18:47:44.890Z");

function frozenInput(signing: Record<string, unknown>) {
  return {
    schemaVersion: CERTIFICATE_INPUT_SCHEMA_VERSION,
    layout: { key: "calibration-certificate-fixed", version: "1.5.0" },
    engineVersion: "0.6.0",
    verificationUrl: "http://localhost:5174/v/token",
    signing,
    seal: {
      accredited: false,
      evaluatedAt: SEEDED_AT,
      verdict: "not_accredited",
    },
    job: {
      jobId: "CAL-2026-0054",
      verificationToken: "6e270258-b2c6-45b7-91b9-2c7688649eb0",
      lab: { name: "Laboratório Modelo" },
      customer: { name: "Laticínios Coxilha Branca Ltda" },
      asset: { tag: "LCB-BAL-018" },
      methodSnapshot: { formulas: [] },
      approvedAt: SEEDED_AT,
      performedAt: "2026-12-09T12:19:54.563Z",
      traceability: {
        verified: false,
        failures: [],
        providers: [],
        evaluatedAt: SEEDED_AT,
      },
    },
  };
}

describe("redatedCertificateInput", () => {
  it("issues the certificate on the day the story approved it, not the day the seed ran", () => {
    const redated = redatedCertificateInput(
      frozenInput({ profile: "icp_brasil" }),
      DECIDED,
    );
    if (!redated) throw new Error("not a certificate input");

    expect(redated.input.job.approvedAt).toBe(DECIDED.toISOString());
    expect(redated.input.seal.evaluatedAt).toBe(DECIDED.toISOString());
    expect(redated.input.job.traceability?.evaluatedAt).toBe(
      DECIDED.toISOString(),
    );
    expect(redated.input.job.performedAt).toBe("2026-12-09T12:19:54.563Z");
    expect(JSON.stringify(redated.input)).not.toContain(SEEDED_AT);
  });

  it("hashes the redated document, so the renderer accepts it as frozen", () => {
    const redated = redatedCertificateInput(
      frozenInput({ profile: "icp_brasil" }),
      DECIDED,
    );
    if (!redated) throw new Error("not a certificate input");

    expect(redated.sha256).toBe(certificateInputSha256(redated.input));
  });

  it("moves an electronic signature to the approval instant too", () => {
    const redated = redatedCertificateInput(
      frozenInput({
        profile: "esign_simple",
        electronicSignature: {
          signerUserId: "demo-reviewer",
          signerName: "Rui Revisor",
          signedAt: SEEDED_AT,
          intent: ESIGN_INTENT_STATEMENT,
        },
      }),
      DECIDED,
    );

    expect(redated?.input.signing?.electronicSignature?.signedAt).toBe(
      DECIDED.toISOString(),
    );
  });

  it("leaves anything that is not a frozen certificate input alone", () => {
    expect(redatedCertificateInput({ job: {} }, DECIDED)).toBeNull();
  });
});
