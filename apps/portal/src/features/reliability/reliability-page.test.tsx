// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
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

import { ReliabilityView } from "./reliability-page";

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function rateFields(overrides: Record<string, unknown> = {}) {
  return {
    jobs: 12,
    known: 9,
    conforming: 7,
    nonConforming: 2,
    unknown: 3,
    ootRatePct: 22.2,
    coveragePct: 75,
    ...overrides,
  };
}

function analyticsPayload(overrides: Record<string, unknown> = {}) {
  return {
    mode: "single",
    period: {
      from: "2024-07-01T00:00:00.000Z",
      to: "2026-07-01T00:00:00.000Z",
      bucket: "quarter",
    },
    totals: rateFields(),
    legalExcluded: 2,
    trend: [
      {
        bucket: "2026-T1",
        ...rateFields({ jobs: 6, known: 5, ootRatePct: 20 }),
      },
      {
        bucket: "2026-T2",
        ...rateFields({ jobs: 6, known: 4, ootRatePct: 25 }),
      },
    ],
    byAssetType: [
      {
        assetTypeId: 1,
        assetTypeName: "Manômetro",
        assetTypeSlug: "manometro",
        ...rateFields(),
      },
    ],
    worstOffenders: [
      {
        assetId: 10,
        assetPublicId: "pub-asset-10",
        tag: "MAN-001",
        name: "Manômetro linha 2",
        assetTypeName: "Manômetro",
        assetTypeSlug: "manometro",
        jobs: 4,
        known: 4,
        nonConforming: 2,
        failureRatePct: 50,
        lastNonConformingAt: "2026-05-01T12:00:00.000Z",
      },
    ],
    attribution:
      "Pareceres de conformidade conforme a regra de decisão aplicada pelo laboratório em cada certificado; o portal reproduz os pareceres sem reavaliação.",
    ...overrides,
  };
}

function stubFetch(analytics: unknown) {
  vi.mocked(fetch).mockImplementation((input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : String(input);
    if (url.includes("/api/portal/units")) {
      return Promise.resolve(
        jsonResponse({ mode: "single", units: [{ id: 1, name: "Matriz" }] }),
      );
    }
    return Promise.resolve(jsonResponse(analytics));
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReliabilityView />
    </QueryClientProvider>,
  );
}

describe("ReliabilityView", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders the fleet totals and the coverage honesty line", async () => {
    stubFetch(analyticsPayload());

    renderPage();

    expect((await screen.findAllByText("22,2%")).length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        /3 de 12 calibrações sem parecer “como recebido” no período\./,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /2 calibrações de instrumentos em regime legal \(Inmetro\) não entram nos indicadores\./,
      ),
    ).toBeTruthy();
    expect(screen.getByText("MAN-001")).toBeTruthy();
    expect(
      screen.getByText(/o portal reproduz os pareceres sem reavaliação/),
    ).toBeTruthy();
  });

  it("shows honest empty states when there is no as-found signal in the data", async () => {
    stubFetch(
      analyticsPayload({
        totals: rateFields({
          jobs: 0,
          known: 0,
          conforming: 0,
          nonConforming: 0,
          unknown: 0,
          ootRatePct: null,
          coveragePct: null,
        }),
        legalExcluded: 0,
        trend: [
          {
            bucket: "2026-T1",
            ...rateFields({
              jobs: 0,
              known: 0,
              conforming: 0,
              nonConforming: 0,
              unknown: 0,
              ootRatePct: null,
              coveragePct: null,
            }),
          },
        ],
        byAssetType: [],
        worstOffenders: [],
      }),
    );

    renderPage();

    expect(
      await screen.findByText(
        /Nenhuma calibração com parecer “como recebido” no período/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/Sem dados com parecer “como recebido” no período/),
    ).toBeTruthy();
    expect(screen.queryByText(/Nenhuma reprovação/)).toBeNull();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText(
        /0 de 0 calibrações sem parecer “como recebido” no período\./,
      ),
    ).toBeTruthy();
  });

  it("never reads a 0% rate or 'Nenhuma reprovação' when no cycle has a verdict, even if the API says 0", async () => {
    stubFetch(
      analyticsPayload({
        totals: rateFields({
          jobs: 4,
          known: 0,
          conforming: 0,
          nonConforming: 0,
          unknown: 4,
          ootRatePct: 0,
          coveragePct: 0,
        }),
        byAssetType: [
          {
            assetTypeId: 1,
            assetTypeName: "Manômetro",
            assetTypeSlug: "manometro",
            ...rateFields({
              jobs: 4,
              known: 0,
              conforming: 0,
              nonConforming: 0,
              unknown: 4,
              ootRatePct: 0,
              coveragePct: 0,
            }),
          },
        ],
        worstOffenders: [],
      }),
    );

    renderPage();

    expect(
      await screen.findByText("sem dados com parecer “como recebido”"),
    ).toBeTruthy();
    expect(screen.queryByText(/Nenhuma reprovação/)).toBeNull();
    const row = screen.getByText("Manômetro").closest("tr");
    expect(row?.textContent).not.toMatch(/0%|0,0/);
  });

  it("still says 'Nenhuma reprovação' when there are verdicts and none failed", async () => {
    stubFetch(
      analyticsPayload({
        totals: rateFields({ known: 9, nonConforming: 0, ootRatePct: 0 }),
        worstOffenders: [],
      }),
    );

    renderPage();

    expect(
      await screen.findByText("Nenhuma reprovação “como recebido” no período."),
    ).toBeTruthy();
  });

  it("says what is missing in the empty cells of both tables", async () => {
    stubFetch(
      analyticsPayload({
        byAssetType: [
          {
            assetTypeId: 1,
            assetTypeName: "Manômetro",
            assetTypeSlug: "manometro",
            ...rateFields({
              known: 0,
              conforming: 0,
              nonConforming: 0,
              unknown: 12,
              ootRatePct: null,
              coveragePct: 0,
            }),
          },
        ],
        worstOffenders: [
          {
            assetId: 10,
            assetPublicId: "pub-asset-10",
            tag: "MAN-001",
            name: "Manômetro linha 2",
            assetTypeName: "Manômetro",
            assetTypeSlug: "manometro",
            jobs: 4,
            known: 4,
            nonConforming: 2,
            failureRatePct: 50,
            lastNonConformingAt: null,
          },
        ],
      }),
    );

    renderPage();

    const byType = await screen.findByRole("table", {
      name: "Fora de tolerância por tipo de instrumento",
    });
    expect(within(byType).getAllByText("Sem parecer")).toHaveLength(2);
    expect(screen.getByText("Sem data")).toBeTruthy();
    expect(screen.queryByText("sem valor")).toBeNull();
  });
});
