// @vitest-environment jsdom

import type { ReactNode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The page's only router dependency is <Link>. Stub it to a plain anchor so
// the component renders without a RouterProvider; the href is the route with
// its params and hash, so a test can check where a link goes.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    to,
    params,
    hash,
    "aria-label": ariaLabel,
  }: {
    children?: ReactNode;
    className?: string;
    to?: string;
    params?: Record<string, string>;
    hash?: string;
    "aria-label"?: string;
  }) => {
    const path = Object.entries(params ?? {}).reduce(
      (route, [name, value]) => route.replace(`$${name}`, value),
      to ?? "",
    );
    return (
      <a
        className={className}
        aria-label={ariaLabel}
        href={`${path}${hash ? `#${hash}` : ""}`}
      >
        {children}
      </a>
    );
  },
}));

import { AssetDetailPage } from "./asset-detail-page";
import type { AssetDetail, IntervalInsight } from "./types";

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function assetPayload(overrides: Partial<AssetDetail> = {}): AssetDetail {
  return {
    id: 11,
    publicId: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    customerId: 3,
    customerName: "Indústria de Alimentos Modelo Ltda.",
    assetTypeId: 2,
    assetTypeName: "Balança Digital",
    assetTypeSlug: "balanca-digital",
    name: "Balança semianalítica da expedição",
    manufacturer: "Shimadzu",
    model: "BL-3200H",
    serialNumber: "SHM-88213",
    tag: "BAL-002",
    status: "ACTIVE",
    specifications: null,
    lastCalibrationDate: "2026-05-11T12:00:00.000Z",
    nextCalibrationDate: "2027-05-11T12:00:00.000Z",
    calibrationIntervalMonths: 12,
    intervalSetBy: "customer_confirmed",
    metrologyRegime: "INDUSTRIAL",
    regulatedInterval: null,
    nextLegalVerificationDate: null,
    inLab: false,
    comments: null,
    createdAt: "2026-07-11T12:00:00.000Z",
    updatedAt: "2026-07-11T12:00:00.000Z",
    certificates: [
      {
        id: 1,
        jobId: "CAL-2026-9006",
        certificateName: null,
        status: "APPROVED",
        performedAt: "2026-05-11T12:00:00.000Z",
        approvedAt: "2026-05-12T12:00:00.000Z",
        certificateUrl: null,
        verificationToken: "tok",
        serviceName: "Calibração de Balança Analítica até 220 g",
        labName: "CalibraFácil",
      },
    ],
    certificateCount: 6,
    ...overrides,
  };
}

function driftingInsight(): IntervalInsight {
  return {
    classification: "DRIFTING",
    reliability: 1,
    coverage: 1,
    recommendation: {
      action: "shorten",
      method: "ilac-g24-m2",
      proposedIntervalMonths: 2,
      reliabilityBound: 0.95,
    },
    series: [],
    engineVersion: "0.3.0",
    fingerprint: "abc",
  };
}

type StubOptions = {
  requests?: Array<Record<string, unknown>>;
  requestDetails?: Record<string, Record<string, unknown>>;
  ootNotices?: Array<Record<string, unknown>>;
};

const emptyPage = { page: 1, limit: 20, total: 0, totalPages: 0 };

/** Route the mocked fetch by URL path. */
function stubFetch(
  asset: AssetDetail,
  insight: IntervalInsight,
  options: StubOptions = {},
) {
  vi.mocked(fetch).mockImplementation((input: RequestInfo | URL) => {
    const url = new URL(
      typeof input === "string" ? input : String(input),
      "http://portal.test",
    );
    const path = url.pathname;
    if (path.endsWith("/interval-insight")) {
      return Promise.resolve(jsonResponse(insight));
    }
    if (path.endsWith("/drift-series")) {
      return Promise.resolve(
        jsonResponse({
          coverage: { cyclesWithMargins: 2, totalCycles: 6 },
          attribution:
            "Margens conforme os resultados “como recebido” do certificado.",
          cycles: [],
          points: [],
        }),
      );
    }
    if (path.endsWith("/oot-events")) {
      return Promise.resolve(jsonResponse({ data: [] }));
    }
    if (path.endsWith("/oot-notifications")) {
      const data = options.ootNotices ?? [];
      return Promise.resolve(
        jsonResponse({
          data,
          counts: {
            total: data.length,
            pending: data.filter((notice) => notice.status === "SENT").length,
          },
        }),
      );
    }
    if (path.endsWith("/api/portal/requests")) {
      const data = options.requests ?? [];
      return Promise.resolve(
        jsonResponse({
          data,
          pagination: { ...emptyPage, total: data.length, totalPages: 1 },
        }),
      );
    }
    const requestMatch = /\/api\/portal\/requests\/(\d+)$/.exec(path);
    if (requestMatch?.[1]) {
      const detail = options.requestDetails?.[requestMatch[1]];
      return Promise.resolve(
        detail
          ? jsonResponse(detail)
          : jsonResponse({ error: "not found" }, { status: 404 }),
      );
    }
    if (path.endsWith("/api/portal/service-orders")) {
      return Promise.resolve(jsonResponse({ data: [], pagination: emptyPage }));
    }
    if (path.includes("/api/portal/certificates/")) {
      return Promise.resolve(
        jsonResponse({ error: "not found" }, { status: 404 }),
      );
    }
    return Promise.resolve(jsonResponse({ data: asset }));
  });
}

