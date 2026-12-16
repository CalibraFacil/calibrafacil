import { queryOptions } from "@tanstack/react-query";
import type { QueryClient } from "@tanstack/react-query";

import type { PortalAccessesResponse } from "@calibra-facil/contracts/portal-shell";

import { prefetchBranding } from "@/features/branding/queries";

import { portalShellApi } from "@/lib/portal-clients/shell";
import { isRecord } from "@calibra-facil/shared/record";
import {
  browserAccessStorage,
  readStoredAccessId,
  storeActiveAccessId,
  type AccessStorage,
} from "@/lib/portal-access-storage";
import { portalPublicKeys } from "@/lib/portal-keys";

export type PortalAccess = PortalAccessesResponse[number];

export function portalAccessesQueryOptions() {
  return queryOptions({
    queryKey: portalPublicKeys.accesses,
    queryFn: (): Promise<Array<PortalAccess>> => portalShellApi.accesses(),
  });
}

export type PortalSessionData = {
  user: { id: string; name?: string | null };
  session?: unknown;
};

export function parsePortalSession(value: unknown): PortalSessionData | null {
  if (!isRecord(value) || !isRecord(value.user)) return null;
  const { id, name } = value.user;
  if (typeof id !== "string") return null;
  if (name !== undefined && name !== null && typeof name !== "string") {
    return null;
  }
  return {
    user: { id, name },
    session: value.session,
  };
}

type StartupDependencies = {
  queryClient: QueryClient;
  readSession: () => Promise<{ data: PortalSessionData | null }>;
  setActiveAccess: (accessId: number) => Promise<unknown>;
  storage?: AccessStorage;
};

export type PortalStartup =
  | { status: "signed-out" }
  | {
      status: "ready";
      session: PortalSessionData;
      accesses: Array<PortalAccess>;
      accessId: number | null;
    };

function readSessionAccessId(session: PortalSessionData): number | null {
  if (!isRecord(session.session)) return null;
  const id = session.session.activeAccessId;
  return typeof id === "number" && Number.isInteger(id) ? id : null;
}

const lastUserByClient = new WeakMap<QueryClient, string>();

export async function loadPortalStartup({
  queryClient,
  readSession,
  setActiveAccess,
  storage = browserAccessStorage() ?? undefined,
}: StartupDependencies): Promise<PortalStartup> {
  const storedId = readStoredAccessId(storage ?? null);
  const readAccesses = () =>
    queryClient.ensureQueryData(portalAccessesQueryOptions());
  const sessionRead = readSession();
  const earlyAccessesRead = storedId === null ? null : readAccesses();
  void prefetchBranding(queryClient);

  const [sessionResult, earlyAccessesResult] = await Promise.allSettled([
    sessionRead,
    earlyAccessesRead,
  ]);

  if (sessionResult.status === "rejected") throw sessionResult.reason;
  const session = sessionResult.value.data;
  if (!session) return { status: "signed-out" };
  if (earlyAccessesResult.status === "rejected") {
    throw earlyAccessesResult.reason;
  }

  let accesses = earlyAccessesResult.value ?? (await readAccesses());

  const previousUserId = lastUserByClient.get(queryClient);
  lastUserByClient.set(queryClient, session.user.id);
  if (previousUserId !== undefined && previousUserId !== session.user.id) {
    queryClient.clear();
    accesses = await queryClient.fetchQuery(portalAccessesQueryOptions());
    void prefetchBranding(queryClient);
  }

  const sessionAccessId = readSessionAccessId(session);
  const target =
    accesses.find((access) => access.id === storedId) ??
    accesses.find((access) => access.active) ??
    accesses.find((access) => access.id === sessionAccessId) ??
    accesses[0] ??
    null;

  const activeId =
    accesses.find((access) => access.active)?.id ?? sessionAccessId;
  if (target && target.id !== activeId) {
    await setActiveAccess(target.id);
    accesses = accesses.map((access) => ({
      ...access,
      active: access.id === target.id,
    }));
    queryClient.setQueryData(portalAccessesQueryOptions().queryKey, accesses);
  }
  if (target) storeActiveAccessId(target.id, storage ?? null);

  return {
    status: "ready",
    session,
    accesses,
    accessId: target?.id ?? null,
  };
}
