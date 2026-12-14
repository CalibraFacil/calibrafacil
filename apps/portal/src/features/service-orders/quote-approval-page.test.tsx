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
import { QuoteApprovalPage } from "./quote-approval-page";

const keys = createPortalKeys((...parts) => portalQueryKey(null, ...parts));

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
  totalCents: 48000,
  validUntil: null,
  clientMessage: null,
  warrantyTerms: null,
  items: [
    {
      id: 1,
      type: "service",
      description: "Calibração RBC",
      quantity: 1,
      unit: "un",
      unitPriceCents: 48000,
      totalPriceCents: 48000,
      warrantyCovered: false,
    },
  ],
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
  events: [
    {
      id: 1,
      eventType: "service_order.quote_sent",
      createdAt: "2026-06-02T12:00:00.000Z",
    },
  ],
  quotes: [QUOTE],
};

type Call = { url: string; body: unknown };

function stubFetch(order: Record<string, unknown> = ORDER) {
  const calls: Array<Call> = [];
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const url = String(input);
    if (init?.method === "POST") {
      calls.push({
        url,
        body: typeof init.body === "string" ? JSON.parse(init.body) : null,
      });
      return json({ ok: true });
    }
    return json({ data: order });
  });
  return calls;
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const list = keys.serviceOrdersPage({
    page: 1,
    limit: 20,
    search: "",
    statusFilter: "",
  });
  queryClient.setQueryData(list, { data: [] });
  render(
    <QueryClientProvider client={queryClient}>
      <QuoteApprovalPage id="so-7" />
    </QueryClientProvider>,
  );
  return { queryClient, list };
}

async function approveButton() {
  return screen.findByRole("button", { name: /Aprovar orçamento de/ });
}

describe("QuoteApprovalPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows the itemized quote, its total and who issued it", async () => {
    stubFetch();
    renderPage();

    expect(await screen.findByText("Calibração RBC")).toBeTruthy();
    expect(screen.getAllByText(/480,00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Enviado em/)).toBeTruthy();
    expect(screen.getByText("Pendente")).toBeTruthy();
    expect(screen.getByText(/O que a aprovação autoriza/)).toBeTruthy();
  });

  it("keeps approval locked until the customer acknowledges it", async () => {
    stubFetch();
    renderPage();

    const approve = await approveButton();
    expect(approve.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(approve.hasAttribute("disabled")).toBe(false);
  });

  it("approves through the portal command with the acknowledgement and refreshes the lists", async () => {
    const calls = stubFetch();
    const { queryClient, list } = renderPage();

    fireEvent.click(await screen.findByRole("checkbox"));
    fireEvent.click(await approveButton());

    await vi.waitFor(() => {
      expect(calls).toHaveLength(1);
      expect(queryClient.getQueryState(list)?.isInvalidated).toBe(true);
    });
    expect(calls[0]?.url).toMatch(/\/quotes\/3\/approve$/);
    expect(calls[0]?.body).toEqual({
      acceptedTerms: true,
      optionalItemIds: [],
    });
  });

  it("lets the customer choose the optionals, with a running total, and sends them", async () => {
    const withOptionals = {
      ...ORDER,
      quotes: [
        {
          ...QUOTE,
          items: [
            ...QUOTE.items,
            {
              id: 2,
              type: "part",
              description: "Capa protetora",
              quantity: 1,
              unit: "un",
              unitPriceCents: 8000,
              totalPriceCents: 8000,
              warrantyCovered: false,
              optional: true,
            },
            {
              id: 4,
              type: "service",
              description: "Limpeza interna",
              quantity: 1,
              unit: "un",
              unitPriceCents: 5000,
              totalPriceCents: 5000,
              warrantyCovered: false,
              optional: true,
            },
          ],
        },
      ],
    };
    const calls = stubFetch(withOptionals);
    renderPage();

    const status = await screen.findByRole("status");
    const read = () => (status.textContent ?? "").replaceAll("\u00a0", " ");
    expect(read()).toBe("Total aprovado: R$ 480,00 (sem opcionais)");
    expect(screen.getByText("Total sem opcionais")).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: /Capa protetora/ }));
    expect(read()).toBe("Total aprovado: R$ 560,00 (com 1 opcional)");
    expect(
      screen.getByText(
        (content) =>
          content.replaceAll("\u00a0", " ") ===
          "Aprovar o orçamento de R$ 560,00, com o opcional Capa protetora?",
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: /Li os itens/ }));
    fireEvent.click(await approveButton());

    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual({
      acceptedTerms: true,
      optionalItemIds: [2],
    });
  });

  it("refuses only with a reason", async () => {
    const calls = stubFetch();
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Recusar" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Confirmar recusa" }),
    );
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /Informe o motivo/,
    );
    expect(calls).toHaveLength(0);

    fireEvent.change(screen.getByLabelText(/Motivo da recusa/), {
      target: { value: "Valor acima do esperado" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.url).toMatch(/\/quotes\/3\/reject$/);
    expect(calls[0]?.body).toEqual({
      rejectionReason: "Valor acima do esperado",
    });
  });

  it("shows a decided quote as the server recorded it, without decision buttons", async () => {
    stubFetch({
      ...ORDER,
      status: "quote_approved",
      quotes: [{ ...QUOTE, status: "approved" }],
      events: [
        ...ORDER.events,
        {
          id: 2,
          eventType: "service_order.quote_approved_by_client",
          createdAt: "2026-06-03T15:30:00.000Z",
        },
      ],
    });
    renderPage();

    expect(await screen.findByText(/aprovado$/)).toBeTruthy();
    expect(screen.getAllByText(/Aprovado em/).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("button", { name: /Aprovar orçamento/ }),
    ).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("notes an expired quote but leaves the decision to the API", async () => {
    stubFetch({
      ...ORDER,
      quotes: [{ ...QUOTE, validUntil: "2020-01-10T12:00:00.000Z" }],
    });
    renderPage();

    expect(
      await screen.findByText(/A validade deste orçamento passou/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    expect((await approveButton()).hasAttribute("disabled")).toBe(false);
  });

  it("locks both answers while the last refresh failed", async () => {
    stubFetch();
    const { queryClient } = renderPage();
    await approveButton();

    vi.mocked(fetch).mockImplementation(
      async () => new Response("{}", { status: 404 }),
    );
    await queryClient.refetchQueries({ queryKey: keys.serviceOrder("so-7") });

    expect(
      await screen.findByText(/Tente atualizar antes de decidir/),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Recusar" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
