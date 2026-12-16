import { describe, it, expect } from "vitest";

import { SIGNING_OUTCOME_CASES } from "@calibra-facil/shared/signing-outcome-fixtures";
import type { SigningOutcome } from "@calibra-facil/shared/signing-outcome";

import { resolveSigningPolicy } from "./signing-policy";

function outcomeOf(
  decision: ReturnType<typeof resolveSigningPolicy>,
): SigningOutcome {
  if (decision.action === "SIGN") return "signed";
  if (decision.action === "EMIT_UNSIGNED") return "unsigned";
  return decision.code === "SIGNING_CERTIFICATE_LAPSED"
    ? "blocked_lapsed"
    : "blocked_required";
}

describe("resolveSigningPolicy agrees with the outcome the settings page shows", () => {
  it.each(SIGNING_OUTCOME_CASES)("%s", (_name, input, outcome) => {
    const decision = resolveSigningPolicy({
      hasMasterKey: true,
      hasCertificate: input.hasUsableCertificate,
      hadCertificate: input.hadCertificate,
      unsignedIssuanceReason: input.unsignedOn
        ? "Decisão do laboratório"
        : null,
      requireSignature: input.requireSignature,
    });
    expect(outcomeOf(decision)).toBe(outcome);
  });

  it("without the platform key nothing signs, and the rest follows the table", () => {
    for (const [name, input, outcome] of SIGNING_OUTCOME_CASES) {
      const decision = resolveSigningPolicy({
        hasMasterKey: false,
        hasCertificate: input.hasUsableCertificate,
        hadCertificate: input.hadCertificate,
        unsignedIssuanceReason: input.unsignedOn ? "x" : null,
        requireSignature: input.requireSignature,
      });
      expect(decision.action, name).not.toBe("SIGN");
      if (outcome !== "signed") expect(outcomeOf(decision), name).toBe(outcome);
    }
  });
});

describe("resolveSigningPolicy (#644 / CMP-01)", () => {
  it("signs when a certificate is available", () => {
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: true,
        hadCertificate: true,
        requireSignature: false,
      }),
    ).toEqual({ action: "SIGN" });
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: true,
        hadCertificate: true,
        requireSignature: true,
      }),
    ).toEqual({ action: "SIGN" });
  });

  it("REQ-CMP-SIGN-003: never had a certificate + policy allows => emits unsigned (marked, not silent)", () => {
    const decision = resolveSigningPolicy({
      hasMasterKey: true,
      hasCertificate: false,
      hadCertificate: false,
      requireSignature: false,
    });
    expect(decision.action).toBe("EMIT_UNSIGNED");
  });

  it("never had a certificate + assinatura obrigatória => FAIL with the signature_required code, no sentence", () => {
    const decision = resolveSigningPolicy({
      hasMasterKey: true,
      hasCertificate: false,
      hadCertificate: false,
      requireSignature: true,
    });
    expect(decision.action).toBe("FAIL");
    if (decision.action === "FAIL") {
      expect(decision.failure).toEqual({
        code: "signature_required",
        cause: "no_active_certificate",
      });
      expect(decision).not.toHaveProperty("reason");
      expect(decision.code).toBeUndefined();
    }
  });

  it("missing SIGNING_MASTER_KEY follows the same flag (fail when required, unsigned otherwise)", () => {
    expect(
      resolveSigningPolicy({
        hasMasterKey: false,
        hasCertificate: false,
        hadCertificate: false,
        requireSignature: true,
      }).action,
    ).toBe("FAIL");
    expect(
      resolveSigningPolicy({
        hasMasterKey: false,
        hasCertificate: false,
        hadCertificate: false,
        requireSignature: false,
      }).action,
    ).toBe("EMIT_UNSIGNED");
  });
});

