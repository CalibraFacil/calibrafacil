// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
  }: {
    children?: ReactNode;
    className?: string;
  }) => <a className={className}>{children}</a>,
}));

import { VerificationPage } from "./verification-page";

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    valid: true,
    certificateStatus: "ISSUED",
    withdrawnAt: null,
    jobId: "CAL-2026-0001",
    status: "APPROVED",
    hasDocument: true,
    lab: "Laboratório Exemplo",
    accreditation: { accredited: false, number: null },
    customer: "Cliente Exemplo",
    asset: { name: "Balança X", tag: "BAL-001" },
    service: "Calibração de massa",
    performedAt: "2026-05-02T12:00:00.000Z",
    approvedAt: "2026-05-03T12:00:00.000Z",
    digitalSignature: {
      signed: true,
      signedAt: "2026-05-03T12:00:00.000Z",
      signerName: "Maria Souza",
      signerIdentifier: {
        scheme: "BR_CPF",
        value: "***.456.789-**",
        country: "BR",
      },
      certificateSerial: "0A1B2C",
      pdfHash: "abc123",
      ltvEnabled: true,
    },
    isSuperseded: false,
    isAmendment: false,
    amendmentNumber: null,
    amendmentReason: null,
    supersededAt: null,
    supersededBy: null,
    supersedes: null,
    ...overrides,
  };
}

function signaturePayload(overrides: Record<string, unknown> = {}) {
  return {
    signed: true,
    source: "issue",
    computedAt: "2026-05-03T12:00:00.000Z",
    verdict: {
      hashMatch: true,
      signatureCryptographicallyValid: true,
      chainValid: true,
      signerChainsToIcpRoot: true,
      certNotExpiredAtCheckDate: true,
      signaturePresent: true,
      signer: {
        commonName: "Maria Souza",
        identifier: {
          scheme: "BR_CPF",
          value: "***.456.789-**",
          country: "BR",
        },
        certificateSerial: "0A1B2C",
      },
      overall: "VALID",
      details: [],
    },
    ...overrides,
  };
}

function matchPayload(match = true) {
  return {
    match,
    expectedSha256: "abc123",
    uploadedSha256: match ? "abc123" : "def456",
    uploadedVerdict: signaturePayload().verdict,
  };
}

function stubFetch(
  verification: unknown,
  signature: unknown = signaturePayload(),
  match: unknown = matchPayload(),
) {
  vi.mocked(fetch).mockImplementation((input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : String(input);
    if (url.endsWith("/signature"))
      return Promise.resolve(jsonResponse(signature));
    if (url.endsWith("/match")) return Promise.resolve(jsonResponse(match));
    return Promise.resolve(jsonResponse(verification));
  });
}

function renderPage(token = "11111111-1111-1111-1111-111111111111") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <VerificationPage token={token} />
    </QueryClientProvider>,
  );
}

