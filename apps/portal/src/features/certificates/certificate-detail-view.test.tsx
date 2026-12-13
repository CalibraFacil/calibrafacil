// @vitest-environment jsdom

import type { ReactNode } from "react";
import { buildPortalCertificateDetail } from "@calibra-facil/contracts/fixtures";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The detail view is presentational; stub the router <Link> to a plain anchor
// so it renders without a RouterProvider (same approach as
// verification-page.test.tsx).
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    to,
    params,
  }: {
    children?: ReactNode;
    className?: string;
    to?: string;
    params?: { id?: string };
  }) => (
    <a
      className={className}
      href={params?.id && to ? to.replace("$id", params.id) : to}
    >
      {children}
    </a>
  ),
}));

// The PDF preview is lazy and fetches a signed link; a stub names it here.
vi.mock("./certificate-pdf-preview", () => ({
  CertificatePdfPreview: ({ jobId }: { jobId: string }) => (
    <div data-testid="pdf-preview">{jobId}</div>
  ),
}));

// The signature strip fetches the public verdict; keep it inert here.
vi.mock("@/features/verification/queries", () => ({
  useSignatureVerdict: () => ({
    isPending: true,
    isError: false,
    data: undefined,
  }),
}));

import {
  CertificateDetailView,
  type Certificate,
  type CertificateAmendment,
} from "./certificate-detail-view";

function certificate(overrides: Partial<Certificate> = {}): Certificate {
  return {
    id: 10,
    jobId: "CAL-2026-0123",
    status: "APPROVED",
    performedAt: "2026-06-01T12:00:00.000Z",
    approvedAt: "2026-06-02T12:00:00.000Z",
    dueDate: null,
    certificateUrl: "https://r2.example/cert.pdf",
    releaseStatus: "RELEASED",
    certificateStatus: "ISSUED",
    withdrawnAt: null,
    verificationToken: "11111111-2222-3333-4444-555555555555",
    verdict: null,
    methodSnapshot: null,
    results: null,
    assetId: 7,
    assetPublicId: "AST-0007",
    assetName: "Balança analítica",
    assetTag: "BAL-001",
    assetManufacturer: null,
    assetModel: null,
    assetSerialNumber: "SN-123",
    serviceName: "Calibração de massa",
    labName: "Laboratório Exemplo",
    labLogo: null,
    labEmail: null,
    labPhone: null,
    accreditation: { accredited: false, number: null },
    amendment: null,
    onSite: { executedOnSite: false, addressText: null },
    referenceStandards: [],
    ...overrides,
  };
}

function amendmentInfo(
  overrides: Partial<CertificateAmendment> = {},
): CertificateAmendment {
  return {
    isAmendment: false,
    isSuperseded: false,
    amendmentNumber: null,
    amendmentReason: null,
    supersededAt: null,
    supersedes: null,
    supersededBy: null,
    chain: [],
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
});

describe("CertificateDetailView — withdrawn certificate (§7.10)", () => {
  it("REQ-B3-V3 [HIGH RISK]: a withdrawn certificate is flagged first, with the date, and the header pill says Retirado", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          certificateStatus: "WITHDRAWN",
          withdrawnAt: "2026-07-03T12:00:00.000Z",
        })}
      />,
    );

    expect(screen.getByText("Certificado retirado")).toBeTruthy();
    expect(screen.getByText(/Não o utilize como referência/)).toBeTruthy();
    expect(screen.getByText("Retirado")).toBeTruthy();
  });

  it("a withdrawn certificate offers its PDF only as a labelled secondary, with no next calibration or scheduling", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          certificateStatus: "WITHDRAWN",
          withdrawnAt: "2026-07-03T12:00:00.000Z",
          dueDate: "2027-06-01",
        })}
        nextCalibration={{ state: "ready", date: "2027-06-01" }}
      />,
    );

    const download = screen.getByRole("button", {
      name: "Baixar PDF (retirado)",
    });
    // Not the filled primary.
    expect(download.className).not.toContain("bg-primary");
    expect(screen.queryByRole("button", { name: "Baixar PDF" })).toBeNull();
    expect(screen.queryByText("Próxima calibração")).toBeNull();
    expect(screen.queryByText("Agendar próxima calibração")).toBeNull();
  });

  it("an issued certificate leads with the download and shows the INSTRUMENT's next calibration", () => {
    render(
      <CertificateDetailView
        certificate={certificate()}
        nextCalibration={{ state: "ready", date: "2027-12-04" }}
      />,
    );

    expect(screen.getByRole("button", { name: "Baixar PDF" })).toBeDefined();
    expect(screen.getByText("Próxima calibração")).toBeDefined();
    expect(screen.getByText("04/12/2027")).toBeDefined();
    expect(screen.getByText("Agendar próxima calibração")).toBeDefined();
  });

  it("never reads the lab's job deadline (certificate.dueDate) as the next calibration", () => {
    render(
      <CertificateDetailView
        certificate={certificate({ dueDate: "2020-01-01" })}
      />,
    );

    expect(screen.queryByText("Próxima calibração")).toBeNull();
    expect(screen.queryByText("vencido")).toBeNull();
    expect(screen.queryByText("01/01/2020")).toBeNull();
  });

  it("keeps a place for the tile while the instrument loads", () => {
    render(
      <CertificateDetailView
        certificate={certificate()}
        nextCalibration={{ state: "loading" }}
      />,
    );

    expect(screen.getByText("Próxima calibração")).toBeDefined();
  });
});

