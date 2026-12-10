// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a href="/">{children}</a>,
}));

import { createPortalKeys } from "@/lib/portal-keys";
import { portalQueryKey } from "@/lib/portal-query-keys";
import { ServiceOrderDetailPage } from "./service-order-detail-page";

// Rendered without an organization provider: keys are scoped to "no organization".
const keys = createPortalKeys((...parts) => portalQueryKey(null, ...parts));

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

const ORDER = {
  id: 7,
  serviceOrderNumber: "OS-7",
  status: "quote_sent",
  openedAt: "2026-06-01T12:00:00.000Z",
  claimedDefect: null,
  intakeCondition: null,
  accessories: null,
  clientVisibleNotes: null,
  quotes: [
    {
      id: 3,
      quoteNumber: "ORC-3",
      version: 1,
      status: "sent",
      totalCents: 12000,
      validUntil: null,
      clientMessage: null,
      warrantyTerms: null,
      items: [],
    },
  ],
};

function stubFetch(validUntil: string | null = null) {
  const order = {
    ...ORDER,
    quotes: ORDER.quotes.map((quote) => ({ ...quote, validUntil })),
  };
  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith("/financial-summary")) {
      return json({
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
      });
    }
    if (url.includes("/quotes/")) return json({ ok: true });
    return json({ data: order });
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const list = keys.serviceOrdersPage({
    page: 1,
    limit: 10,
    search: "",
    statusFilter: "",
  });
  queryClient.setQueryData(list, { data: [] });
  render(
    <QueryClientProvider client={queryClient}>
      <ServiceOrderDetailPage id="so-7" />
    </QueryClientProvider>,
  );
  return { queryClient, list };
}

describe("ServiceOrderDetailPage quote decisions", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
    stubFetch();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([
    ["approving", ["Aprovar orçamento"]],
    // A refusal is confirmed in a dialog that names what is lost.
    ["rejecting", ["Recusar orçamento", "Confirmar recusa"]],
  ])(
    "%s a quote refreshes the service-order list the customer returns to",
    async (_name, buttonLabels) => {
      const { queryClient, list } = renderPage();

      for (const buttonLabel of buttonLabels) {
        fireEvent.click(
          await screen.findByRole("button", { name: buttonLabel }),
        );
      }

      await vi.waitFor(() => {
        expect(queryClient.getQueryState(list)?.isInvalidated).toBe(true);
      });
    },
  );

  it("disables both decisions, with the reason, while the last refresh failed", async () => {
    const { queryClient } = renderPage();
    const approve = await screen.findByRole("button", {
      name: "Aprovar orçamento",
    });
    expect(approve.hasAttribute("disabled")).toBe(false);

    // The next read of the order is refused (a 404 is not retried).
    vi.mocked(fetch).mockImplementation(
      async () => new Response("{}", { status: 404 }),
    );
    await queryClient.refetchQueries({ queryKey: keys.serviceOrder("so-7") });

    expect(
      await screen.findByText(/Você está vendo as últimas informações/),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Aprovar orçamento" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Recusar orçamento" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText(/Tente atualizar antes de decidir/)).toBeTruthy();
  });

  it("notes an expired quote but leaves the decision to the API", async () => {
    stubFetch("2020-01-10T12:00:00.000Z");
    renderPage();

    expect(
      await screen.findByText(/A validade deste orçamento passou/),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Aprovar orçamento" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });

  it("shows no expiry note for a quote still in date", async () => {
    stubFetch("2999-01-10T12:00:00.000Z");
    renderPage();

    await screen.findByRole("button", { name: "Aprovar orçamento" });
    expect(screen.queryByText(/Orçamento expirado/)).toBeNull();
  });
});
