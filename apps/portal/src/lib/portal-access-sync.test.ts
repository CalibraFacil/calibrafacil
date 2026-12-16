// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPortalAccesses } from "@calibra-facil/contracts/fixtures";
import { PORTAL_ACCESS_KEY } from "@calibra-facil/shared/client-storage-keys";

import { portalPublicKeys } from "./portal-keys";
import { portalQueryKey } from "./portal-query-keys";
import { watchOtherTabAccess } from "./portal-access-sync";

function otherTabWrites(key: string, newValue: string | null) {
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
}

function accessesWithActive(activeId: number) {
  const [first] = buildPortalAccesses();
  if (!first) throw new Error("fixture has no access");
  return [
    { ...first, id: 1, name: "Cliente A", active: activeId === 1 },
    { ...first, id: 2, name: "Cliente B", active: activeId === 2 },
  ];
}

describe("watchOtherTabAccess", () => {
  let queryClient: QueryClient;
  let stop: () => void;
  const setActiveAccess = vi.fn();
  const keyA = portalQueryKey("1", "assets");
  const keyB = portalQueryKey("2", "assets");

  beforeEach(() => {
    setActiveAccess.mockReset();
    setActiveAccess.mockResolvedValue({ activeAccessId: 2 });
    queryClient = new QueryClient({
      defaultOptions: { queries: { enabled: false } },
    });
    queryClient.setQueryData(keyA, ["asset of A"]);
    queryClient.setQueryData(keyB, ["asset of B"]);
    queryClient.setQueryData(portalPublicKeys.accesses, accessesWithActive(1));
    stop = watchOtherTabAccess(queryClient, setActiveAccess);
  });

  afterEach(() => stop());

  it("activates the access another tab chose, marks it active and drops the other accesses' entries", async () => {
    otherTabWrites(PORTAL_ACCESS_KEY, "2");

    await vi.waitFor(() =>
      expect(queryClient.getQueryData(keyA)).toBeUndefined(),
    );
    expect(setActiveAccess).toHaveBeenCalledWith(2);
    expect(queryClient.getQueryData(keyB)).toEqual(["asset of B"]);
    expect(queryClient.getQueryData(portalPublicKeys.accesses)).toEqual(
      accessesWithActive(2),
    );
  });

  it("still drops the stale entries when setActiveAccess throws", async () => {
    setActiveAccess.mockRejectedValue(new Error("offline"));
    otherTabWrites(PORTAL_ACCESS_KEY, "2");

    await vi.waitFor(() =>
      expect(queryClient.getQueryData(keyA)).toBeUndefined(),
    );
  });

  it("ignores unrelated keys, removals and unreadable values", async () => {
    otherTabWrites("theme", "dark");
    otherTabWrites(PORTAL_ACCESS_KEY, null);
    otherTabWrites(PORTAL_ACCESS_KEY, "org-b");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(keyA)).toEqual(["asset of A"]);
  });

  it("stops listening once unsubscribed", async () => {
    stop();
    otherTabWrites(PORTAL_ACCESS_KEY, "2");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setActiveAccess).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(keyA)).toEqual(["asset of A"]);
  });
});
