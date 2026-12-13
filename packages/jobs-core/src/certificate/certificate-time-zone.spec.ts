import {
  buildCertificateInput,
  canonicalJson,
  certificateInputSha256,
  type CertificateInput,
  type CertificateJobData,
} from "@calibra-facil/certificate-data";
import { setLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { afterEach, describe, expect, it } from "vitest";
import { buildCertificateLayoutData } from "./layout-data";

/**
 * The laboratory's time zone on the certificate (ISO/IEC 17025 §7.8): every
 * date is written in the zone frozen with the certificate input at approval.
 * An input frozen before the setting existed carries none and was issued in
 * America/Sao_Paulo; a zone the laboratory chooses later never reaches an
 * approved certificate.
 */

// 22:30 in Montreal on 15/10 (EDT, UTC−04:00) and 23:30 in São Paulo: already
// the 16th in UTC.
const PERFORMED_AT = "2026-10-16T02:30:00.000Z";
// 23:30 in Montreal on 16/10, but 00:30 on 17/10 in São Paulo.
const APPROVED_AT = "2026-10-17T03:30:00.000Z";

function job(lab: Partial<CertificateJobData["lab"]> = {}): CertificateJobData {
  return {
    jobId: "CAL-2026-0042",
    verificationToken: "tok-tz",
    organizationId: "org-1",
    unitId: 1,
    performedAt: PERFORMED_AT,
    approvedAt: APPROVED_AT,
    approverName: "Ana Aprovadora",
    scopeOverrideJustification: null,
    lab: {
      name: "Laboratório Teste",
      city: "Montréal",
      state: "QC",
      accreditationNumber: "9999",
      accreditationActive: true,
      technicalManagerTitle: "Signatário Autorizado",
      ...lab,
    },
    customer: { name: "Cliente Teste", address: null },
    asset: {
      name: "Balança",
      serialNumber: "SN-1",
      tag: "TAG-1",
      model: null,
      manufacturer: null,
    },
    serviceOrder: {
      // 21:00 in Montreal on 14/10, 22:00 in São Paulo: the 15th in UTC.
      receivedAt: "2026-10-15T01:00:00.000Z",
      intakeCondition: null,
      accessories: null,
    },
    methodSnapshot: {
      methodId: 6,
      methodName: "Massa — balança",
      methodVersion: 1,
      accreditedScope: true,
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          columns: [
            {
              key: "carga_nominal",
              label: "Carga nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
      formulas: [
        {
          outputKey: "erro",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "u",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
          },
        },
      ],
    },
    standardsSnapshot: [
      {
        id: 1,
        name: "Massa padrão 500 g",
        type: "mass",
        certificateNumber: "RBC-1",
        calibratedBy: "Lab Rastreável",
        // A calendar date (UTC midnight): the same day in every zone.
        calibrationDate: "2026-01-10T00:00:00.000Z",
        nextCalibrationDate: "2027-01-10T00:00:00.000Z",
        uncertainty: null,
        uncertaintyUnit: null,
        coverageFactor: 2,
        certifiedValues: null,
      },
    ],
    data: { pontos: [{ carga_nominal: "500" }] },
    results: { erro: ["-0.52"], u: ["0.12"] },
  };
}

function render(input: CertificateInput) {
  const result = buildCertificateLayoutData(input.job, {
    qrCodeDataUrl: null,
    accredited: input.seal.accredited,
    verificationUrl: input.verificationUrl,
  });
  if (!result.ok) throw new Error(result.reasons.join(" "));
  return result.data;
}

function freeze(data: CertificateJobData): CertificateInput {
  return buildCertificateInput(data, { status: "PASS", findings: [] });
}

afterEach(() => {
  setLabTimeZone(null);
});

describe("REQ-TZ-CERT: the certificate's dates are in the zone frozen at approval", () => {
  it("REQ-TZ-CERT-1 [HIGH RISK] a Brazilian laboratory's certificate is byte-identical with and without the frozen zone (inputs frozen before the setting)", () => {
    const before = freeze(job());
    const now = freeze(job({ timeZone: "America/Sao_Paulo" }));

    expect(before.job.lab.timeZone).toBeUndefined();
    expect(now.job.lab.timeZone).toBe("America/Sao_Paulo");
    // The data handed to the template does not change a byte.
    expect(canonicalJson(render(now))).toBe(canonicalJson(render(before)));
    expect(render(before).dates).toEqual({
      performedAtText: "15/10/2026",
      issuedAtText: "17/10/2026",
      receivedAtText: "14/10/2026",
    });
  });

  it("REQ-TZ-CERT-2 a Montreal laboratory's certificate is dated in Montreal", () => {
    const data = render(freeze(job({ timeZone: "America/Toronto" })));
    expect(data.dates).toEqual({
      performedAtText: "15/10/2026",
      issuedAtText: "16/10/2026",
      receivedAtText: "14/10/2026",
    });
    expect(data.signatory.placeAndDateText).toBe(
      "Montréal/QC, 16 de outubro de 2026",
    );
    // Calendar dates name their own day whatever the zone.
    expect(data.standards.map((standard) => standard.validUntilText)).toEqual([
      "10/01/2027",
    ]);
  });

  it("REQ-TZ-CERT-3 [HIGH RISK] neither the active zone nor a later change of the laboratory's zone reaches an issued certificate", () => {
    const input = freeze(job({ timeZone: "America/Toronto" }));
    const sha = certificateInputSha256(input);
    const issued = canonicalJson(render(input));

    // Whatever zone the rendering process has active (a re-render years
    // later, after the laboratory moved to another zone): the input decides.
    setLabTimeZone("Asia/Kolkata");
    const reread: CertificateInput = JSON.parse(JSON.stringify(input));
    expect(canonicalJson(render(reread))).toBe(issued);
    expect(certificateInputSha256(reread)).toBe(sha);

    // An input frozen before the setting existed keeps São Paulo time even in
    // a process whose active zone is another one.
    const legacy = freeze(job());
    expect(render(legacy).dates.issuedAtText).toBe("17/10/2026");
  });

  it("REQ-TZ-CERT-4 the traceability check reads the calibration day in the frozen zone", () => {
    // Standard valid through 15/10 (UTC midnight); work done at 22:30 on the
    // 15th in Montreal is still inside it, but already the 16th in UTC.
    const standards = [
      {
        ...job().standardsSnapshot![0]!,
        nextCalibrationDate: "2026-10-15T00:00:00.000Z",
      },
    ];
    const montreal = freeze({
      ...job({ timeZone: "America/Toronto" }),
      standardsSnapshot: standards,
    });
    const utc = freeze({
      ...job({ timeZone: "UTC" }),
      standardsSnapshot: standards,
    });
    expect(
      montreal.job.traceability?.failures.map((failure) => failure.reason),
    ).not.toContain("certificate_not_valid_on_calibration_day");
    expect(
      utc.job.traceability?.failures.map((failure) => failure.reason),
    ).toContain("certificate_not_valid_on_calibration_day");
  });
});