describe("CertificateDetailView — conformity statement", () => {
  it("never reads 'Aprovado' when the certificate states no conformity", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          verdict: {
            conformity: "UNKNOWN",
            pointsTotal: 0,
            pointsWithin: 0,
            expandedUncertainty: null,
          },
        })}
      />,
    );

    expect(screen.queryByText(/Aprovado/)).toBeNull();
    expect(screen.getByText("Sem declaração de conformidade")).toBeDefined();
    // The result section states it once; no pill reads like a verdict.
    expect(screen.getAllByText("Sem declaração de conformidade")).toHaveLength(
      1,
    );
  });

  it("REQ-B3-V3: an issued certificate, even with an amendment in progress, shows no withdrawal", () => {
    render(<CertificateDetailView certificate={certificate()} />);

    expect(screen.queryByText("Certificado retirado")).toBeNull();
    expect(screen.queryByText("Retirado")).toBeNull();
  });
});

describe("CertificateDetailView — amendment chain (§7.8.8)", () => {
  it("renders no amendment banner for a plain certificate", () => {
    render(<CertificateDetailView certificate={certificate()} />);

    expect(screen.queryByText("Certificado substituído")).toBeNull();
    expect(screen.queryByText(/Retificação/)).toBeNull();
  });

  it("flags a superseded certificate and links the current version", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          status: "SUPERSEDED",
          dueDate: "2027-06-01",
          amendment: amendmentInfo({
            isSuperseded: true,
            amendmentReason: "Erro de digitação no valor de incerteza",
            supersededAt: "2026-07-03T12:00:00.000Z",
            supersededBy: {
              id: 11,
              jobId: "CAL-2026-0456",
              amendmentNumber: 2,
              approvedAt: "2026-07-03T12:00:00.000Z",
            },
          }),
        })}
      />,
    );

    expect(screen.getByText("Certificado substituído")).toBeDefined();
    expect(screen.getByText(/substituído pela retificação nº 2/)).toBeDefined();
    expect(screen.getByText("CAL-2026-0456")).toBeDefined();
    expect(
      screen.getByText(/Erro de digitação no valor de incerteza/),
    ).toBeDefined();
    // The version in force is the primary action; the download steps down
    // and says what it is, and nothing invites scheduling from this one.
    expect(
      screen
        .getByRole("link", { name: /Ver versão vigente/ })
        .getAttribute("href"),
    ).toBe("/certificates/CAL-2026-0456");
    expect(
      screen.getByRole("button", { name: "Baixar PDF (substituído)" }),
    ).toBeDefined();
    expect(screen.queryByText("Agendar próxima calibração")).toBeNull();
    expect(screen.queryByText("Próxima calibração")).toBeNull();
    // Header chip.
    expect(screen.getByText("Substituído")).toBeDefined();
  });

  it("flags supersession even while the replacement is not yet issued", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          status: "SUPERSEDED",
          amendment: amendmentInfo({
            isSuperseded: true,
            supersededAt: "2026-07-03T12:00:00.000Z",
            supersededBy: null,
          }),
        })}
      />,
    );

    expect(screen.getByText("Certificado substituído")).toBeDefined();
    expect(
      screen.getByText(/será disponibilizada no portal assim que concluída/),
    ).toBeDefined();
    expect(screen.queryByText("Ver versão vigente")).toBeNull();
  });

  it("identifies an amendment and references the original it replaces", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          jobId: "CAL-2026-0456",
          amendment: amendmentInfo({
            isAmendment: true,
            amendmentNumber: 1,
            amendmentReason: "Correção da identificação do instrumento",
            supersedes: { id: 9, jobId: "CAL-2026-0123" },
          }),
        })}
      />,
    );

    // Banner title + header chip both carry the amendment number.
    expect(screen.getAllByText("Retificação nº 1").length).toBeGreaterThan(0);
    expect(screen.getByText("CAL-2026-0123")).toBeDefined();
    expect(
      screen.getByText(/Correção da identificação do instrumento/),
    ).toBeDefined();
    expect(screen.getByText("Ver certificado substituído")).toBeDefined();
  });

  it("shows the emission timeline only when the chain has more than 2 members", () => {
    const chain = [
      {
        id: 9,
        jobId: "CAL-2026-0123",
        amendmentNumber: null,
        approvedAt: "2026-05-01T12:00:00.000Z",
        isCurrent: false,
      },
      {
        id: 10,
        jobId: "CAL-2026-0456",
        amendmentNumber: 1,
        approvedAt: "2026-06-02T12:00:00.000Z",
        isCurrent: false,
      },
      {
        id: 11,
        jobId: "CAL-2026-0789",
        amendmentNumber: 2,
        approvedAt: "2026-07-03T12:00:00.000Z",
        isCurrent: true,
      },
    ];

    render(
      <CertificateDetailView
        certificate={certificate({
          jobId: "CAL-2026-0456",
          status: "SUPERSEDED",
          amendment: amendmentInfo({
            isAmendment: true,
            isSuperseded: true,
            amendmentNumber: 1,
            supersedes: { id: 9, jobId: "CAL-2026-0123" },
            supersededBy: {
              id: 11,
              jobId: "CAL-2026-0789",
              amendmentNumber: 2,
              approvedAt: "2026-07-03T12:00:00.000Z",
            },
            chain,
          }),
        })}
      />,
    );

    expect(screen.getByText("Histórico de emissões")).toBeDefined();
    expect(screen.getByText(/Emissão original/)).toBeDefined();
    expect(screen.getByText("Vigente")).toBeDefined();
    expect(screen.getByText(/· este certificado/)).toBeDefined();
  });
});

