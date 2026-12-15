import { describe, expect, it } from "vitest";

import { publicSigningOf, type IssuedSigningSource } from "./issued-signing";

const NO_SOURCE: IssuedSigningSource = {
  frozen: null,
  signatoryName: null,
  signatoryRole: null,
  approverName: null,
};

describe("publicSigningOf", () => {
  it("reads a certificate signed before profiles existed as ICP-Brasil, and an unsigned one as no profile", () => {
    expect(
      publicSigningOf(NO_SOURCE, { signedAt: "x", signerName: "Lab" }),
    ).toEqual({
      profile: "icp_brasil",
      level: null,
      releasedBy: null,
      electronicSignature: null,
    });
    expect(publicSigningOf(NO_SOURCE, null).profile).toBeNull();
  });

  it("names the releasing person and function for a named release", () => {
    expect(
      publicSigningOf(
        {
          frozen: { profile: "named_release" },
          signatoryName: "Dr. Hanna Weber",
          signatoryRole: "Laborleiterin",
          approverName: "Hanna Weber",
        },
        null,
      ),
    ).toEqual({
      profile: "named_release",
      level: null,
      releasedBy: { name: "Dr. Hanna Weber", role: "Laborleiterin" },
      electronicSignature: null,
    });
  });

  it("falls back to the approver when no authorized signatory was frozen", () => {
    expect(
      publicSigningOf(
        {
          ...NO_SOURCE,
          frozen: { profile: "named_release" },
          approverName: "Jan",
        },
        null,
      ).releasedBy,
    ).toEqual({ name: "Jan", role: null });
  });

  it("shows the ESIGN signer and instant, never the user id", () => {
    const signing = publicSigningOf(
      {
        ...NO_SOURCE,
        frozen: {
          profile: "esign_simple",
          electronicSignature: {
            signerUserId: "user-secret",
            signerName: "Jane Doe",
            signedAt: "2026-12-14T10:00:00.000Z",
            intent: "approve_and_sign_v1",
          },
        },
      },
      null,
    );
    expect(signing.electronicSignature).toEqual({
      signerName: "Jane Doe",
      signedAt: "2026-12-14T10:00:00.000Z",
    });
    expect(JSON.stringify(signing)).not.toContain("user-secret");
  });

  it("reports the PAdES level the signer recorded", () => {
    expect(
      publicSigningOf(
        { ...NO_SOURCE, frozen: { profile: "eu_seal_qualified_certificate" } },
        { profile: "eu_seal_qualified_certificate", level: "B-LT" },
      ),
    ).toMatchObject({
      profile: "eu_seal_qualified_certificate",
      level: "B-LT",
    });
  });
});
