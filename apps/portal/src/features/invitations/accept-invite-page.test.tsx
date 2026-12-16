// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { buildPortalInvitationSummary } from "@calibra-facil/contracts/fixtures";
import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.hoisted(() => vi.fn());
type SessionState = { data: { user: { id: string; email: string } } | null };

const sessionState = vi.hoisted(() => {
  const state: SessionState = { data: null };
  return state;
});

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
}));
vi.mock("@calibra-facil/auth/portal-client", () => ({
  portalSignOut: vi.fn(async () => ({ data: null, error: null })),
  usePortalSession: () => ({ data: sessionState.data, isPending: false }),
}));
vi.mock("@calibra-facil/ui/toast-facade", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

import { AcceptInvitePage } from "./accept-invite-page";

function renderPage(token?: string, queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AcceptInvitePage token={token} />
    </QueryClientProvider>,
  );
}

function respond(
  routes: Record<string, () => Response>,
): (input: RequestInfo | URL, init?: RequestInit) => Promise<Response> {
  return async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    for (const [route, reply] of Object.entries(routes)) {
      const [routeMethod, path] = route.split(" ");
      if (routeMethod === method && path && url.endsWith(path)) return reply();
    }
    return new Response("{}", { status: 404 });
  };
}

const pending = buildPortalInvitationSummary();

function anchorNamed(name: string): HTMLAnchorElement {
  const anchor = screen.getByText(name).closest("a");
  if (!anchor) throw new Error(`no link named ${name}`);
  return anchor;
}

describe("AcceptInvitePage", () => {
  beforeEach(() => {
    sessionState.data = null;
    navigate.mockReset();
    localStorage.removeItem(PORTAL_ACCESS_KEY);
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

  it("a server failure is a retryable error, never 'não está mais disponível'", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(new Response("boom", { status: 500 })),
    );

    renderPage("inv-1");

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
    expect(screen.queryByText(/não está mais disponível/)).toBeNull();
  }, 10_000);

  it("an unknown invitation says it is no longer available, without retrying", async () => {
    vi.mocked(fetch).mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { code: "portal_invitation_unavailable" },
          { status: 404 },
        ),
      ),
    );

    renderPage("inv-1");

    expect(
      await screen.findByText("Este convite não está mais disponível"),
    ).toBeTruthy();
    expect(anchorNamed("Ir para a entrada").getAttribute("href")).toBe(
      "/sign-in",
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(["accepted", "cancelled", "expired"])(
    "a %s invitation says it is no longer available",
    async (status) => {
      vi.mocked(fetch).mockImplementation(
        respond({
          "GET /api/portal/invitations/inv-1": () =>
            Response.json({ ...pending, status }),
        }),
      );

      renderPage("inv-1");

      expect(
        await screen.findByText("Este convite não está mais disponível"),
      ).toBeTruthy();
    },
  );

  it("a pending invitation whose date has passed says it is no longer available", async () => {
    vi.mocked(fetch).mockImplementation(
      respond({
        "GET /api/portal/invitations/inv-1": () =>
          Response.json({ ...pending, expiresAt: "2020-01-01T00:00:00.000Z" }),
      }),
    );

    renderPage("inv-1");

    expect(
      await screen.findByText("Este convite não está mais disponível"),
    ).toBeTruthy();
  });

  it("a signed-out visitor sees who invited them and signs in to come back here", async () => {
    vi.mocked(fetch).mockImplementation(
      respond({
        "GET /api/portal/invitations/inv-1": () => Response.json(pending),
      }),
    );

    renderPage("inv-1");

    expect(await screen.findByText(pending.labName)).toBeTruthy();
    expect(screen.getByText(pending.targetName)).toBeTruthy();
    const signIn = anchorNamed("Entrar para aceitar");
    const href = new URL(signIn.getAttribute("href") ?? "", "http://portal");
    expect(href.pathname).toBe("/sign-in");
    expect(href.searchParams.get("redirect")).toBe(
      "/accept-invite?token=inv-1",
    );
    expect(
      screen.queryByRole("button", { name: "Aceitar convite" }),
    ).toBeNull();
  });

  it("a signed-in person accepts, the new access becomes the stored one and the portal opens", async () => {
    sessionState.data = { user: { id: "u1", email: "ana@cliente.test" } };
    vi.mocked(fetch).mockImplementation(
      respond({
        "GET /api/portal/invitations/inv-1": () => Response.json(pending),
        "POST /api/portal/invitations/inv-1/accept": () =>
          Response.json({ accessId: 42 }),
      }),
    );
    const queryClient = new QueryClient();
    queryClient.setQueryData(["portal-accesses"], []);

    renderPage("inv-1", queryClient);
    fireEvent.click(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/" }));
    expect(localStorage.getItem(PORTAL_ACCESS_KEY)).toBe("42");
    expect(queryClient.getQueryData(["portal-accesses"])).toBeUndefined();
  });

  it("an invitation sent to another e-mail says so and offers to switch accounts", async () => {
    sessionState.data = { user: { id: "u1", email: "outra@cliente.test" } };
    vi.mocked(fetch).mockImplementation(
      respond({
        "GET /api/portal/invitations/inv-1": () => Response.json(pending),
        "POST /api/portal/invitations/inv-1/accept": () =>
          Response.json({ error: "forbidden" }, { status: 403 }),
      }),
    );

    renderPage("inv-1");
    fireEvent.click(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    );

    expect(
      await screen.findByText("Este convite foi enviado para outro e-mail"),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Sair e trocar de e-mail" }),
    ).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    expect(localStorage.getItem(PORTAL_ACCESS_KEY)).toBeNull();
  });

  it("an invitation that closed before the click says it is no longer available", async () => {
    sessionState.data = { user: { id: "u1", email: "ana@cliente.test" } };
    vi.mocked(fetch).mockImplementation(
      respond({
        "GET /api/portal/invitations/inv-1": () => Response.json(pending),
        "POST /api/portal/invitations/inv-1/accept": () =>
          Response.json(
            { code: "portal_invitation_unavailable" },
            { status: 404 },
          ),
      }),
    );

    renderPage("inv-1");
    fireEvent.click(
      await screen.findByRole("button", { name: "Aceitar convite" }),
    );

    expect(
      await screen.findByText("Este convite não está mais disponível"),
    ).toBeTruthy();
    expect(anchorNamed("Abrir o portal").getAttribute("href")).toBe("/");
  });
});