function renderPage(tab?: "interval" | "drift") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AssetDetailPage assetId="11" tab={tab} />
    </QueryClientProvider>,
  );
}

const sentRequest = {
  id: 41,
  status: "PENDING",
  observations: null,
  requestedDueDate: null,
  submittedAt: "2026-11-20T12:00:00.000Z",
  reviewedAt: null,
  approvedAt: null,
  convertedAt: null,
  customerName: "Indústria de Alimentos Modelo Ltda.",
  itemCount: 1,
};

function requestDetail(assetId: number) {
  return {
    ...sentRequest,
    deliveryMethod: "dropoff",
    invoiceRemittanceNumber: null,
    invoiceRemittanceKey: null,
    invoiceRemittanceIssuedAt: null,
    carrierName: null,
    onsiteAddress: null,
    preferredVisitDate: null,
    visit: null,
    rejectedAt: null,
    rejectionReason: null,
    items: [
      {
        id: 1,
        assetId,
        assetName: "Balança",
        assetTag: "BAL-002",
        assetSerialNumber: "SHM-88213",
        assetManufacturer: null,
        assetModel: null,
        assetTypeName: null,
        convertedJobId: null,
        convertedJobCode: null,
        convertedJobStatus: null,
        convertedServiceName: null,
      },
    ],
  };
}

