// @vitest-environment jsdom

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";

import { loadPortalStartup, parsePortalSession } from "./portal-startup";

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const ACCESS_A = {
  id: 11,
  name: "Cliente A",
  kind: "unit",
  labOrganizationId: "lab-1",
  labName: "Laboratório Um",
  labLogo: null,
  labTimeZone: "America/Sao_Paulo",
  active: false,
};
const ACCESS_B = { ...ACCESS_A, id: 12, name: "Cliente B" };

function withActive(
  accesses: Array<typeof ACCESS_A>,
  activeId: number | null,
): Array<typeof ACCESS_A> {
  return accesses.map((access) => ({
    ...access,
    active: access.id === activeId,
  }));
}

function sessionFor(userId: string, activeAccessId: number | null) {
  return {
    user: { id: userId, name: "Ana" },
    session: { id: `s-${userId}`, activeAccessId },
  };
}

type Session = ReturnType<typeof sessionFor>;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe("portal startup", () => {
  const fetchMock = vi.fn();
  let queryClient: QueryClient;
  let sessionRead: Deferred<{ data: Session | null }>;
  let accessesRead: Deferred<Response>;
  let brandingRead: Deferred<Response>;
  let readSession: Mock<() => Promise<{ data: Session | null }>>;
  let setActiveAccess: Mock<(accessId: number) => Promise<unknown>>;

  function requestedUrls() {
    return fetchMock.mock.calls.map(([url]) => String(url));
  }

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    sessionRead = deferred();
    accessesRead = deferred();
    brandingRead = deferred();
    readSession = vi.fn(() => sessionRead.promise);
    setActiveAccess = vi.fn(async () => undefined);
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: unknown) => {
      const target = String(url);
      if (target.includes("/api/portal/accesses")) {
        return accessesRead.promise;
      }
      if (target.includes("/api/portal/branding")) return brandingRead.promise;
      return Promise.reject(new Error(`unexpected request ${target}`));
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function start(storage = memoryStorage()) {
    return loadPortalStartup({
      queryClient,
      readSession,
      setActiveAccess,
      storage,
    });
  }

  it("REQ-PORTAL-START-001: on a device that signed in before, session, accesses and branding are requested concurrently", async () => {
    const result = start(memoryStorage({ [PORTAL_ACCESS_KEY]: "11" }));

    expect(readSession).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      const urls = requestedUrls();
      expect(urls.some((url) => url.includes("/api/portal/accesses"))).toBe(
        true,
      );
      expect(urls.some((url) => url.includes("/api/portal/branding"))).toBe(
        true,
      );
    });
    expect(setActiveAccess).not.toHaveBeenCalled();

    accessesRead.resolve(jsonResponse(withActive([ACCESS_A, ACCESS_B], 11)));
    sessionRead.resolve({ data: sessionFor("u1", 11) });

    const startup = await result;
    expect(startup.status).toBe("ready");
    if (startup.status !== "ready") return;
    expect(startup.accessId).toBe(11);
    expect(startup.accesses.map((access) => access.id)).toEqual([11, 12]);
  });

  it("REQ-PORTAL-START-002: when the active access is already the target no extra request is made", async () => {
    const storage = memoryStorage();
    const result = start(storage);
    accessesRead.resolve(jsonResponse(withActive([ACCESS_A, ACCESS_B], 12)));
    sessionRead.resolve({ data: sessionFor("u1", 12) });
    const startup = await result;

    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(requestedUrls()).toHaveLength(2);
    expect(startup.status === "ready" && startup.accessId).toBe(12);
    expect(storage.getItem("portal-active-access")).toBe("12");
  });

  it("REQ-PORTAL-START-003: with no active access the first one is activated exactly once, after session and accesses settle", async () => {
    const storage = memoryStorage();
    const switched = deferred<undefined>();
    setActiveAccess.mockImplementation(() => switched.promise);

    const result = start(storage);
    accessesRead.resolve(jsonResponse([ACCESS_A, ACCESS_B]));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(setActiveAccess).not.toHaveBeenCalled();

    sessionRead.resolve({ data: sessionFor("u1", null) });
    await vi.waitFor(() => expect(setActiveAccess).toHaveBeenCalledWith(11));
    expect(setActiveAccess).toHaveBeenCalledTimes(1);

    switched.resolve(undefined);
    const startup = await result;
    expect(startup.status === "ready" && startup.accessId).toBe(11);
    expect(
      startup.status === "ready" &&
        startup.accesses.find((access) => access.active)?.id,
    ).toBe(11);
    expect(storage.getItem("portal-active-access")).toBe("11");
  });

  it("REQ-PORTAL-START-004: the stored access preference wins over the active one", async () => {
    const result = start(memoryStorage({ "portal-active-access": "12" }));
    accessesRead.resolve(jsonResponse(withActive([ACCESS_A, ACCESS_B], 11)));
    sessionRead.resolve({ data: sessionFor("u1", 11) });

    const startup = await result;
    expect(setActiveAccess).toHaveBeenCalledWith(12);
    expect(startup.status === "ready" && startup.accessId).toBe(12);
  });

  it("REQ-PORTAL-START-009: an unreadable stored value or an access the person no longer has is ignored", async () => {
    const stale = memoryStorage({ "portal-active-access": "not-an-id" });
    const first = start(stale);
    accessesRead.resolve(jsonResponse(withActive([ACCESS_A, ACCESS_B], 12)));
    sessionRead.resolve({ data: sessionFor("u1", 12) });
    const startup = await first;

    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(startup.status === "ready" && startup.accessId).toBe(12);
    expect(stale.getItem("portal-active-access")).toBe("12");
  });

  it("REQ-PORTAL-START-010: a stored access that is no longer in the list falls back to the active one", async () => {
    const storage = memoryStorage({ "portal-active-access": "99" });
    const result = start(storage);
    accessesRead.resolve(jsonResponse(withActive([ACCESS_A, ACCESS_B], 12)));
    sessionRead.resolve({ data: sessionFor("u1", 12) });
    const startup = await result;

    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(startup.status === "ready" && startup.accessId).toBe(12);
    expect(storage.getItem("portal-active-access")).toBe("12");
  });

  it("REQ-PORTAL-START-011: a person with no access is ready with no access and nothing is stored", async () => {
    const storage = memoryStorage();
    const result = start(storage);
    accessesRead.resolve(jsonResponse([]));
    sessionRead.resolve({ data: sessionFor("u1", null) });
    const startup = await result;

    expect(startup.status === "ready" && startup.accessId).toBeNull();
    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(storage.getItem("portal-active-access")).toBeNull();
  });

  it("REQ-PORTAL-START-005: a signed-out visitor is reported as signed-out without switching accesses", async () => {
    const result = start();
    accessesRead.resolve(jsonResponse({ error: "unauthorized" }, 401));
    sessionRead.resolve({ data: null });

    const startup = await result;
    expect(startup.status).toBe("signed-out");
    expect(setActiveAccess).not.toHaveBeenCalled();
  });

  it("REQ-PORTAL-START-012: a first-time anonymous visitor never asks for accesses", async () => {
    const result = start();
    sessionRead.resolve({ data: null });

    const startup = await result;
    expect(startup.status).toBe("signed-out");
    expect(
      requestedUrls().some((url) => url.includes("/api/portal/accesses")),
    ).toBe(false);
  });

  it("REQ-PORTAL-START-006: an accesses failure for a signed-in person surfaces instead of rendering the wrong customer", async () => {
    const result = start();
    accessesRead.resolve(jsonResponse({ error: "boom" }, 500));
    sessionRead.resolve({ data: sessionFor("u1", 11) });

    await expect(result).rejects.toThrow();
    expect(setActiveAccess).not.toHaveBeenCalled();
  });

  it("REQ-PORTAL-START-007: a different person signing in never sees the previous person's cached accesses", async () => {
    const first = start();
    accessesRead.resolve(jsonResponse(withActive([ACCESS_A], 11)));
    sessionRead.resolve({ data: sessionFor("u1", 11) });
    await first;

    sessionRead = deferred();
    accessesRead = deferred();
    brandingRead = deferred();
    const second = start();
    sessionRead.resolve({ data: sessionFor("u2", 12) });
    await vi.waitFor(() =>
      expect(
        requestedUrls().filter((url) => url.includes("/api/portal/accesses"))
          .length,
      ).toBeGreaterThanOrEqual(2),
    );
    const onlyB = withActive([ACCESS_B], 12);
    accessesRead.resolve(jsonResponse(onlyB));

    const startup = await second;
    expect(startup.status === "ready" && startup.accesses).toEqual(onlyB);
  });
});

describe("portal session parsing", () => {
  it("REQ-PORTAL-START-008: accepts a Better Auth session and rejects anything that is not one", () => {
    expect(parsePortalSession(sessionFor("u1", 11))?.user.id).toBe("u1");
    expect(parsePortalSession({ user: { id: "u1" } })?.user.id).toBe("u1");
    expect(parsePortalSession(null)).toBeNull();
    expect(parsePortalSession({ user: { id: 7 } })).toBeNull();
    expect(parsePortalSession({})).toBeNull();
  });
});
