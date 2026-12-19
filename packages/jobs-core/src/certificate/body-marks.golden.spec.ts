import {
  certificateAccreditationRulesFor,
  certificateMarkRulesFor,
  certificateTextRevisionFor,
  type CertificateJobData,
  type FrozenAccreditation,
} from "@calibra-facil/certificate-data";
import {
  CalibrationCertificateHtml,
  certificateHeaderHtmlFor,
} from "@calibra-facil/documents";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import type { PaperSize } from "@calibra-facil/shared/paper-size";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildCheckedLayoutData } from "./checked-layout-fixture";
import { recordedExecution } from "./recorded-execution-fixture";

const QR = "data:image/png;base64,R09MREVO";
const BODY_MARK = "data:image/png;base64,Qk9EWU1BUks=";
const COMBINED_MARK = "data:image/png;base64,Q09NQklORUQ=";

function accreditation(
  overrides: Partial<FrozenAccreditation> = {},
): FrozenAccreditation {
  return {
    id: 1,
    bodyCode: "cgcre",
    bodyName: null,
    number: "9999",
    scopeLabel: null,
    grantedAt: null,
    validFrom: null,
    validUntil: null,
    markImage: null,
    combinedMarkImage: null,
    markOnLabels: false,
    ...overrides,
  };
}

function job(lab: Partial<CertificateJobData["lab"]>): CertificateJobData {
  return {
    jobId: "CAL-2026-8001",
    verificationToken: "tok-marks",
    organizationId: "org-1",
    unitId: 1,
    performedAt: new Date("2026-06-25T12:00:00Z"),
    approvedAt: new Date("2026-06-26T12:00:00Z"),
    approverName: "Ana Aprovadora",
    traceability: {
      verified: false,
      providers: [],
      evaluatedAt: "2026-06-26T12:00:00.000Z",
      failures: [{ standardId: null, reason: "no_standards" }],
    },
    lab: {
      name: "Laboratório Teste",
      street: "Rua da Matriz",
      number: "1",
      city: "Canoas",
      state: "RS",
      cep: "92000-000",
      accreditationNumber: "9999",
      accreditationBodyCode: "cgcre",
      accreditationBody: null,
      accreditationActive: true,
      ...lab,
    },
    customer: { name: "Cliente Teste S.A.", taxId: null, address: null },
    asset: {
      name: "Balança",
      serialNumber: "SN-1",
      tag: "TAG-1",
      model: "B-3000",
      manufacturer: "Pesadora",
    },
    methodSnapshot: {
      methodId: 6,
      methodName: "Massa — balança",
      methodVersion: 3,
      accreditedScope: true,
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          tableRole: "calibration_points",
          pointColumn: "carga_nominal",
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
        {
          outputKey: "k",
          expression: "2",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "coverage_factor", group: "uncertainty_budget" },
        },
        {
          outputKey: "veff",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
          },
        },
      ],
    },
    standardsSnapshot: [],
    data: { pontos: [{ carga_nominal: "500" }] },
    results: {
      erro: ["0.41"],
      u: ["0.031"],
      k: ["2"],
      veff: ["Infinity"],
      ...recordedExecution(),
    },
  };
}