describe("CertificateDetailView: method name (REQ-TC-3)", () => {
  it("shows the method the API names in methodSnapshot.methodName", () => {
    // The frozen snapshot carries `methodName`, not `name`.
    render(
      <CertificateDetailView
        certificate={buildPortalCertificateDetail({
          methodSnapshot: { methodName: "Erro de indicação", methodVersion: 3 },
        })}
      />,
    );

    expect(screen.getByText("Erro de indicação")).toBeDefined();
  });
});

describe("CertificateDetailView — the document in the rail", () => {
  it("loads the PDF preview on demand and offers the verification link", async () => {
    render(<CertificateDetailView certificate={certificate()} />);

    expect(await screen.findByTestId("pdf-preview")).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: /Copiar link de verificação do certificado/,
      }),
    ).toBeDefined();
  });

  it("shows no preview while the PDF is not released", () => {
    render(
      <CertificateDetailView
        certificate={certificate({
          certificateUrl: null,
          releaseStatus: "PAYMENT_PENDING",
        })}
      />,
    );

    expect(screen.queryByTestId("pdf-preview")).toBeNull();
    expect(
      screen.getByText(/O PDF é liberado depois da confirmação do pagamento/),
    ).toBeDefined();
  });
});

describe("CertificateDetailView: the accrediting body (#416)", () => {
  it("a Cgcre certificate keeps the seal and the RBC line", () => {
    const { container } = render(
      <CertificateDetailView
        certificate={certificate({
          accreditation: {
            accredited: true,
            number: "0123",
            bodyCode: "cgcre",
            bodyName: "Cgcre",
          },
        })}
      />,
    );

    expect(screen.getByText("RBC · 0123")).toBeTruthy();
    expect(container.querySelector(".accreditation-seal svg")).not.toBeNull();
  });

  it("[HIGH RISK] an A2LA certificate shows A2LA and 7486.01 as stored, and no seal artwork", () => {
    const { container } = render(
      <CertificateDetailView
        certificate={certificate({
          accreditation: {
            accredited: true,
            number: "7486.01",
            bodyCode: "a2la",
            bodyName: "A2LA",
          },
        })}
      />,
    );

    expect(screen.getByText("A2LA · 7486.01")).toBeTruthy();
    expect(screen.queryByText(/RBC/)).toBeNull();
    expect(container.querySelector(".accreditation-seal")).toBeNull();
  });
});
