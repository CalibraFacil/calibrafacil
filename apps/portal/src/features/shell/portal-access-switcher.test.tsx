// @vitest-environment jsdom

import type { ReactElement, ReactNode } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  buildPortalAccesses,
  buildPortalOverview,
} from "@calibra-facil/contracts/fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toastError = vi.hoisted(() => vi.fn());

vi.mock("@calibra-facil/ui/toast-facade", () => ({
  toast: { error: toastError, success: vi.fn() },
}));

vi.mock("@calibra-facil/ui/menu", () => {
  type Props = { children?: ReactNode; render?: ReactElement };
  const Passthrough = ({ children }: Props) => <>{children}</>;
  return {
    Menu: Passthrough,
    MenuPopup: Passthrough,
    MenuGroup: Passthrough,
    MenuGroupLabel: Passthrough,
    MenuTrigger: ({ render }: Props) => render ?? null,
    MenuItem: ({ children, onClick }: Props & { onClick?: () => void }) => (
      <button type="button" data-menu-item onClick={onClick}>
        {children}
      </button>
    ),
  };
});

import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";
import { useOverview } from "@/features/dashboard/queries";
import { SidebarProvider } from "@calibra-facil/ui/sidebar";
import { PortalOrgProvider } from "@/lib/portal-org-context";
import { PortalAccessSwitcher } from "./portal-access-switcher";
import { portalAccessesQueryOptions } from "./portal-startup";

const [baseAccess] = buildPortalAccesses();
if (!baseAccess) throw new Error("fixture has no access");

const server = {
  activeId: 1,
  failSwitch: false,
  labs: { 1: "lab-1", 2: "lab-1" } satisfies Record<number, string>,
};

function accessList() {
  return [1, 2].map((id) => ({
    ...baseAccess,
    id,
    name: id === 1 ? "Cliente A" : "Cliente B",
    labOrganizationId: id === 1 ? server.labs[1] : server.labs[2],
    labName: id === 1 ? "Laboratório Um" : "Laboratório Dois",
    active: id === server.activeId,
  }));
}

function overviewFor(accessId: number) {
  const base = buildPortalOverview();
  const [row] = base.equipment.attention;
  return buildPortalOverview({
    equipment: {
      ...base.equipment,
      attention: row ? [{ ...row, customerName: `Painel ${accessId}` }] : [],
    },
  });
}

function Overview() {
  const { data } = useOverview();
  return (
    <p data-testid="overview">
      {data?.equipment.attention[0]?.customerName ?? "carregando"}
    </p>
  );
}

function Harness() {
  const { data: accesses = [] } = useQuery(portalAccessesQueryOptions());
  const activeId = accesses.find((access) => access.active)?.id ?? null;
  if (activeId === null) return <p>sem acesso</p>;
  return (
    <PortalOrgProvider organizationId={String(activeId)}>
      <SidebarProvider>
        <PortalAccessSwitcher />
        <Overview />
      </SidebarProvider>
    </PortalOrgProvider>
  );
}

type Deferred = { accessId: number; resolve: () => void };

async function switchTo(name: string) {
  const label = await screen.findAllByText(name);
  const item = label
    .map((node) => node.closest("[data-menu-item]"))
    .find((node) => node !== null);
  if (!item) throw new Error(`no menu item for ${name}`);
  fireEvent.click(item);
}

async function waitForOverview(text: string) {
  await waitFor(() =>
    expect(screen.getByTestId("overview").textContent).toBe(text),
  );
}

