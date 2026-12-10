// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => () => {},
}));
vi.mock("@calibra-facil/auth/client", () => ({
  portalAuthClient: {},
  usePortalSession: () => ({ data: null, isPending: false }),
}));

import { AcceptInvitePage } from "./accept-invite-page";

function renderPage(token?: string) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AcceptInvitePage token={token} />
    </QueryClientProvider>,
  );
}

describe("AcceptInvitePage — what a failed lookup says", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("answers at once, with no request, when the link carries no token", () => {
    renderPage(undefined);

    expect(screen.getByText("Link de convite incompleto")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a server failure is a retryable error, never 'inválido ou expirado'", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(new Response("boom", { status: 500 })),
    );

    renderPage("tok");

    expect(
      await screen.findByText(
        "Não foi possível carregar o convite",
        {},
        { timeout: 5_000 },
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Tentar novamente" }),
    ).toBeTruthy();
    expect(screen.queryByText(/inválido ou expirado/)).toBeNull();
  }, 10_000);

  it("a 404 says the invitation was not found, without retrying", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(new Response("{}", { status: 404 })),
    );

    renderPage("tok");

    expect(await screen.findByText("Convite não encontrado")).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("another 4xx says the invitation is invalid or expired, without retrying", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(new Response("{}", { status: 410 })),
    );

    renderPage("tok");

    expect(await screen.findByText("Convite indisponível")).toBeTruthy();
    expect(screen.getByText("Convite inválido ou expirado.")).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
