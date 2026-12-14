import { describe, expect, it } from "vitest";
import {
  storedCertificateHolderId,
  NfseFiscalProfileInputSchema,
  ServiceFiscalCodeInputSchema,
  checkNfseCertificate,
  evaluateNfseProfile,
  lc116ItemOf,
  serviceCanBeInvoiced,
  nfseCompetenceRequiresIbsCbs,
  nfseIbsCbsAddsToTotal,
  nfseIbsCbsGaps,
  simplesActivityMismatch,
} from "./nfse";

const LAB_CNPJ = "11.222.333/0001-81";
const NOW = new Date("2026-12-13T12:00:00Z");
const VALID = {
  emitterCnpj: LAB_CNPJ,
  validFrom: new Date("2026-01-01T00:00:00Z"),
  validUntil: new Date("2027-01-01T00:00:00Z"),
  revoked: false,
  now: NOW,
};

describe("checkNfseCertificate", () => {
  it("accepts the laboratory's own e-CNPJ, masked or not", () => {
    expect(
      checkNfseCertificate({ ...VALID, holderId: "11222333000181" }),
    ).toEqual({ ok: true });
    expect(checkNfseCertificate({ ...VALID, holderId: LAB_CNPJ })).toEqual({
      ok: true,
    });
  });

  it("accepts a certificate of the same CNPJ root (head office and branch)", () => {
    expect(
      checkNfseCertificate({ ...VALID, holderId: "11222333000262" }),
    ).toEqual({ ok: true });
  });

  it("refuses an e-CPF and says to use the laboratory's e-CNPJ", () => {
    const check = checkNfseCertificate({
      ...VALID,
      holderId: "529.982.247-25",
    });
    expect(check.ok).toBe(false);
    if (check.ok) return;
    expect(check.code).toBe("certificate_is_ecpf");
    expect(check.message).toContain("e-CPF");
    expect(check.message).toContain("e-CNPJ do laboratório");
  });

  it("refuses another company's e-CNPJ", () => {
    const check = checkNfseCertificate({
      ...VALID,
      holderId: "45997418000153",
    });
    expect(check).toMatchObject({
      ok: false,
      code: "certificate_of_another_company",
    });
  });

  it("refuses a certificate with no holder id, an expired, a future and a revoked one", () => {
    expect(checkNfseCertificate({ ...VALID, holderId: null })).toMatchObject({
      code: "certificate_without_holder_id",
    });
    expect(
      checkNfseCertificate({
        ...VALID,
        holderId: "11222333000181",
        validUntil: new Date("2026-12-01T00:00:00Z"),
      }),
    ).toMatchObject({ code: "certificate_expired" });
    expect(
      checkNfseCertificate({
        ...VALID,
        holderId: "11222333000181",
        validFrom: new Date("2026-12-20T00:00:00Z"),
      }),
    ).toMatchObject({ code: "certificate_not_yet_valid" });
    expect(
      checkNfseCertificate({
        ...VALID,
        holderId: "11222333000181",
        revoked: true,
      }),
    ).toMatchObject({ code: "certificate_revoked" });
  });

  it("cannot judge a certificate while the emitter has no valid CNPJ", () => {
    for (const emitterCnpj of [null, "", "11222333000180"]) {
      expect(
        checkNfseCertificate({
          ...VALID,
          emitterCnpj,
          holderId: "11222333000181",
        }),
      ).toMatchObject({ ok: false, code: "emitter_cnpj_missing" });
    }
  });
});

describe("storedCertificateHolderId", () => {
  it("prefers the recorded CPF/CNPJ and falls back to the id that closes the common name", () => {
    expect(
      storedCertificateHolderId({
        subjectCpfCnpj: "11.222.333/0001-81",
        subjectCn: "X",
      }),
    ).toBe("11222333000181");
    expect(
      storedCertificateHolderId({
        subjectCpfCnpj: null,
        subjectCn: "LABORATORIO TESTE LTDA:11222333000181",
      }),
    ).toBe("11222333000181");
    expect(
      storedCertificateHolderId({
        subjectCpfCnpj: null,
        subjectCn: "FULANO DE TAL:52998224725",
      }),
    ).toBe("52998224725");
    expect(
      storedCertificateHolderId({ subjectCpfCnpj: null, subjectCn: "Sem id" }),
    ).toBe("");
  });
});

