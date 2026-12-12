// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children?: ReactNode; to?: string }) => (
    <a href={to ?? "/"}>{children}</a>
  ),
}));

import { ServiceOrderDetailPage } from "./service-order-detail-page";

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

const QUOTE = {
  id: 3,
  quoteNumber: "ORC-3",
  version: 1,
  status: "sent",
  totalCents: 12000,
  validUntil: null,
  clientMessage: null,
  warrantyTerms: null,
  items: [],
};

const ORDER = {
  id: 7,
  serviceOrderNumber: "OS-7",
  status: "awaiting_quote_approval",
  openedAt: "2026-06-01T12:00:00.000Z",
  claimedDefect: null,
  intakeCondition: null,
  accessories: null,
  clientVisibleNotes: null,
  quotes: [QUOTE],
};

const NO_FINANCE = {
  data: {
    state: null,
    visible: false,
    dueDate: null,
    paidAt: null,
    openAmountCents: 0,
    overdueAmountCents: 0,
    lastUpdatedAt: null,
    freshness: "unknown",
    documents: [],
  },
};

function stubOrder(order: Record<string, unknown>) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/financial-summary")) return json(NO_FINANCE);
    return json({ data: order });
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <ServiceOrderDetailPage id="so-7" />
    </QueryClientProvider>,
  );
}

describe("ServiceOrderDetailPage status card", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    // A desktop viewport: the status card draws the horizontal track.
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("says a quote waits on the customer and leads to the approval page, never deciding here", async () => {
    stubOrder(ORDER);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Aguardando sua aprovação" }),
    ).toBeTruthy();
    expect(screen.getByText("Com você")).toBeTruthy();
    const review = screen.getByRole("link", { name: /Revisar orçamento/ });
    expect(review.getAttribute("href")).toBe("/service-orders/$id/quote");
    expect(screen.queryByRole("button", { name: /Aprovar/ })).toBeNull();
  });

  it("a quote sent on an order under way says the service goes on, never that it starts after approval", async () => {
    stubOrder({ ...ORDER, status: "repair_in_progress" });
    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "Orçamento adicional aguardando sua aprovação",
      }),
    ).toBeTruthy();
    expect(screen.queryByText(/O serviço começa depois/)).toBeNull();
    expect(screen.getByText("Com você")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Revisar orçamento/ })
        .getAttribute("href"),
    ).toBe("/service-orders/$id/quote");
  });

  it("drops the Orçamento stage of an order that never had a quote", async () => {
    stubOrder({ ...ORDER, status: "repair_in_progress", quotes: [] });
    renderPage();

    const track = await screen.findByRole("group", {
      name: "Etapas da ordem de serviço",
    });
    expect(track.textContent).not.toContain("Orçamento");
    expect(track.textContent).toContain("Em serviço");
  });

  it("turns the status line into the certificate action once ready", async () => {
    stubOrder({
      ...ORDER,
      status: "ready_for_pickup",
      quotes: [{ ...QUOTE, status: "approved" }],
      readyAt: "2026-06-10T12:00:00.000Z",
      certificateLinks: [{ id: 1, certificateJobId: 44, jobId: "CAL-44" }],
    });
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Pronto para retirada" }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Ver certificado/ })
        .getAttribute("href"),
    ).toBe("/certificates/$id");
    expect(
      screen.getByText(/Retire o instrumento no laboratório/),
    ).toBeTruthy();
  });
});