function render(
  certificateJob: CertificateJobData,
  options: {
    layoutVersion: string;
    language?: CertificateLanguage;
    paper?: PaperSize;
  },
) {
  const layout = buildCheckedLayoutData(certificateJob, {
    contentRules: "current",
    accreditationRules: certificateAccreditationRulesFor(options.layoutVersion),
    markRules: certificateMarkRulesFor(options.layoutVersion),
    textRevision: certificateTextRevisionFor(options.layoutVersion),
    firstIssuance: true,
    accredited: true,
    seal: { verdict: "inside", outsidePointsMarked: false },
    qrCodeDataUrl: QR,
    verificationUrl: "https://verify.example.com/v/tok-marks",
    ...(options.language ? { language: options.language } : {}),
    ...(options.paper ? { paper: options.paper } : {}),
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return {
    data: layout.data,
    html: `${renderToString(
      React.createElement(CalibrationCertificateHtml, { data: layout.data }),
    )}\n`,
    header: certificateHeaderHtmlFor(layout.data),
  };
}

const EMA_LAB: Partial<CertificateJobData["lab"]> = {
  name: "Laboratorio de Metrología Monterrey",
  street: "Av. Constitución",
  number: "1500",
  city: "Monterrey",
  state: null,
  cep: "64000",
  address: {
    country: "MX",
    street: "Av. Constitución",
    number: "1500",
    locality: "Centro",
    city: "Monterrey",
    subdivision: "MX-NLE",
    postalCode: "64000",
  },
  accreditationNumber: "M-245",
  accreditationBodyCode: "ema",
  accreditationBody: null,
  country: "MX",
  accreditations: [
    accreditation({
      id: 11,
      bodyCode: "ema",
      number: "M-245",
      scopeLabel: "Masa",
      grantedAt: "2019-03-14",
    }),
    accreditation({
      id: 12,
      bodyCode: "ema",
      number: "T-171",
      scopeLabel: "Temperatura",
      grantedAt: "2021-08-02",
    }),
  ],
};

const COFRAC_LAB: Partial<CertificateJobData["lab"]> = {
  name: "Laboratoire d'Étalonnage Lyon",
  street: "rue de la Métrologie",
  number: "12",
  city: "Lyon",
  state: null,
  cep: "69003",
  address: {
    country: "FR",
    street: "rue de la Métrologie",
    number: "12",
    city: "Lyon",
    postalCode: "69003",
  },
  accreditationNumber: "2-5904",
  accreditationBodyCode: "cofrac",
  accreditationBody: null,
  country: "FR",
  accreditations: [
    accreditation({
      id: 21,
      bodyCode: "cofrac",
      number: "2-5904",
      markImage: BODY_MARK,
      combinedMarkImage: COMBINED_MARK,
    }),
  ],
};

const UKAS_LAB: Partial<CertificateJobData["lab"]> = {
  name: "Acme Calibration Ltd",
  street: "Station Road",
  number: "4",
  city: "Reading",
  state: null,
  cep: "RG1 1JX",
  address: {
    country: "GB",
    street: "Station Road",
    number: "4",
    city: "Reading",
    postalCode: "RG1 1JX",
  },
  accreditationNumber: "0123",
  accreditationBodyCode: "ukas",
  accreditationBody: null,
  country: "GB",
  accreditations: [
    accreditation({
      id: 31,
      bodyCode: "ukas",
      number: "0123",
      markImage: BODY_MARK,
    }),
  ],
};

const DAKKS_LAB: Partial<CertificateJobData["lab"]> = {
  name: "Kalibrierlabor Stuttgart GmbH",
  street: "Messstraße",
  number: "7",
  city: "Stuttgart",
  state: null,
  cep: "70173",
  address: {
    country: "DE",
    street: "Messstraße",
    number: "7",
    city: "Stuttgart",
    postalCode: "70173",
  },
  accreditationNumber: "D-K-12345-01-00",
  accreditationBodyCode: "dakks",
  accreditationBody: null,
  country: "DE",
  accreditations: [
    accreditation({
      id: 41,
      bodyCode: "dakks",
      number: "D-K-12345-01-00",
      markImage: BODY_MARK,
    }),
  ],
};

function nationalLab(params: {
  id: number;
  name: string;
  street: string;
  number: string;
  city: string;
  postalCode: string;
  country: string;
  bodyCode: string;
  accreditationNumber: string;
}): Partial<CertificateJobData["lab"]> {
  return {
    name: params.name,
    street: params.street,
    number: params.number,
    city: params.city,
    state: null,
    cep: params.postalCode,
    address: {
      country: params.country,
      street: params.street,
      number: params.number,
      city: params.city,
      postalCode: params.postalCode,
    },
    accreditationNumber: params.accreditationNumber,
    accreditationBodyCode: params.bodyCode,
    accreditationBody: null,
    country: params.country,
    accreditations: [
      accreditation({
        id: params.id,
        bodyCode: params.bodyCode,
        number: params.accreditationNumber,
        markImage: BODY_MARK,
      }),
    ],
  };
}

const NATIONAL_MARKS = [
  {
    body: "ACCREDIA",
    language: "it",
    golden: "accredia-mark-it",
    label: "Accreditamento n.",
    lab: nationalLab({
      id: 51,
      name: "Centro di Taratura Lombardo S.r.l.",
      street: "Via della Metrologia",
      number: "5",
      city: "Milano",
      postalCode: "20121",
      country: "IT",
      bodyCode: "accredia",
      accreditationNumber: "LAT 312",
    }),
  },
  {
    body: "RvA",
    language: "nl+en",
    golden: "rva-mark-nl+en",
    label: "Accreditatienr. / Accreditation No.",
    lab: nationalLab({
      id: 61,
      name: "Kalibratielab Utrecht B.V.",
      street: "Meetstraat",
      number: "12",
      city: "Utrecht",
      postalCode: "3511 AB",
      country: "NL",
      bodyCode: "rva",
      accreditationNumber: "K 210",
    }),
  },
  {
    body: "PCA",
    language: "pl",
    golden: "pca-mark-pl",
    label: "Nr akredytacji",
    lab: nationalLab({
      id: 71,
      name: "Laboratorium Wzorcujące Poznań Sp. z o.o.",
      street: "ul. Pomiarowa",
      number: "8",
      city: "Poznań",
      postalCode: "60-001",
      country: "PL",
      bodyCode: "pca",
      accreditationNumber: "AP 145",
    }),
  },
  {
    body: "IPAC",
    language: "pt-PT+en",
    golden: "ipac-mark-pt-PT+en",
    label: "Acreditação n.º / Accreditation No.",
    lab: nationalLab({
      id: 81,
      name: "Laboratório de Metrologia do Porto, Lda.",
      street: "Rua da Medição",
      number: "40",
      city: "Porto",
      postalCode: "4000-001",
      country: "PT",
      bodyCode: "ipac",
      accreditationNumber: "M0123",
    }),
  },
] as const satisfies readonly {
  body: string;
  language: CertificateLanguage;
  golden: string;
  label: string;
  lab: Partial<CertificateJobData["lab"]>;
}[];

describe("layout 1.6.0: the marks on Italian, Dutch, Polish and European Portuguese certificates", () => {
  for (const mark of NATIONAL_MARKS) {
    it(`${mark.body} on a ${mark.language} certificate: the uploaded symbol, its number under the translated label`, async () => {
      const { html, data, header } = render(job(mark.lab), {
        layoutVersion: "1.6.0",
        language: mark.language,
      });
      const number = mark.lab.accreditationNumber ?? "";
      expect(data.accreditationBlock).toMatchObject({
        markImageDataUrl: BODY_MARK,
      });
      expect(data.accreditationBlock?.legend?.[0]).toEqual({
        text: `${mark.label} ${number}`,
      });
      expect(header).toContain(number);
      expect(header).toContain(mark.body);
      await expect(html).toMatchFileSnapshot(
        `./__golden__/intl@1.6.0/${mark.golden}.html`,
      );
    });
  }

  it("an input frozen under 1.5.0 renders what 1.5.0 rendered", () => {
    for (const lab of [DAKKS_LAB, COFRAC_LAB, UKAS_LAB, EMA_LAB]) {
      for (const language of ["de+en", "fr-FR"] as const) {
        expect(
          render(job(lab), { layoutVersion: "1.6.0", language }).html,
        ).toBe(render(job(lab), { layoutVersion: "1.5.0", language }).html);
      }
    }
  });
});

describe("layout 1.5.0: the marks on German and French-of-France certificates", () => {
  it("DAkkS on a German/English certificate: the uploaded symbol and its number, both labels", async () => {
    const { html, data, header } = render(job(DAKKS_LAB), {
      layoutVersion: "1.5.0",
      language: "de+en",
    });
    expect(data.accreditationBlock).toMatchObject({
      markImageDataUrl: BODY_MARK,
    });
    expect(header).toContain("D-K-12345-01-00");
    expect(html).toContain(
      'lang="de" data-pdf-layout="certificate" data-bilingual=""',
    );
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl@1.5.0/dakks-mark-de+en.html",
    );
  });

  it("Cofrac on a French-of-France certificate: the scope line in French, as on fr-CA", async () => {
    const { html, data } = render(job(COFRAC_LAB), {
      layoutVersion: "1.5.0",
      language: "fr-FR",
    });
    expect(data.accreditationBlock?.legend).toEqual([
      { text: "Accréditation n° 2-5904" },
      { lang: "fr", text: "Portée disponible sur www.cofrac.fr" },
    ]);
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl@1.5.0/cofrac-marks-fr-FR.html",
    );
  });

  it("an input frozen under 1.4.0 renders what 1.4.0 rendered", () => {
    for (const lab of [COFRAC_LAB, UKAS_LAB, EMA_LAB]) {
      expect(
        render(job(lab), { layoutVersion: "1.5.0", language: "fr-CA" }).html,
      ).toBe(
        render(job(lab), { layoutVersion: "1.4.0", language: "fr-CA" }).html,
      );
    }
  });
});

