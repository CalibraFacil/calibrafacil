import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Env, ObjectBucket } from "./runtime-types.js";

type LabRow = {
  country: string;
  signing_profile: string | null;
  signing_tsa_url: string | null;
};

const queries = vi.hoisted(() => {
  const calls: { sql: string; params: unknown[] }[] = [];
  return { calls };
});
const lab = vi.hoisted(() => {
  const row: LabRow = {
    country: "BR",
    signing_profile: null,
    signing_tsa_url: null,
  };
  return { row, hasCertificate: true };
});

vi.mock("./pdf-render.js", () => ({
  withOrgDbClient: async (
    _env: unknown,
    _organizationId: string,
    run: (client: unknown) => Promise<unknown>,
  ) =>
    run({
      async query(sql: string, params: unknown[] = []) {
        queries.calls.push({ sql, params });
        if (sql.includes("FROM organization WHERE id")) {
          return { rows: [lab.row] };
        }
        if (sql.includes("FROM organization_unit")) {
          return {
            rows: [
              { require_signature: false, unsigned_issuance_reason: null },
            ],
          };
        }
        if (sql.includes("is_default = true")) {
          return {
            rows: lab.hasCertificate
              ? [
                  {
                    organization_id: "org-1",
                    unit_id: 7,
                    serial_number: "01",
                    kek_id: null,
                    custody_format_version: 2,
                    encrypted_p12: "x",
                    encrypted_password: "x",
                    password_iv: "x",
                    subject_cn: "Seal",
                  },
                ]
              : [],
          };
        }
        return { rows: [] };
      },
    }),
}));

const signing = vi.hoisted(() => ({
  signPades: vi.fn(),
  signAndTimestampPdf: vi.fn(),
  verifyPdf: vi.fn(),
}));

vi.mock("@calibra-facil/signing", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@calibra-facil/signing")>();
  return {
    ...actual,
    signPades: signing.signPades,
    signAndTimestampPdf: signing.signAndTimestampPdf,
    verifyPdf: signing.verifyPdf,
    signingKeyringFromEnv: () => ({}),
    openSigningCredential: () => ({ p12: Buffer.from("p12"), password: "pw" }),
  };
});

vi.mock("@calibra-facil/notifications", () => ({ notify: vi.fn() }));

const { signPdfWithUnitCertificate, NAMED_RELEASE_UNSIGNED_REASON } =
  await import("./certificate-issuance.js");
const { SigningPolicyError } = await import("./signing-policy.js");

const METADATA = {
  signedAt: "2026-12-14T10:00:00.000Z",
  signerCertificateSerial: "01",
  signerName: "Seal",
  subjectIdentifier: null,
  pdfHash: "abc",
  ltvEnabled: true,
};

const bucket: ObjectBucket = {
  async get() {
    return null;
  },
  async put() {},
};

function envWith(extra: Partial<Env> = {}): Env {
  return {
    CERTIFICATES_BUCKET: bucket,
    MEDIA_BUCKET: bucket,
    DATABASE_URL: "postgres://unused",
    SIGNING_MASTER_KEY: "k",
    ...extra,
  };
}

beforeEach(() => {
  queries.calls = [];
  lab.row = { country: "BR", signing_profile: null, signing_tsa_url: null };
  lab.hasCertificate = true;
  signing.signPades.mockReset().mockResolvedValue({
    signedPdf: new Uint8Array([1]),
    metadata: METADATA,
  });
  signing.signAndTimestampPdf.mockReset().mockResolvedValue({
    signedPdf: new Uint8Array([2]),
    metadata: METADATA,
  });
  signing.verifyPdf.mockReset().mockResolvedValue({ overall: "VALID" });
});

function sign(
  signingProfile?: Parameters<typeof signPdfWithUnitCertificate>[5],
) {
  return signPdfWithUnitCertificate(
    envWith(),
    1,
    "org-1",
    7,
    Buffer.from("pdf"),
    signingProfile,
  );
}