describe("evaluateNfseProfile", () => {
  it("lists what is missing in the order a person fixes it", () => {
    expect(
      evaluateNfseProfile({
        hasProfile: false,
        emitterCnpj: null,
        certificate: null,
      }).map((blocker) => blocker.code),
    ).toEqual(["emitter_cnpj_missing", "profile_missing"]);
    expect(
      evaluateNfseProfile({
        hasProfile: true,
        emitterCnpj: LAB_CNPJ,
        certificate: null,
      }).map((blocker) => blocker.code),
    ).toEqual(["certificate_missing"]);
  });

  it("carries the refusal of the chosen certificate, and is empty when everything is in place", () => {
    const refused = checkNfseCertificate({
      ...VALID,
      holderId: "52998224725",
    });
    const blockers = evaluateNfseProfile({
      hasProfile: true,
      emitterCnpj: LAB_CNPJ,
      certificate: refused,
    });
    expect(blockers).toHaveLength(1);
    expect(blockers[0]?.code).toBe("certificate_refused");
    expect(blockers[0]?.message).toContain("e-CPF");
    expect(
      evaluateNfseProfile({
        hasProfile: true,
        emitterCnpj: LAB_CNPJ,
        certificate: { ok: true },
      }),
    ).toEqual([]);
  });
});

describe("fiscal profile input", () => {
  const base = {
    municipalityCode: "3550308",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    specialTaxRegime: "none",
    environment: "restricted_production",
    dpsSeries: 1,
  };

  it("accepts a complete profile and normalises the empty optional fields to null", () => {
    const parsed = NfseFiscalProfileInputSchema.parse({
      ...base,
      municipalRegistration: "  ",
    });
    expect(parsed.municipalRegistration).toBeNull();
    expect(parsed.nextDpsNumber).toBeUndefined();
  });

  it("has no default for the Simples Nacional situation", () => {
    const { simplesOption: _removed, ...withoutOption } = base;
    expect(NfseFiscalProfileInputSchema.safeParse(withoutOption).success).toBe(
      false,
    );
  });

  it("keeps the DPS series inside the range of an application (1 to 49999)", () => {
    for (const dpsSeries of [0, 50000, 70000, 1.5]) {
      expect(
        NfseFiscalProfileInputSchema.safeParse({ ...base, dpsSeries }).success,
      ).toBe(false);
    }
    expect(
      NfseFiscalProfileInputSchema.safeParse({ ...base, dpsSeries: 49999 })
        .success,
    ).toBe(true);
  });

  it("ties the Simples regime to an ME/EPP", () => {
    expect(
      NfseFiscalProfileInputSchema.safeParse({
        ...base,
        simplesTaxRegime: null,
      }).success,
    ).toBe(false);
    expect(
      NfseFiscalProfileInputSchema.safeParse({ ...base, simplesOption: "mei" })
        .success,
    ).toBe(false);
    expect(
      NfseFiscalProfileInputSchema.safeParse({
        ...base,
        simplesOption: "mei",
        simplesTaxRegime: null,
      }).success,
    ).toBe(true);
  });
});