describe("resolveSigningPolicy — an expired/revoked certificate fails closed (P0-8, Q44)", () => {
  it.each([false, true])(
    "a unit that has had a certificate and has none valid FAILS, require_signature=%s",
    (requireSignature) => {
      const decision = resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: false,
        hadCertificate: true,
        lapse: { kind: "certificate_expired", expiredOn: "2026-03-12" },
        requireSignature,
      });
      expect(decision.action).toBe("FAIL");
      if (decision.action === "FAIL") {
        expect(decision.code).toBe("SIGNING_CERTIFICATE_LAPSED");
        if (decision.code === "SIGNING_CERTIFICATE_LAPSED") {
          expect(decision.lapse).toEqual({
            kind: "certificate_expired",
            expiredOn: "2026-03-12",
            icpBrasil: true,
          });
        }
        expect(decision.failure).toEqual({
          code: "signing_certificate_lapsed",
          lapse: "certificate_expired",
          expiredOn: "2026-03-12",
          icpBrasil: true,
        });
      }
    },
  );

  it("a missing platform key also fails once the unit has signed before", () => {
    const decision = resolveSigningPolicy({
      hasMasterKey: false,
      hasCertificate: false,
      hadCertificate: true,
      requireSignature: false,
    });
    expect(decision.action).toBe("FAIL");
    if (decision.action === "FAIL") {
      expect(decision.code).toBe("SIGNING_CERTIFICATE_LAPSED");
      if (decision.code === "SIGNING_CERTIFICATE_LAPSED") {
        expect(decision.lapse.kind).toBe("master_key_missing");
      }
      expect(decision.failure).toMatchObject({
        code: "signing_certificate_lapsed",
        lapse: "master_key_missing",
      });
    }
  });

  it("a unit that never had one is unchanged: unsigned unless require_signature", () => {
    const decision = resolveSigningPolicy({
      hasMasterKey: true,
      hasCertificate: false,
      hadCertificate: false,
      requireSignature: false,
    });
    expect(decision.action).toBe("EMIT_UNSIGNED");
    if (decision.action === "EMIT_UNSIGNED") {
      expect(decision.unsignedByPolicy).toBeNull();
    }
  });
});

describe("resolveSigningPolicy — the unit's explicit 'emitir sem assinatura digital' (Q51)", () => {
  const REASON = "O laboratório decidiu deixar de assinar.";

  it("a unit that signed before may issue unsigned again ONLY with the setting, and the reason is carried", () => {
    const decision = resolveSigningPolicy({
      hasMasterKey: true,
      hasCertificate: false,
      hadCertificate: true,
      unsignedIssuanceReason: REASON,
      requireSignature: false,
    });
    expect(decision).toMatchObject({
      action: "EMIT_UNSIGNED",
      unsignedByPolicy: REASON,
    });
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: false,
        hadCertificate: true,
        unsignedIssuanceReason: null,
        requireSignature: false,
      }).action,
    ).toBe("FAIL");
  });

  it("a blank reason is not a choice", () => {
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: false,
        hadCertificate: true,
        unsignedIssuanceReason: "   ",
        requireSignature: false,
      }).action,
    ).toBe("FAIL");
  });

  it("works when the platform key is missing too", () => {
    expect(
      resolveSigningPolicy({
        hasMasterKey: false,
        hasCertificate: false,
        hadCertificate: true,
        unsignedIssuanceReason: REASON,
        requireSignature: false,
      }),
    ).toMatchObject({ action: "EMIT_UNSIGNED", unsignedByPolicy: REASON });
  });

  it("only relaxes the lapsed failure: a valid certificate still signs, and require_signature still fails", () => {
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: true,
        hadCertificate: true,
        unsignedIssuanceReason: REASON,
        requireSignature: false,
      }),
    ).toEqual({ action: "SIGN" });
    expect(
      resolveSigningPolicy({
        hasMasterKey: true,
        hasCertificate: false,
        hadCertificate: true,
        unsignedIssuanceReason: REASON,
        requireSignature: true,
      }).action,
    ).toBe("FAIL");
  });
});