describe(
  "signPdfWithUnitCertificate per signing profile",
  { timeout: 30_000 },
  () => {
    it("issues a named release without a signature and never loads a certificate", async () => {
      const result = await sign({ signing: { profile: "named_release" } });
      expect(result).toEqual({
        pdfBuffer: Buffer.from("pdf"),
        unsignedByPolicy: NAMED_RELEASE_UNSIGNED_REASON,
      });
      expect(
        queries.calls.some((call) => call.sql.includes("is_default")),
      ).toBe(false);
    });

    it("issues an ESIGN record without a PAdES signature and names the signer", async () => {
      const result = await sign({
        signing: {
          profile: "esign_simple",
          electronicSignature: {
            signerUserId: "u1",
            signerName: "Jane Doe",
            signedAt: "2026-12-14T10:00:00.000Z",
            intent: "approve_and_sign_v1",
          },
        },
      });
      expect(result.unsignedByPolicy).toContain("Jane Doe");
      expect(signing.signPades).not.toHaveBeenCalled();
    });

    it("signs a seal with a qualified certificate at B-LT with the lab's TSA and the certificate validated for that profile", async () => {
      lab.row = {
        country: "FR",
        signing_profile: "eu_seal_qualified_certificate",
        signing_tsa_url: "https://tsa.example.eu/tsp",
      };
      const result = await sign({
        signing: { profile: "eu_seal_qualified_certificate" },
      });
      expect(result.signatureMetadata).toEqual(METADATA);
      const call = signing.signPades.mock.calls[0]?.[1];
      expect(call).toMatchObject({
        profile: "eu_seal_qualified_certificate",
        level: "B-LT",
        timestamp: { url: "https://tsa.example.eu/tsp" },
      });
      expect(call?.revocation).toBeDefined();
      const certificateQuery = queries.calls.find((entry) =>
        entry.sql.includes("is_default = true"),
      );
      expect(certificateQuery?.params).toEqual([
        "org-1",
        7,
        "eu_seal_qualified_certificate",
      ]);
    });

    it("signs advanced PAdES at B-T with the server's TSA when the lab names none", async () => {
      lab.row = { country: "GB", signing_profile: null, signing_tsa_url: null };
      await signPdfWithUnitCertificate(
        envWith({ SIGNING_TSA_URL: "http://tsa.server.test" }),
        1,
        "org-1",
        7,
        Buffer.from("pdf"),
      );
      expect(signing.signPades.mock.calls[0]?.[1]).toMatchObject({
        profile: "pades_advanced",
        level: "B-T",
        timestamp: { url: "http://tsa.server.test" },
      });
      expect(signing.signPades.mock.calls[0]?.[1].revocation).toBeUndefined();
    });

    it("refuses a PAdES profile when no timestamp authority is configured", async () => {
      lab.row = { country: "FR", signing_profile: null, signing_tsa_url: null };
      await expect(sign()).rejects.toBeInstanceOf(SigningPolicyError);
      await expect(sign()).rejects.toMatchObject({
        failure: { code: "timestamp_authority_missing" },
      });
      expect(signing.signPades).not.toHaveBeenCalled();
    });

    it("keeps the ICP-Brasil path for a Brazilian lab and a legacy input without a profile", async () => {
      await sign();
      expect(signing.signAndTimestampPdf).toHaveBeenCalledTimes(1);
      expect(signing.signPades).not.toHaveBeenCalled();
      const certificateQuery = queries.calls.find((entry) =>
        entry.sql.includes("is_default = true"),
      );
      expect(certificateQuery?.params).toEqual(["org-1", 7, "icp_brasil"]);
    });

    it("signs with the profile frozen at approval even after the lab changed it", async () => {
      lab.row = {
        country: "DE",
        signing_profile: "named_release",
        signing_tsa_url: null,
      };
      await signPdfWithUnitCertificate(
        envWith({ SIGNING_TSA_URL: "http://tsa.server.test" }),
        1,
        "org-1",
        7,
        Buffer.from("pdf"),
        { signing: { profile: "eu_seal_qualified_certificate" } },
      );
      expect(signing.signPades.mock.calls[0]?.[1]).toMatchObject({
        profile: "eu_seal_qualified_certificate",
      });
    });
  },
);