describe("service fiscal code input", () => {
  it("reads the codes as the lists write them and stores digits", () => {
    expect(
      ServiceFiscalCodeInputSchema.parse({
        nationalTaxCode: "17.09.01",
        nbsCode: "1.1404.42.00",
        municipalTaxCode: "",
        issRetention: "not_retained",
      }),
    ).toEqual({
      nationalTaxCode: "170901",
      nbsCode: "114044200",
      municipalTaxCode: null,
      issRateBps: null,
      issRetention: "not_retained",
    });
  });

  it("has no default retention rule and no default code", () => {
    expect(
      ServiceFiscalCodeInputSchema.safeParse({ nationalTaxCode: "170901" })
        .success,
    ).toBe(false);
    expect(
      ServiceFiscalCodeInputSchema.safeParse({ issRetention: "not_retained" })
        .success,
    ).toBe(false);
  });

  it("caps the ISS rate at 5% (LC 116 art. 8)", () => {
    const valid = {
      nationalTaxCode: "140101",
      nbsCode: "120018200",
      issRetention: "not_retained",
    };
    expect(
      ServiceFiscalCodeInputSchema.safeParse({ ...valid, issRateBps: 500 })
        .success,
    ).toBe(true);
    expect(
      ServiceFiscalCodeInputSchema.safeParse({ ...valid, issRateBps: 501 })
        .success,
    ).toBe(false);
  });

  it("requires the NBS, and checks the IBS/CBS codes only when they are given", () => {
    const valid = {
      nationalTaxCode: "170901",
      nbsCode: "114044200",
      issRetention: "not_retained",
    };
    expect(
      ServiceFiscalCodeInputSchema.safeParse({ ...valid, nbsCode: undefined })
        .success,
    ).toBe(false);
    const kept = ServiceFiscalCodeInputSchema.parse(valid);
    expect(kept.ibsCbsCst).toBeUndefined();
    expect(kept.simplesActivityCode).toBeUndefined();
    expect(
      ServiceFiscalCodeInputSchema.parse({
        ...valid,
        simplesActivityCode: "09",
        ibsCbsOperationAtLab: "05.01.01",
        ibsCbsCst: "000",
        ibsCbsClassCode: "000001",
      }),
    ).toMatchObject({
      simplesActivityCode: "09",
      ibsCbsOperationAtLab: "050101",
      ibsCbsCst: "000",
      ibsCbsClassCode: "000001",
    });
    for (const wrong of [
      { ibsCbsCst: "000", ibsCbsClassCode: "200001" },
      { ibsCbsCst: "000", ibsCbsClassCode: null },
      { ibsCbsOperationOnSite: "5010" },
      { simplesActivityCode: "10" },
      { simplesActivityCode: "11" },
    ]) {
      expect(
        ServiceFiscalCodeInputSchema.safeParse({ ...valid, ...wrong }).success,
        JSON.stringify(wrong),
      ).toBe(false);
    }
    expect(simplesActivityMismatch("160101", "10")).toBeNull();
    expect(simplesActivityMismatch("160101", "09")).not.toBeNull();
    expect(simplesActivityMismatch("070201", "13")).toBeNull();
  });

  it("the IBS/CBS regime belongs to an ME/EPP, and only regimes 2 and 3 add to the note's total", () => {
    expect(nfseIbsCbsAddsToTotal("inside_simples")).toBe(false);
    expect(nfseIbsCbsAddsToTotal("cbs_inside_ibs_regular")).toBe(true);
    expect(nfseIbsCbsAddsToTotal("outside_simples")).toBe(true);
    expect(nfseIbsCbsAddsToTotal(null)).toBe(false);
  });

  it("names what a 2027 note lacks, for the place of the service", () => {
    const codes = {
      nbsCode: "114044200",
      simplesActivityCode: null,
      ibsCbsOperationAtLab: "050101",
      ibsCbsOperationOnSite: null,
      ibsCbsCst: "000",
      ibsCbsClassCode: "000001",
    };
    const gaps = (servicePlace: "provider" | "customer", simples: boolean) =>
      nfseIbsCbsGaps({
        simplesOption: "me_epp",
        ibsCbsSimplesRegime: null,
        codes,
        servicePlace,
        declaresGroup: true,
        declaresSimplesFields: simples,
      });
    expect(gaps("provider", false)).toEqual([]);
    expect(gaps("customer", false)).toEqual(["operation"]);
    expect(gaps("provider", true)).toEqual([
      "simples_regime",
      "simples_activity",
    ]);
    expect(nfseCompetenceRequiresIbsCbs("2026-12-31")).toBe(false);
    expect(nfseCompetenceRequiresIbsCbs("2027-01-01")).toBe(true);
  });

  it("reads the LC 116 item off the national code and never off anything else", () => {
    expect(lc116ItemOf("170901")).toBe("17.09");
    expect(lc116ItemOf("140201")).toBe("14.02");
    expect(lc116ItemOf("1709")).toBeNull();
    expect(lc116ItemOf("")).toBeNull();
  });

  it("a service without codes cannot be invoiced", () => {
    expect(serviceCanBeInvoiced(null)).toBe(false);
    expect(serviceCanBeInvoiced(undefined)).toBe(false);
    expect(
      serviceCanBeInvoiced({
        nationalTaxCode: "170901",
        municipalTaxCode: null,
        nbsCode: null,
        issRateBps: null,
        issRetention: "not_retained",
      }),
    ).toBe(true);
  });
});