describe("PortalAccessSwitcher", () => {
  let queryClient: QueryClient;
  let overviewRequests: Array<number>;
  let switchRequests: Array<unknown>;
  let deferred: Array<Deferred>;
  let holdFirstRequest: boolean;

  beforeEach(() => {
    server.activeId = 1;
    server.failSwitch = false;
    server.labs = { 1: "lab-1", 2: "lab-1" };
    localStorage.removeItem(PORTAL_ACCESS_KEY);
    toastError.mockClear();
    queryClient = new QueryClient({
      defaultOptions: { queries: { staleTime: 5 * 60_000, retry: false } },
    });
    overviewRequests = [];
    switchRequests = [];
    deferred = [];
    holdFirstRequest = false;
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/api/portal/accesses/active")) {
          const body: unknown = JSON.parse(String(init?.body ?? "null"));
          switchRequests.push(body);
          if (server.failSwitch) {
            return Response.json({ error: "falhou" }, { status: 500 });
          }
          const accessId =
            typeof body === "object" && body !== null && "accessId" in body
              ? Number(body.accessId)
              : 0;
          server.activeId = accessId;
          return Response.json({ activeAccessId: accessId });
        }
        if (url.endsWith("/api/portal/accesses")) {
          return Response.json(accessList());
        }
        if (url.endsWith("/api/portal/overview")) {
          const accessId = server.activeId;
          overviewRequests.push(accessId);
          if (holdFirstRequest && overviewRequests.length === 1) {
            await new Promise<void>((resolve) => {
              deferred.push({ accessId, resolve });
            });
          }
          return Response.json(overviewFor(accessId));
        }
        return new Response("{}", { status: 404 });
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderHarness() {
    return render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    );
  }

  it("lists the person's accesses, names the active one and its laboratory", async () => {
    renderHarness();
    await waitForOverview("Painel 1");

    expect(screen.getAllByText("Cliente A").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cliente B").length).toBe(1);
    expect(screen.getAllByText("Laboratório Um")).toHaveLength(1);
    expect(screen.queryByText("Laboratório Dois")).toBeNull();
  });

  it("advertises no keyboard shortcut it does not handle", async () => {
    renderHarness();
    await waitForOverview("Painel 1");

    const items = document.querySelectorAll("[data-menu-item]");
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item.textContent).not.toMatch(/Ctrl|⌘/);
    }
  });

  it("shows each access's laboratory when the accesses span more than one", async () => {
    server.labs = { 1: "lab-1", 2: "lab-2" };
    renderHarness();
    await waitForOverview("Painel 1");

    expect(screen.getAllByText("Laboratório Um")).toHaveLength(2);
    expect(screen.getByText("Laboratório Dois")).toBeTruthy();
  });

  it("activates the chosen access, stores it and never renders the previous access's cached data", async () => {
    renderHarness();
    await waitForOverview("Painel 1");
    expect(overviewRequests).toEqual([1]);

    const seen: Array<string> = [];
    const observer = new MutationObserver(() => {
      seen.push(screen.getByTestId("overview").textContent ?? "");
    });
    observer.observe(screen.getByTestId("overview"), {
      childList: true,
      characterData: true,
      subtree: true,
    });

    await switchTo("Cliente B");

    await waitForOverview("Painel 2");
    observer.disconnect();

    expect(switchRequests).toEqual([{ accessId: 2 }]);
    expect(overviewRequests).toEqual([1, 2]);
    expect(seen).not.toContain("Painel 1");
    await waitFor(() =>
      expect(localStorage.getItem(PORTAL_ACCESS_KEY)).toBe("2"),
    );
  });

  it("drops the previous access's queries from the cache on switch", async () => {
    renderHarness();
    await waitForOverview("Painel 1");

    await switchTo("Cliente B");
    await waitForOverview("Painel 2");

    const cachedAccessIds = queryClient
      .getQueryCache()
      .getAll()
      .filter((query) => query.queryKey[0] === "portal")
      .map((query) => query.queryKey[1]);
    expect(cachedAccessIds).not.toContain("1");
    expect(cachedAccessIds).toContain("2");
  });

  it("cancels an in-flight request of the previous access so it cannot land in the cache", async () => {
    holdFirstRequest = true;
    renderHarness();
    await waitFor(() => expect(deferred).toHaveLength(1));

    await switchTo("Cliente B");
    deferred[0]?.resolve();

    await waitForOverview("Painel 2");
    const previous = queryClient
      .getQueryCache()
      .getAll()
      .filter(
        (query) => query.queryKey[0] === "portal" && query.queryKey[1] === "1",
      );
    expect(previous).toEqual([]);
  });

  it("keeps the current access, its cache and its stored choice when the switch fails", async () => {
    server.failSwitch = true;
    renderHarness();
    await waitForOverview("Painel 1");

    await switchTo("Cliente B");
    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));

    expect(switchRequests).toHaveLength(1);
    expect(screen.getByTestId("overview").textContent).toBe("Painel 1");
    expect(localStorage.getItem(PORTAL_ACCESS_KEY)).toBeNull();
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.queryKey[1]),
    ).toContain("1");
  });
});