describe("AssetDetailPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("heads the page with the name, the tag and one status, and lists the certificate in the timeline", async () => {
    stubFetch(assetPayload(), driftingInsight());

    renderPage();

    expect(
      await screen.findByText("Balança semianalítica da expedição"),
    ).toBeTruthy();
    expect(screen.getByText("BAL-002")).toBeTruthy();
    const timeline = await screen.findByRole("list", {
      name: "Linha do tempo do instrumento",
    });
    expect(within(timeline).getByText("CAL-2026-9006")).toBeTruthy();
    expect(within(timeline).getByText(/Certificado emitido/)).toBeTruthy();
    // Each event names who acted.
    expect(within(timeline).getByText("Laboratório")).toBeTruthy();
    // The certificate offers its verification link in the row.
    expect(
      within(timeline).getByRole("button", {
        name: /Copiar link de verificação do certificado CAL-2026-9006/,
      }),
    ).toBeTruthy();
  });

  it("names the customer as the owner of a request that holds this instrument, and skips requests for other instruments", async () => {
    stubFetch(assetPayload(), driftingInsight(), {
      requests: [sentRequest, { ...sentRequest, id: 42 }],
      requestDetails: { "41": requestDetail(11), "42": requestDetail(99) },
    });

    renderPage();

    const timeline = await screen.findByRole("list", {
      name: "Linha do tempo do instrumento",
    });
    expect(
      await within(timeline).findByText(/Solicitação de calibração enviada/),
    ).toBeTruthy();
    expect(within(timeline).getByText("#41")).toBeTruthy();
    expect(within(timeline).queryByText("#42")).toBeNull();
    expect(within(timeline).getByText("Você")).toBeTruthy();
  });

  it("offers 'Solicitar calibração' as the next action of an instrument that waits on nobody", async () => {
    stubFetch(assetPayload(), driftingInsight());

    renderPage();

    expect(await screen.findByText("Nada pendente com você")).toBeTruthy();
    expect(screen.getByText("Solicitar calibração")).toBeTruthy();
  });

  it("puts a pending out-of-tolerance notice first, linking to that notice instead of confirming it", async () => {
    stubFetch(assetPayload(), driftingInsight(), {
      ootNotices: [
        {
          id: "tok-1",
          ncNumber: "NC-2026-0007",
          certificateNumber: "CAL-2026-9006",
          affectedScope: "Medições de 01/09 a 03/12/2026",
          status: "SENT",
          sentAt: "2026-12-03T12:00:00.000Z",
          acknowledgedAt: null,
          acknowledgedVia: null,
          createdAt: "2026-12-03T12:00:00.000Z",
          assetName: "Balança semianalítica da expedição",
          assetTag: "BAL-002",
          unitName: null,
        },
      ],
    });

    renderPage();

    expect(
      await screen.findByText("Aviso de fora de tolerância para confirmar"),
    ).toBeTruthy();
    // The card states what the notice covers before the customer opens it.
    expect(
      screen.getByText(
        /aviso NC-2026-0007, certificado CAL-2026-9006\)\. Escopo afetado: Medições de 01\/09 a 03\/12\/2026\./,
      ),
    ).toBeTruthy();
    // The acknowledgement lives only on Fora de tolerância: the rail links to
    // that notice's card and has no confirm button of its own.
    const link = screen.getByRole("link", { name: /Ler o aviso/ });
    // Never the acknowledgement token (`id`): a copied address must not carry it.
    expect(link.getAttribute("href")).toBe(
      "/out-of-tolerance#aviso-NC-2026-0007-CAL-2026-9006",
    );
    expect(link.getAttribute("href")).not.toContain("tok-1");
    expect(
      screen.queryByRole("button", { name: /Confirmar (ciência|recebimento)/ }),
    ).toBeNull();
    // Nothing is acknowledged by rendering.
    const posts = vi
      .mocked(fetch)
      .mock.calls.filter(
        (call) => typeof call[1] === "object" && call[1]?.method === "POST",
      );
    expect(posts.length).toBe(0);
  });

  it("flags a drift in the rail, linking to the Deriva view", async () => {
    stubFetch(assetPayload(), driftingInsight());

    renderPage();

    expect(
      await screen.findByText(/Deriva detectada no histórico/),
    ).toBeTruthy();
    expect(screen.getByText("Ver análise")).toBeTruthy();
  });

  it("does not flag a drift for a stable instrument", async () => {
    stubFetch(assetPayload(), {
      ...driftingInsight(),
      classification: "STABLE",
      recommendation: {
        action: "keep",
        method: "ilac-g24-m2",
        proposedIntervalMonths: 12,
        reliabilityBound: 0.95,
      },
    });

    renderPage();

    expect(
      await screen.findByText("Balança semianalítica da expedição"),
    ).toBeTruthy();
    expect(screen.queryByText(/Deriva detectada no histórico/)).toBeNull();
  });

  it("Periodicidade: asks for confirmation with the current → proposed delta before applying the suggestion", async () => {
    stubFetch(assetPayload(), driftingInsight());

    renderPage("interval");

    const applyButton = await screen.findByRole("button", {
      name: /Aplicar sugestão/,
    });
    fireEvent.click(applyButton);

    expect(
      await screen.findByText("Aplicar a sugestão do motor?"),
    ).toBeTruthy();
    expect(screen.getAllByText("12 meses").length).toBeGreaterThan(0);
    expect(screen.getByText("2 meses")).toBeTruthy();
    // Nothing was written yet — confirmation only.
    const putCalls = vi
      .mocked(fetch)
      .mock.calls.filter(
        (call) => typeof call[1] === "object" && call[1]?.method === "PUT",
      );
    expect(putCalls.length).toBe(0);
  });

  it("an instrument in the lab without history says the certificate will appear, not to request a calibration", async () => {
    stubFetch(
      assetPayload({ inLab: true, certificates: [], certificateCount: 0 }),
      driftingInsight(),
    );

    renderPage();

    expect(
      await screen.findByText(
        /O certificado aparece aqui quando a calibração for aprovada/,
      ),
    ).toBeTruthy();
    expect(
      screen.queryByText(/Solicite uma calibração para enviar/),
    ).toBeNull();
  });

  it("an instrument at the customer without history still invites a request", async () => {
    stubFetch(
      assetPayload({ inLab: false, certificates: [], certificateCount: 0 }),
      driftingInsight(),
    );

    renderPage();

    expect(
      await screen.findByText(/Solicite uma calibração para enviar/),
    ).toBeTruthy();
  });
});