describe("VerificationPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders an authentic signed certificate with a VALID integrity verdict", async () => {
    stubFetch(validPayload());

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado autêntico" }),
    ).toBeTruthy();
    expect(screen.getByText("CAL-2026-0001")).toBeTruthy();
    expect(screen.getByText("Balança X")).toBeTruthy();
    expect(screen.getByText("Maria Souza")).toBeTruthy();
    expect(screen.getByText("CPF/CNPJ")).toBeTruthy();
    expect(screen.getByText("***.456.789-**")).toBeTruthy();
    expect(
      screen.getByText("Assinatura digital com certificado A1 (PAdES/PKCS#7)."),
    ).toBeTruthy();
    expect(
      await screen.findByText("Assinatura íntegra e confiável"),
    ).toBeTruthy();
  });

  it("#416: a Cgcre certificate shows the seal and the CAL number", async () => {
    stubFetch(
      validPayload({
        accreditation: {
          accredited: true,
          number: "0123",
          bodyCode: "cgcre",
          bodyName: "Cgcre",
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByText(
        "Emitido sob o escopo acreditado do laboratório (CAL 0123).",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("Calibração acreditada NBR ISO/IEC 17025"),
    ).toBeTruthy();
    expect(screen.getByRole("img", { name: /CAL 0123/ })).toBeTruthy();
  });

  it("#416 [HIGH RISK]: an A2LA certificate shows the body and 7486.01 as stored, with no seal artwork and no ABNT NBR", async () => {
    stubFetch(
      validPayload({
        accreditation: {
          accredited: true,
          number: "7486.01",
          bodyCode: "a2la",
          bodyName: "A2LA",
        },
      }),
    );

    const { container } = renderPage();

    expect(
      await screen.findByText(
        "Emitido sob o escopo acreditado do laboratório (A2LA 7486.01).",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("Calibração acreditada ISO/IEC 17025"),
    ).toBeTruthy();
    expect(screen.queryByText(/NBR/)).toBeNull();
    expect(screen.queryByText(/CAL 748601/)).toBeNull();
    expect(container.querySelector(".accreditation-seal")).toBeNull();
    expect(
      container.querySelector('[data-accreditation-mark="text"]')?.textContent,
    ).toContain("7486.01");
  });

  it("names the language the certificate was issued in, in that language", async () => {
    stubFetch(validPayload({ certificateLanguage: "fr-CA" }));
    renderPage();
    expect(await screen.findByText("Français (Canada)")).toBeTruthy();
    expect(screen.getByText("Idioma do certificado")).toBeTruthy();
  });

  it("an older server that sends no language reads as pt-BR", async () => {
    stubFetch(validPayload());
    renderPage();
    expect(await screen.findByText("Português (Brasil)")).toBeTruthy();
  });

  it("flags an altered document in the integrity verdict", async () => {
    stubFetch(
      validPayload(),
      signaturePayload({
        verdict: {
          hashMatch: false,
          signatureCryptographicallyValid: true,
          chainValid: true,
          signerChainsToIcpRoot: true,
          certNotExpiredAtCheckDate: true,
          signaturePresent: true,
          signer: {
            commonName: "Maria Souza",
            identifier: null,
            certificateSerial: null,
          },
          overall: "ALTERED",
          details: ["O conteúdo do PDF não corresponde ao registro."],
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Documento alterado" }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("a revoked signer's certificate is not called authentic either", async () => {
    const base = signaturePayload().verdict;
    stubFetch(
      validPayload(),
      signaturePayload({ verdict: { ...base, overall: "REVOKED" } }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Certificado do assinante revogado",
      }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("stays neutral ('Registro encontrado') until the signature verdict arrives", async () => {
    vi.mocked(fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : String(input);
      if (url.endsWith("/signature")) return new Promise<Response>(() => {});
      return Promise.resolve(jsonResponse(validPayload()));
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Registro encontrado" }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("does not claim authenticity when the signature check fails to answer", async () => {
    vi.mocked(fetch).mockImplementation((input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : String(input);
      if (url.endsWith("/signature"))
        return Promise.resolve(new Response("nope", { status: 500 }));
      return Promise.resolve(jsonResponse(validPayload()));
    });

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Autenticidade não confirmada",
      }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("says an unsigned certificate was issued without a signing certificate, not that it came from outside the cloud", async () => {
    stubFetch(validPayload({ digitalSignature: { signed: false } }));

    renderPage();

    expect(
      await screen.findByText(
        "Este certificado foi emitido sem assinatura digital: o laboratório não tinha um certificado de assinatura digital configurado.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/nuvem/)).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Registro encontrado" }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("flags a superseded certificate and links to the current version", async () => {
    stubFetch(
      validPayload({
        status: "SUPERSEDED",
        isSuperseded: true,
        supersededAt: "2026-06-01T12:00:00.000Z",
        supersededBy: {
          id: 2,
          jobId: "CAL-2026-0002",
          verificationToken: "22222222-2222-2222-2222-222222222222",
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado substituído" }),
    ).toBeTruthy();
    expect(screen.getByText("Ver versão vigente: CAL-2026-0002")).toBeTruthy();
  });

  it("REQ-B3-V1: an original whose amendment is still in progress reads as a valid, authentic certificate", async () => {
    stubFetch(
      validPayload({ certificateStatus: "ISSUED", isSuperseded: false }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado autêntico" }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado substituído")).toBeNull();
    expect(screen.queryByText("Certificado retirado")).toBeNull();
  });

  it("REQ-B3-V2 [HIGH RISK]: a withdrawn certificate says so, with the date, and is not presented as authentic and current", async () => {
    stubFetch(
      validPayload({
        valid: false,
        certificateStatus: "WITHDRAWN",
        withdrawnAt: "2026-07-01T12:00:00.000Z",
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado retirado" }),
    ).toBeTruthy();
    expect(
      screen.getByText(/foi retirado pelo laboratório emissor/),
    ).toBeTruthy();
    expect(screen.getByText(/Não o utilize como referência/)).toBeTruthy();
    expect(screen.queryByText("Certificado autêntico")).toBeNull();
  });

  it("the original PDF is the primary action only for a certificate in force", async () => {
    stubFetch(validPayload());
    renderPage();

    const inForce = await screen.findByRole("button", {
      name: "Baixar PDF original",
    });
    expect(inForce.className).toContain("bg-primary");
    cleanup();

    stubFetch(
      validPayload({
        valid: false,
        certificateStatus: "WITHDRAWN",
        withdrawnAt: "2026-07-01T12:00:00.000Z",
      }),
    );
    renderPage();

    const withdrawn = await screen.findByRole("button", {
      name: "Baixar PDF original (retirado)",
    });
    expect(withdrawn.className).not.toContain("bg-primary");
    expect(
      screen.queryByRole("button", { name: "Baixar PDF original" }),
    ).toBeNull();
    cleanup();

    stubFetch(
      validPayload({
        status: "SUPERSEDED",
        isSuperseded: true,
        supersededAt: "2026-06-01T12:00:00.000Z",
        supersededBy: {
          id: 2,
          jobId: "CAL-2026-0002",
          verificationToken: "22222222-2222-2222-2222-222222222222",
        },
      }),
    );
    renderPage();

    expect(
      await screen.findByRole("button", {
        name: "Baixar PDF original (substituído)",
      }),
    ).toBeTruthy();
  });

  it("shows the time-stamp and revocation instants as dates, not raw ISO strings", async () => {
    const base = signaturePayload().verdict;
    stubFetch(
      validPayload(),
      signaturePayload({
        verdict: {
          ...base,
          timestampPresent: true,
          timestamp: {
            time: "2026-08-14T13:42:00.000Z",
            tsaCommonName: "ACT Teste",
          },
          revocationChecked: true,
          certificateRevoked: false,
          revocationTime: null,
        },
      }),
    );

    renderPage();

    expect(await screen.findByText("Carimbo do tempo")).toBeTruthy();
    expect(screen.queryByText(/2026-08-14T/)).toBeNull();
    expect(screen.getByText(/14\/08\/2026/)).toBeTruthy();
  });

  it("a signed record whose verdict says UNSIGNED is not called a plain found record", async () => {
    const base = signaturePayload().verdict;
    stubFetch(
      validPayload(),
      signaturePayload({ verdict: { ...base, overall: "UNSIGNED" } }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Autenticidade não confirmada",
      }),
    ).toBeTruthy();
    expect(screen.getByText(/não traz a assinatura registrada/)).toBeTruthy();
    expect(
      screen.getByText("Arquivo sem a assinatura registrada"),
    ).toBeTruthy();
    expect(screen.queryByText("Sem assinatura digital")).toBeNull();
    expect(screen.queryByText("Registro encontrado")).toBeNull();
  });

  it("REQ-B3-V2: a superseded certificate that was also withdrawn leads with the withdrawal and still links to its replacement", async () => {
    stubFetch(
      validPayload({
        valid: false,
        status: "SUPERSEDED",
        certificateStatus: "WITHDRAWN",
        withdrawnAt: "2026-07-01T12:00:00.000Z",
        isSuperseded: true,
        supersededAt: "2026-06-01T12:00:00.000Z",
        supersededBy: {
          id: 2,
          jobId: "CAL-2026-0002",
          verificationToken: "22222222-2222-2222-2222-222222222222",
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado retirado" }),
    ).toBeTruthy();
    expect(screen.getByText("Ver versão vigente: CAL-2026-0002")).toBeTruthy();
  });

  it("confirms an uploaded file that matches the record", async () => {
    stubFetch(validPayload());

    const { container } = renderPage();
    await screen.findByRole("heading", { name: "Certificado autêntico" });

    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) {
      throw new Error("file input not found");
    }
    const file = new File([new Uint8Array([1, 2, 3])], "cert.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByText("Confere")).toBeTruthy();
  });

  it("renders a clear not-found state for an unknown token", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(
        { error: "Certificado nao encontrado", code: "certificate_not_found" },
        {
          status: 404,
        },
      ),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Certificado inválido" }),
    ).toBeTruthy();
  });

  it("does not call the certificate invalid when the body breaks the contract", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ valid: true, jobId: 42, somethingNew: "x" }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Não foi possível verificar agora",
      }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado inválido")).toBeNull();
  });

  it("does not call the certificate invalid when the service fails", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ error: "internal" }, { status: 500 }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Não foi possível verificar agora",
      }),
    ).toBeTruthy();
    expect(screen.queryByText("Certificado inválido")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Tentar novamente" }),
    ).toBeTruthy();
  });

  it("does not call the certificate invalid on a network failure", async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Não foi possível verificar agora",
      }),
    ).toBeTruthy();
  });

  it("says in plain words that an EU certificate was sealed at B-LT, and names the EU list, not ICP-Brasil", async () => {
    stubFetch(
      validPayload({
        digitalSignature: {
          signed: true,
          signedAt: "2026-05-03T12:00:00.000Z",
          signerName: "Laboratoire Exemple",
          signerIdentifier: {
            scheme: "EU_VAT",
            value: "FR12345678901",
            country: "FR",
          },
          certificateSerial: "0A1B2C",
          pdfHash: "abc123",
          ltvEnabled: true,
        },
        signing: {
          profile: "eu_seal_qualified_certificate",
          level: "B-LT",
          releasedBy: null,
          electronicSignature: null,
        },
      }),
      signaturePayload({
        profile: "eu_seal_qualified_certificate",
        verdict: {
          ...signaturePayload().verdict,
          validationDataEmbedded: true,
        },
      }),
    );

    renderPage();

    expect((await screen.findByTestId("signing-method")).textContent).toMatch(
      /selo eletrônico avançado com certificado qualificado \(UE\).*PAdES B-LT/,
    );
    expect(await screen.findByText("Lista de confiança da UE")).toBeTruthy();
    expect(screen.getByText("Dados de validação")).toBeTruthy();
    expect(screen.queryByText("Cadeia ICP-Brasil")).toBeNull();
    expect(screen.queryByText("CPF/CNPJ")).toBeNull();
    expect(screen.queryByText("FR12345678901")).toBeNull();
  });

  it("names the UK trusted list when a UK laboratory's seal was found there", async () => {
    stubFetch(
      validPayload({
        digitalSignature: {
          signed: true,
          signedAt: "2026-05-03T12:00:00.000Z",
          signerName: "Example Calibration Ltd",
          signerIdentifier: null,
          certificateSerial: "0A1B2C",
          pdfHash: "abc123",
          ltvEnabled: true,
        },
        signing: {
          profile: "eu_seal_qualified_certificate",
          level: "B-LT",
          releasedBy: null,
          electronicSignature: null,
        },
      }),
      signaturePayload({
        profile: "eu_seal_qualified_certificate",
        verdict: {
          ...signaturePayload().verdict,
          trustList: {
            list: "uk",
            territory: "GB",
            tspName: "Fixture UK QTSP",
            serviceName: "UK qualified seals",
          },
        },
      }),
    );

    renderPage();

    expect(
      await screen.findByText("Lista de confiança do Reino Unido"),
    ).toBeTruthy();
    expect(screen.getByText("Fixture UK QTSP (GB)")).toBeTruthy();
    expect(screen.queryByText("Lista de confiança da UE")).toBeNull();
  });

  it("names the person and function that released a certificate without a signature", async () => {
    stubFetch(
      validPayload({
        digitalSignature: { signed: false },
        signing: {
          profile: "named_release",
          level: null,
          releasedBy: { name: "Dr. Hanna Weber", role: "Laborleiterin" },
          electronicSignature: null,
        },
      }),
    );

    renderPage();

    const method = await screen.findByTestId("signing-method");
    expect(method.textContent).toMatch(
      /Liberado por Dr\. Hanna Weber \(Laborleiterin\), sem assinatura digital/,
    );
  });

  it("shows who signed electronically and when, for an ESIGN record", async () => {
    stubFetch(
      validPayload({
        digitalSignature: { signed: false },
        signing: {
          profile: "esign_simple",
          level: null,
          releasedBy: null,
          electronicSignature: {
            signerName: "Jane Doe",
            signedAt: "2026-05-03T12:00:00.000Z",
          },
        },
      }),
    );

    renderPage();

    const method = await screen.findByTestId("signing-method");
    expect(method.textContent).toMatch(/Assinado eletronicamente por Jane Doe/);
    expect(method.textContent).toMatch(/declaração de intenção/);
  });
});
