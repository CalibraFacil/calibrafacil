import { describe, expect, it } from "vitest";
import {
  assembleCertificateJobData,
  buildCertificateInput,
  canonicalJson,
  CERTIFICATE_INPUT_SCHEMA_VERSION,
  CERTIFICATE_LAYOUT_KEY,
  CERTIFICATE_LAYOUT_VERSION,
  certificateLanguageAllowedIn,
  certificateMarkRulesFor,
  certificateInputSha256,
  certificateAccreditationRulesFor,
  certificateTypographyFor,
  certificateTextRevisionFor,
  renderedLayoutVersionFor,
  imageDataUrl,
  isCertificateInput,
  ESIGN_INTENT_STATEMENT,
  freezeSigning,
  frozenSigningOf,
  type CertificateJobSource,
} from "./index";

const APPROVED_AT = new Date("2026-03-10T12:00:00.000Z");

function source(
  overrides: Partial<CertificateJobSource> = {},
): CertificateJobSource {
  return {
    jobId: "CAL-2026-0001",
    verificationToken: "tok-abc",
    certificateName: "CAL-2026-0001",
    organizationId: "org-1",
    organizationSlug: "lab-um",
    unitId: 7,
    performedAt: new Date("2026-03-09T09:00:00.000Z"),
    approvedAt: APPROVED_AT,
    methodSnapshot: {
      methodId: 3,
      methodName: "Calibração de balança",
      methodVersion: 2,
      accreditedScope: true,
      engineVersion: "1.4.0",
      methodFingerprint: "fp-123",
      certificateContent: {
        procedureCode: "PO-CAL-001",
        referenceStandards: ["NIT-DICLA-021"],
      },
      formulas: [],
    },
    methodAccreditedScopeCurrent: null,
    assetSnapshot: null,
    standardsSnapshot: [
      {
        id: 11,
        name: "Massa padrão 1 kg",
        certificateNumber: "RBC-777",
        calibratedBy: "Laboratório RBC",
        calibrationDate: "2025-12-01",
        nextCalibrationDate: "2027-12-01",
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ],
    environmentalSnapshot: null,
    calibrationLocationSnapshot: null,
    calibrationPhaseSnapshot: null,
    data: { pontos: [{ carga_nominal: "500" }] },
    results: {
      erro: ["-0.52"],
      u_expandida: ["0.12"],
      fator_k: ["2"],
      __compiledExecution: {
        engine: {
          engineVersion: "1.0.0",
          contractVersion: "1.0",
          moduleSha256:
            "5cf4a50badb557280d3203a8b9ab60f6f549ea655a0f51c1f5ecf444e6567011",
          moduleVerified: true,
        },
        resultFingerprint: "cf-sha256:result",
        measurementModelResults: [],
      },
    },
    scopeOverrideJustification: null,
    methodDeviations: null,
    supersedesId: null,
    supersededById: null,
    amendmentNumber: null,
    amendmentReason: null,
    lab: {
      name: "Laboratório Um",
      cnpj: "12345678000199",
      accreditationNumber: "0123",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      accreditationValidFrom: new Date("2025-01-01T00:00:00.000Z"),
      accreditationValidUntil: new Date("2026-06-30T00:00:00.000Z"),
      street: "Rua A",
      number: "10",
      complement: null,
      neighbourhood: "Centro",
      city: "Curitiba",
      state: "PR",
      cep: "80000-000",
      phone: "4130000000",
      email: "lab@um.test",
      website: null,
      logo: "data:image/png;base64,AAAA",
      technicalManagerName: "Maria Responsável",
      technicalManagerTitle: "Gerente Técnica",
    },
    customer: {
      name: "Cliente SA",
      taxId: "98765432000100",
      phone: null,
      email: null,
      address: null,
    },
    asset: {
      name: "Balança Analítica",
      serialNumber: "SN-1",
      tag: "TAG-1",
      model: "MOD-100",
      manufacturer: "Fab",
    },
    approver: {
      name: "Ana Aprovadora",
    },
    original: null,
    serviceOrder: null,
    ...overrides,
  };
}

const PASS_EVALUATION = { status: "PASS", findings: [] };

function frozen(
  overrides: Partial<CertificateJobSource> = {},
  scopeEvaluation: Parameters<
    typeof buildCertificateInput
  >[1] = PASS_EVALUATION,
) {
  return buildCertificateInput(
    assembleCertificateJobData(source(overrides)),
    scopeEvaluation,
  );
}

describe("REQ-CIN-1: the frozen certificate input carries everything the renderer needs", () => {
  it("REQ-CIN-1: holds lab, signatory, customer, asset, results, standards, method, layout and engine identity", () => {
    const input = frozen();

    expect(input.schemaVersion).toBe(CERTIFICATE_INPUT_SCHEMA_VERSION);
    expect(input.layout).toEqual({
      key: CERTIFICATE_LAYOUT_KEY,
      version: CERTIFICATE_LAYOUT_VERSION,
    });
    expect(input.engine).toEqual({
      engineVersion: "1.0.0",
      contractVersion: "1.0",
      moduleSha256:
        "5cf4a50badb557280d3203a8b9ab60f6f549ea655a0f51c1f5ecf444e6567011",
      moduleVerified: true,
    });
    expect(input.verificationUrl).toMatch(/\/v\/tok-abc$/);

    expect(input.job.lab).toMatchObject({
      name: "Laboratório Um",
      cnpj: "12345678000199",
      accreditationNumber: "0123",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      logo: "data:image/png;base64,AAAA",
      technicalManagerTitle: "Gerente Técnica",
    });
    expect(input.job.approverName).toBe("Ana Aprovadora");
    expect(input.job).not.toHaveProperty("approverSignatureUrl");
    expect(input.job.customer.name).toBe("Cliente SA");
    expect(input.job.asset).toMatchObject({
      serialNumber: "SN-1",
      tag: "TAG-1",
    });
    expect(input.job.results).toMatchObject({
      erro: ["-0.52"],
      u_expandida: ["0.12"],
      fator_k: ["2"],
    });
    expect(input.job.standardsSnapshot?.[0]?.certificateNumber).toBe("RBC-777");
    expect(input.job.methodSnapshot).toMatchObject({
      methodName: "Calibração de balança",
      methodVersion: 2,
      certificateContent: { procedureCode: "PO-CAL-001" },
    });
    expect(input.job.approvedAt).toBe("2026-03-10T12:00:00.000Z");
    expect(input.seal.evaluatedAt).toBe("2026-03-10T12:00:00.000Z");
  });

  it("REQ-CIN-1: the seal decision is taken as of approved_at, not as of today", () => {
    expect(frozen().seal.accredited).toBe(true);
    expect(
      frozen({ approvedAt: new Date("2026-07-15T12:00:00.000Z") }).seal
        .accredited,
    ).toBe(false);
  });

  it("the registered scope decides: a per-method switch or a note no longer changes the seal", () => {
    const base = source();
    expect(
      frozen({
        methodSnapshot: { ...base.methodSnapshot, accreditedScope: false },
        scopeOverrideJustification: "nota do revisor",
      }).seal,
    ).toMatchObject({ accredited: true, verdict: "inside" });
  });

  it("a partly outside Cgcre calibration is frozen without the seal, with its verdict", () => {
    const input = frozen(
      {},
      {
        status: "OUT_OF_SCOPE",
        findings: [{ kind: "out_of_scope", tableKey: "pontos", rowIndex: 1 }],
        pointsTotal: 2,
      },
    );
    expect(input.seal).toMatchObject({
      accredited: false,
      withheldReason: "scope_partly_outside",
      verdict: "partly_outside",
      outsidePointsMarked: false,
    });
  });

  it.each([
    ["OUT_OF_SCOPE", "scope_out_of_scope"],
    ["U_BELOW_CMC", "scope_u_below_cmc"],
    ["PARTIALLY_EVALUATED", "scope_partially_evaluated"],
    ["NOT_EVALUATED", "scope_not_evaluated"],
    ["NO_SCOPE_LINES", "scope_no_scope_lines"],
  ])(
    "Q42: a %s scope evaluation freezes the certificate WITHOUT the seal and says why",
    (status, reason) => {
      const input = frozen({}, { status, findings: [] });
      expect(input.seal.accredited).toBe(false);
      expect(input.seal.withheldReason).toBe(reason);
      expect(input.seal.scopeEvaluation).toEqual({ status, findings: [] });
    },
  );

  it("Q42: a PASS freezes the seal together with the evaluation it rests on", () => {
    const input = frozen();
    expect(input.seal).toEqual({
      accredited: true,
      evaluatedAt: "2026-03-10T12:00:00.000Z",
      withheldReason: null,
      scopeEvaluation: PASS_EVALUATION,
      verdict: "inside",
      outsidePointsMarked: false,
    });
  });

  it("Q42: no scope evaluation at all (null) never seals", () => {
    const input = frozen({}, null);
    expect(input.seal.accredited).toBe(false);
    expect(input.seal.withheldReason).toBe("scope_not_assessed");
    expect(input.seal.scopeEvaluation).toBeNull();
  });

  it("Q42: the frozen evaluation is part of the hashed document", () => {
    expect(certificateInputSha256(frozen())).not.toBe(
      certificateInputSha256(
        frozen({}, { status: "NOT_EVALUATED", findings: [] }),
      ),
    );
  });

  it("REQ-CIN-1: an old snapshot without the accredited flag falls back to the method's current flag", () => {
    const { accreditedScope: _flag, ...legacySnapshot } =
      source().methodSnapshot;
    expect(
      frozen({
        methodSnapshot: legacySnapshot,
        methodAccreditedScopeCurrent: true,
      }).job.methodSnapshot.accreditedScope,
    ).toBe(true);
    expect(
      frozen({
        methodSnapshot: legacySnapshot,
        methodAccreditedScopeCurrent: null,
      }).job.methodSnapshot.accreditedScope,
    ).toBe(false);
  });

  it("REQ-CIN-1: a job without an approval instant cannot be frozen", () => {
    expect(() =>
      buildCertificateInput(
        assembleCertificateJobData(source({ approvedAt: null })),
        PASS_EVALUATION,
      ),
    ).toThrow(/approval/);
  });

  it("REQ-CIN-1: the amendment link and the service-order receipt data are frozen too", () => {
    const input = frozen({
      supersedesId: 5,
      amendmentNumber: 1,
      amendmentReason: "erro de digitação",
      original: {
        jobId: "CAL-2026-0000",
        approvedAt: new Date("2026-01-02T00:00:00.000Z"),
      },
      serviceOrder: {
        inmetroRepairMarkNumber: null,
        receivedAt: new Date("2026-03-08T10:00:00.000Z"),
        intakeCondition: "Sem avarias",
        accessories: "Cabo de força",
      },
    });
    expect(input.job.originalJobId).toBe("CAL-2026-0000");
    expect(input.job.originalApprovedAt).toBe("2026-01-02T00:00:00.000Z");
    expect(input.job.amendmentReason).toBe("erro de digitação");
    expect(input.job.serviceOrder).toEqual({
      inmetroRepairMarkNumber: null,
      receivedAt: "2026-03-08T10:00:00.000Z",
      intakeCondition: "Sem avarias",
      accessories: "Cabo de força",
    });
  });
});

describe("REQ-CIN-4: the input hash is stable", () => {
  it("REQ-CIN-4: the same document hashes the same however the keys are ordered, and across a JSON round trip", () => {
    const input = frozen();
    const reordered = JSON.parse(
      JSON.stringify(input, (_key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(Object.entries(value).reverse())
          : value,
      ),
    );
    expect(certificateInputSha256(reordered)).toBe(
      certificateInputSha256(input),
    );
    expect(certificateInputSha256(input)).toMatch(/^[0-9a-f]{64}$/);
    expect(certificateInputSha256(frozen())).toBe(
      certificateInputSha256(input),
    );
  });

  it("REQ-CIN-4: any change to the content changes the hash", () => {
    const base = certificateInputSha256(frozen());
    expect(
      certificateInputSha256(
        frozen({ lab: { ...source().lab, name: "Outro" } }),
      ),
    ).not.toBe(base);
    expect(
      certificateInputSha256(frozen({ results: { erro: ["-0.53"] } })),
    ).not.toBe(base);
  });

  it("REQ-CIN-4: canonicalJson sorts keys, drops undefined members and nulls undefined array items", () => {
    expect(
      canonicalJson({ b: 1, a: [undefined, { d: 2, c: undefined }] }),
    ).toBe('{"a":[null,{"d":2}],"b":1}');
  });

  it("REQ-CIN-4: an instant hashes as the ISO string JSON makes of it", () => {
    const at = new Date("2026-03-10T12:00:00.000Z");
    expect(canonicalJson({ at })).toBe(
      canonicalJson(JSON.parse(JSON.stringify({ at }))),
    );
  });
});

describe("isCertificateInput", () => {
  it("accepts a built document and rejects other shapes", () => {
    expect(isCertificateInput(frozen())).toBe(true);
    expect(isCertificateInput(null)).toBe(false);
    expect(isCertificateInput({ ...frozen(), schemaVersion: 2 })).toBe(false);
    expect(isCertificateInput({ ...frozen(), job: null })).toBe(false);
  });

  it("accepts an input frozen while the approver's signature image was still printed", () => {
    const input = frozen();
    const stored: unknown = JSON.parse(
      JSON.stringify({
        ...input,
        job: {
          ...input.job,
          approverSignatureUrl: "data:image/png;base64,BBBB",
        },
      }),
    );
    expect(isCertificateInput(stored)).toBe(true);
  });
});

describe("imageDataUrl", () => {
  it("encodes the bytes and sniffs the type when none is stored", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect(imageDataUrl(png, null)).toBe("data:image/png;base64,iVBORw==");
    expect(imageDataUrl(png, "image/x-custom")).toBe(
      "data:image/x-custom;base64,iVBORw==",
    );
  });
});

describe("the certificate language is frozen with the input", () => {
  const job = () => assembleCertificateJobData(source());

  it("records the language resolved at approval", () => {
    const input = buildCertificateInput(job(), null, { language: "en" });
    expect(input.language).toBe("en");
    const reread: unknown = JSON.parse(JSON.stringify(input));
    expect(isCertificateInput(reread)).toBe(true);
  });

  it("left out, the document names no language and hashes as before (pt-BR)", () => {
    const input = buildCertificateInput(job(), null);
    expect("language" in input).toBe(false);
  });

  it("the language is part of the hashed document", () => {
    const en = buildCertificateInput(job(), null, { language: "en" });
    const es = buildCertificateInput(job(), null, { language: "es" });
    expect(certificateInputSha256(en)).not.toBe(certificateInputSha256(es));
  });

  it("a language this build does not know is refused, never read as pt-BR", () => {
    const input: unknown = {
      ...buildCertificateInput(job(), null, { language: "en" }),
      language: "ja",
    };
    expect(isCertificateInput(input)).toBe(false);
  });

  it("a German or French-of-France input frozen under a layout before 1.5.0 is refused as corrupt", () => {
    for (const language of ["de", "de+en", "fr-FR", "fr-FR+en"] as const) {
      const input = buildCertificateInput(job(), null, { language });
      expect(isCertificateInput(JSON.parse(JSON.stringify(input)))).toBe(true);
      const older: unknown = {
        ...input,
        layout: { ...input.layout, version: "1.4.0" },
      };
      expect(isCertificateInput(older)).toBe(false);
    }
    expect(certificateLanguageAllowedIn("fr-CA+en", "1.4.0")).toBe(true);
    expect(certificateLanguageAllowedIn("de", "1.5.0")).toBe(true);
    expect(certificateLanguageAllowedIn("de", "2.0.0")).toBe(true);
    expect(certificateLanguageAllowedIn("de", null)).toBe(false);
  });

  it("an Italian, Dutch, Polish or European Portuguese input frozen under a layout before 1.6.0 is refused as corrupt", () => {
    for (const language of [
      "it",
      "it+en",
      "nl",
      "nl+en",
      "pl",
      "pl+en",
      "pt-PT",
      "pt-PT+en",
    ] as const) {
      const input = buildCertificateInput(job(), null, { language });
      expect(input.layout.version).toBe("1.7.0");
      expect(isCertificateInput(JSON.parse(JSON.stringify(input)))).toBe(true);
      for (const version of ["1.5.0", "1.4.0"]) {
        const older: unknown = {
          ...input,
          layout: { ...input.layout, version },
        };
        expect(isCertificateInput(older)).toBe(false);
      }
    }
    expect(certificateLanguageAllowedIn("de+en", "1.5.0")).toBe(true);
    expect(certificateLanguageAllowedIn("it", "1.5.0")).toBe(false);
    expect(certificateLanguageAllowedIn("pt-PT+en", "1.6.0")).toBe(true);
    expect(certificateLanguageAllowedIn("nl", "2.0.0")).toBe(true);
    expect(certificateLanguageAllowedIn("pl", null)).toBe(false);
  });
});

describe("layout 1.2.0: the degree sign, never on a re-render of an older input", () => {
  it("new inputs are frozen under 1.7.0", () => {
    expect(CERTIFICATE_LAYOUT_VERSION).toBe("1.7.0");
  });

  it("only inputs frozen from 1.7.0 print the 1.7.0 certificate words", () => {
    expect(certificateTextRevisionFor("1.7.0")).toBe("current");
    expect(certificateTextRevisionFor("2.0.0")).toBe("current");
    expect(certificateTextRevisionFor("1.6.0")).toBe("before-1.7");
    expect(certificateTextRevisionFor("1.1.0")).toBe("before-1.7");
    expect(certificateTextRevisionFor(null)).toBe("before-1.7");
    expect(certificateTextRevisionFor("garbage")).toBe("before-1.7");
  });

  it("only inputs frozen from 1.4.0 print the marks and legends of each accreditation", () => {
    expect(certificateMarkRulesFor("1.4.0")).toBe("body_marks");
    expect(certificateMarkRulesFor("2.0.0")).toBe("body_marks");
    expect(certificateMarkRulesFor("1.3.0")).toBe("legacy");
    expect(certificateMarkRulesFor(null)).toBe("legacy");
  });

  it("only inputs frozen from 1.3.0 take the scope's accreditation rules", () => {
    expect(certificateAccreditationRulesFor("1.3.0")).toBe("scope");
    expect(certificateAccreditationRulesFor("2.0.0")).toBe("scope");
    expect(certificateAccreditationRulesFor("1.2.0")).toBe("legacy");
    expect(certificateAccreditationRulesFor("1.1.0")).toBe("legacy");
    expect(certificateAccreditationRulesFor(null)).toBe("legacy");
  });

  it("only inputs frozen from 1.2.0 take the SI typography", () => {
    expect(certificateTypographyFor("1.2.0")).toBe("si");
    expect(certificateTypographyFor("1.3.1")).toBe("si");
    expect(certificateTypographyFor("2.0.0")).toBe("si");
    expect(certificateTypographyFor("1.1.0")).toBe("legacy");
    expect(certificateTypographyFor("1.0.0")).toBe("legacy");
    expect(certificateTypographyFor(null)).toBe("legacy");
    expect(certificateTypographyFor("garbage")).toBe("legacy");
  });

  it("records the revision whose bytes the render produced", () => {
    const at = (frozenLayoutVersion: string | null, firstIssuance: boolean) =>
      renderedLayoutVersionFor({ frozenLayoutVersion, firstIssuance });
    expect(at("1.7.0", true)).toBe("1.7.0");
    expect(at("1.7.0", false)).toBe("1.7.0");
    expect(at("1.6.0", true)).toBe("1.6.0");
    expect(at("1.6.0", false)).toBe("1.6.0");
    expect(at("1.5.0", true)).toBe("1.5.0");
    expect(at("1.5.0", false)).toBe("1.5.0");
    expect(at("1.4.0", true)).toBe("1.4.0");
    expect(at("1.4.0", false)).toBe("1.4.0");
    expect(at("1.3.0", true)).toBe("1.3.0");
    expect(at("1.3.0", false)).toBe("1.3.0");
    expect(at("1.2.0", true)).toBe("1.2.0");
    expect(at("1.2.0", false)).toBe("1.2.0");
    expect(at("1.1.0", true)).toBe("1.1.0");
    expect(at("1.1.0", false)).toBe("1.1.0");
    expect(at("1.0.0", true)).toBe("1.1.0");
    expect(at("1.0.0", false)).toBe("1.0.0");
    expect(at(null, true)).toBe("1.1.0");
    expect(at(null, false)).toBe("1.0.0");
  });
});

describe("the bilingual and the Mexican certificates are frozen like the others", () => {
  const job = () => assembleCertificateJobData(source());
  for (const language of ["fr-CA+en", "es-MX"] as const) {
    it(`${language} is recorded and read back`, () => {
      const input = buildCertificateInput(job(), null, { language });
      const reread: unknown = JSON.parse(JSON.stringify(input));
      expect(isCertificateInput(reread)).toBe(true);
      expect(input.language).toBe(language);
    });
  }
});

describe("the country and identifiers in the frozen input", () => {
  const identity = {
    country: "FR",
    address: {
      country: "FR",
      street: "rue de la Paix",
      number: "12",
      city: "Paris",
      postalCode: "75002",
    },
    identifiers: [
      { scheme: "FR_SIREN", label: "SIREN", display: "732 829 320" },
    ],
  };

  it("freezes the lab's and the customer's country and identifiers when given", () => {
    const base = source();
    const input = frozen({
      lab: { ...base.lab, ...identity },
      customer: {
        ...base.customer,
        country: "DE",
        identifiers: [
          { scheme: "EU_VAT", label: "USt-IdNr.", display: "DE136695976" },
        ],
      },
    });
    expect(input.job.lab).toMatchObject(identity);
    expect(input.job.customer).toMatchObject({
      country: "DE",
      identifiers: [
        { scheme: "EU_VAT", label: "USt-IdNr.", display: "DE136695976" },
      ],
    });
  });

  it("adds no key to an input built from the legacy fields, so its hash is the old one", () => {
    const input = frozen();
    for (const key of ["country", "address", "identifiers"]) {
      expect(input.job.lab).not.toHaveProperty(key);
    }
    for (const key of ["country", "identifiers"]) {
      expect(input.job.customer).not.toHaveProperty(key);
    }
    expect(canonicalJson(input)).not.toContain('"identifiers"');
  });

  it("reads back an old frozen record without the new fields as it is", () => {
    const stored = JSON.parse(JSON.stringify(frozen()));
    expect(isCertificateInput(stored)).toBe(true);
    expect(certificateInputSha256(stored)).toBe(
      certificateInputSha256(frozen()),
    );
  });
});

describe("frozen signing profile", () => {
  it("freezes the profile alone for a cryptographic or named-release profile", () => {
    for (const profile of [
      "icp_brasil",
      "eu_seal_qualified_certificate",
      "pades_advanced",
      "named_release",
    ] as const) {
      expect(
        freezeSigning({
          profile,
          approvedBy: "user-1",
          approverName: "Ana",
          approvedAt: "2026-12-14T10:00:00.000Z",
        }),
      ).toEqual({ profile });
    }
  });

  it("freezes the ESIGN record: who signed, when, and the intent shown at approval", () => {
    expect(
      freezeSigning({
        profile: "esign_simple",
        approvedBy: "user-1",
        approverName: "Jane Doe",
        approvedAt: new Date("2026-12-14T10:00:00.000Z"),
      }),
    ).toEqual({
      profile: "esign_simple",
      electronicSignature: {
        signerUserId: "user-1",
        signerName: "Jane Doe",
        signedAt: "2026-12-14T10:00:00.000Z",
        intent: ESIGN_INTENT_STATEMENT,
      },
    });
  });

  it("refuses an ESIGN record without the approving person", () => {
    expect(() =>
      freezeSigning({
        profile: "esign_simple",
        approvedBy: null,
        approverName: null,
        approvedAt: "2026-12-14T10:00:00.000Z",
      }),
    ).toThrow(/approving person/);
  });

  it("reads the frozen profile back and rejects an unknown one", () => {
    expect(frozenSigningOf({ signing: { profile: "named_release" } })).toEqual({
      profile: "named_release",
    });
    expect(frozenSigningOf({ signing: { profile: "qes_cloud" } })).toBeNull();
    expect(frozenSigningOf({})).toBeNull();
  });
});