describe("layout 1.4.0: the marks and legends of each accreditation", () => {
  it("a Cgcre lab with one accreditation and no uploaded mark prints the 1.3.0 bytes", () => {
    const cgcre = job({ accreditations: [accreditation()] });
    expect(render(cgcre, { layoutVersion: "1.4.0" }).html).toBe(
      render(cgcre, { layoutVersion: "1.3.0" }).html,
    );
    expect(render(cgcre, { layoutVersion: "1.4.0" }).header).toBe(
      render(cgcre, { layoutVersion: "1.3.0" }).header,
    );
  });

  it("an input frozen under 1.3.0 ignores the accreditation rows and the sheet", () => {
    const cofrac = job(COFRAC_LAB);
    const legacy = render(cofrac, { layoutVersion: "1.3.0", paper: "Letter" });
    expect(legacy.data.accreditationBlock).toBeUndefined();
    expect(legacy.html).not.toContain(BODY_MARK);
  });

  it("ema: one legend line per accreditation, with the date as year-month-day, on Letter", async () => {
    const { html, data, header } = render(job(EMA_LAB), {
      layoutVersion: "1.4.0",
      language: "es-MX",
      paper: "Letter",
    });
    expect(data.accreditationBlock?.legend.map((line) => line.text)).toEqual([
      "Número de acreditación N° M-245 Fecha de Acreditación 2019-03-14.",
      "Número de acreditación N° T-171 Fecha de Acreditación 2021-08-02.",
    ]);
    expect(html).toContain("size: letter;");
    expect(html).not.toContain("size: A4;");
    expect(header).toContain("M-245 · T-171");
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl@1.4.0/ema-two-accreditations-letter.html",
    );
  });

  it("Cofrac: the uploaded mark, the authorized combined mark and the scope line in French", async () => {
    const { html, data } = render(job(COFRAC_LAB), {
      layoutVersion: "1.4.0",
      language: "fr-CA",
    });
    expect(data.accreditationBlock).toMatchObject({
      markImageDataUrl: BODY_MARK,
      combinedMarkImageDataUrl: COMBINED_MARK,
    });
    expect(data.accreditationBlock?.legend.map((line) => line.text)).toEqual([
      expect.stringContaining("2-5904"),
      "Portée disponible sur www.cofrac.fr",
    ]);
    expect(html).toContain("size: A4;");
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl@1.4.0/cofrac-marks-fr-CA.html",
    );
  });

  it("Cofrac in English prints the scope line in English, never the French one", () => {
    const { data } = render(job(COFRAC_LAB), {
      layoutVersion: "1.4.0",
      language: "en",
    });
    expect(data.accreditationBlock?.legend.map((line) => line.text)).toContain(
      "Scope available on www.cofrac.fr",
    );
    expect(
      data.accreditationBlock?.legend.map((line) => line.text),
    ).not.toContain("Portée disponible sur www.cofrac.fr");
  });

  it("UKAS: the uploaded symbol with its number under it", async () => {
    const { html, data } = render(job(UKAS_LAB), {
      layoutVersion: "1.4.0",
      language: "en",
    });
    expect(data.accreditationBlock?.legend).toEqual([
      { text: "Accreditation No. 0123" },
    ]);
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl@1.4.0/ukas-mark-en.html",
    );
  });

  it("Cgcre with an authorized combined mark keeps the drawn seal and adds the uploaded mark beside it", async () => {
    const { html, data } = render(
      job({
        accreditations: [accreditation({ combinedMarkImage: COMBINED_MARK })],
      }),
      { layoutVersion: "1.4.0" },
    );
    expect(data.accreditationBlock).toMatchObject({
      markImageDataUrl: null,
      combinedMarkImageDataUrl: COMBINED_MARK,
      legend: [],
    });
    expect(html).toContain("CAL 9999");
    await expect(html).toMatchFileSnapshot(
      "./__golden__/pt-BR@1.4.0/cgcre-combined-mark.html",
    );
  });

  it("a certificate issued without the seal prints no mark at all", () => {
    const layout = buildCheckedLayoutData(job(COFRAC_LAB), {
      contentRules: "current",
      accreditationRules: "scope",
      markRules: "body_marks",
      firstIssuance: true,
      accredited: false,
      qrCodeDataUrl: QR,
    });
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    expect(layout.data.accreditationBlock).toBeUndefined();
  });
});
