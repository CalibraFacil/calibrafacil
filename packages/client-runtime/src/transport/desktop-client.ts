import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import { slugify } from "@calibra-facil/shared/text";
import { parseNumericValue } from "@calibra-facil/shared/units";
import {
  assetEndpoints,
  assetTypeEndpoints,
  customerEndpoints,
  ENDPOINT_GROUPS,
  localAttachmentSchema,
  localAttachmentsResponseSchema,
  localBlockedOutboxEventsResponseSchema,
  localDeadOutboxEventDiscardResponseSchema,
  localDeadOutboxEventRequeueResponseSchema,
  localDeadOutboxEventsResponseSchema,
  localSessionSnapshotResponseSchema,
  localSyncConflictResolveResponseSchema,
  localSyncConflictsResponseSchema,
  methodEndpoints,
  standardEndpoints,
  type EndpointDef,
  type EndpointGroups,
  type UnitsContext,
} from "@calibra-facil/contracts";
import type {
  CalibraApi,
  CertificateNumberingConfig,
  CertificateNumberingProfileResponse,
  EnvironmentalLimit,
  FinanceAccessResponse,
  LocalSessionSnapshotResponse,
  NotificationPreferencesResponse,
  EmailDomainResponse,
  PortalDomainResponse,
  SsoSettingsResponse,
} from "../types";
import {
  getDesktopDataPolicyUnavailableMessage,
  listCalibraApiNamespaceMethodsWithPolicy,
  listCalibraApiNamespaces,
  type CalibraApiMethodsWithPolicy,
  type CalibraApiNamespace,
  type DataPolicy,
} from "../data-policy";
import {
  createDesktopEndpointTransport,
  endpointClient,
} from "./endpoint-client";
import { createServiceOrdersApi } from "../modules/service-orders";
import { emptyGovernanceResponse } from "../modules/units";
import { createEnvironmentalLimitsApi } from "../modules/environmental-limits";
import { createJobsApi } from "../modules/jobs";
import { isNetworkFailure } from "./errors";
import { createValidatedReader } from "./response";
import {
  createDesktopHeaders,
  type CreateDesktopApiClientOptions,
} from "./desktop";

type DesktopUnsupportedMessageFlavor = "web-api" | "cloud-sync";

function desktopUnsupportedError(
  action: string,
  flavor: DesktopUnsupportedMessageFlavor,
) {
  return new Error(
    flavor === "cloud-sync"
      ? `${action} requer sincronização com a nuvem neste momento.`
      : `${action} requer a API web/nuvem neste momento.`,
  );
}

type DesktopStubs = {
  [Namespace in keyof EndpointGroups]: Pick<
    CalibraApi[Namespace],
    CalibraApiMethodsWithPolicy<Namespace, "cloud-only"> &
      keyof CalibraApi[Namespace]
  >;
};

/**
 * Throw-stubs for the `cloud-only` endpoints of every group, labelled by each
 * definition's `desktopLabel`. Local-first methods are not stubbed here: the
 * client supplies them (typically the group's own client over the desktop
 * transport).
 */
function desktopEndpointStubs(): DesktopStubs {
  const stubs: Record<string, Record<string, () => Promise<never>>> = {};
  for (const [namespace, group] of Object.entries(ENDPOINT_GROUPS)) {
    const namespaceStubs: Record<string, () => Promise<never>> = {};
    for (const [method, entry] of Object.entries(group)) {
      const def: EndpointDef = entry;
      if (def.policy !== "cloud-only") continue;
      const flavor = def.desktopFlavor ?? "web-api";
      namespaceStubs[method] = async () => {
        throw desktopUnsupportedError(def.desktopLabel, flavor);
      };
    }
    stubs[namespace] = namespaceStubs;
  }

  return asDesktopStubs<DesktopStubs>(stubs);
}

function asDesktopStubs<TStubs>(
  stubs: Record<string, Record<string, () => Promise<never>>>,
): TStubs {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- the stub keys of each namespace are exactly the cloud-only entries of its group, which is what the registry (derived from the same groups) classifies as cloud-only; the single trust point tying the runtime object to `DesktopStubs`.
  return stubs as TStubs;
}

export function createDesktopApiClient(
  options: CreateDesktopApiClientOptions,
): CalibraApi {
  const fetchImpl = options.fetch ?? fetch;
  const read = createValidatedReader(options);
  const desktopTransport = createDesktopEndpointTransport(options);
  const localServiceOrders = createServiceOrdersApi(desktopTransport, options);
  const localJobs = createJobsApi(desktopTransport, options);
  const localEnvironmentalLimits = createEnvironmentalLimitsApi(
    desktopTransport,
    options,
  );
  const localAssets = endpointClient(assetEndpoints, desktopTransport, options);
  const localMethods = endpointClient(
    methodEndpoints,
    desktopTransport,
    options,
  );
  const localStandards = endpointClient(
    standardEndpoints,
    desktopTransport,
    options,
  );
  const localCustomers = endpointClient(
    customerEndpoints,
    desktopTransport,
    options,
  );
  const localAssetTypes = endpointClient(
    assetTypeEndpoints,
    desktopTransport,
    options,
  );
  let localSessionCache: {
    expiresAt: number;
    promise: Promise<LocalSessionSnapshotResponse>;
  } | null = null;

  async function getLocalSessionSnapshot() {
    const now = Date.now();
    if (localSessionCache && localSessionCache.expiresAt > now) {
      return localSessionCache.promise;
    }

    const promise = (async () => {
      const response = await fetchImpl(
        new URL("/api/local/session", options.baseUrl),
        {
          credentials: "include",
          headers: await createDesktopHeaders(options.tokenProvider),
        },
      );

      return response;
    })()
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao carregar sessão local")),
          );
        }

        return read(
          response,
          localSessionSnapshotResponseSchema,
          "GET /api/local/session",
          uiText("Falha ao carregar sessão local"),
        );
      })
      .catch((error) => {
        localSessionCache = null;
        throw error;
      });

    localSessionCache = {
      expiresAt: now + 5_000,
      promise,
    };

    return promise;
  }

  const stubs = desktopEndpointStubs();

  return {
    ...stubs,
    units: {
      ...stubs.units,
      // The reads degrade to what the local session knows (or to nothing);
      // managing units and assignments is online-only.
      async getDashboardUnits() {
        const session = await getLocalSessionSnapshot();
        return buildDesktopUnitsResponse(session.data);
      },
      async listAdminUnits() {
        return emptyGovernanceResponse();
      },
      async listAdminMembers() {
        return emptyGovernanceResponse();
      },
      async listAdminActivity() {
        return emptyGovernanceResponse();
      },
    },
    customerGroups: {
      // Customer groups are a cloud-only lab feature; desktop/offline can't
      // provision CLIENT orgs. Reads degrade to empty, writes are unsupported.
      ...stubs.customerGroups,
      async list() {
        return { data: [] };
      },
      async listMembers() {
        return [];
      },
      async listInvitations() {
        return [];
      },
    },
    access: {
      async getFinanceAccess() {
        return desktopFinanceAccess();
      },
    },
    // Self-serve activation is a cloud concern: a desktop install is reached by
    // a laboratory that already has an account.
    sso: {
      ...stubs.sso,
      async getProviders() {
        return desktopSsoSettings();
      },
      // The desktop signs in through its own flow: no one-button SSO.
      async instanceProvider() {
        return { provider: null };
      },
    },
    apiKeys: {
      ...stubs.apiKeys,
      async list() {
        return { data: [] };
      },
    },
    entityLabels: {
      ...stubs.entityLabels,
      // No record labels offline: the links render without one.
      async getNonConformance() {
        return null;
      },
      async getCapa() {
        return null;
      },
      async getCompetence() {
        return null;
      },
    },
    certificateNumbering: {
      ...stubs.certificateNumbering,
      // The desktop shows the default profile; it never reads or writes the real one.
      async getProfile() {
        return desktopCertificateNumberingProfile();
      },
    },
    portalDomains: {
      ...stubs.portalDomains,
      async get() {
        return desktopPortalDomain();
      },
    },
    emailDomains: {
      ...stubs.emailDomains,
      async get() {
        return desktopEmailDomain();
      },
    },
    notifications: {
      async getUnreadCount() {
        return { count: 0 };
      },
      async listRecent() {
        return {
          data: [],
          pagination: { page: 1, limit: 5, total: 0, totalPages: 0 },
        };
      },
      async markRead() {
        return {
          message: "0 notificacao(oes) marcada(s) como lida(s)",
          updatedIds: [],
        };
      },
      async markAllRead() {
        return {
          message: "0 notificacao(oes) marcada(s) como lida(s)",
          count: 0,
        };
      },
      async getPreferences() {
        return desktopNotificationPreferences();
      },
      async updatePreferences({ body }) {
        return {
          ...desktopNotificationPreferences(),
          ...body,
          // Mirror the server-side schema defaults (inApp/email default true)
          // that zValidator would apply before echoing the preferences back.
          preferences: Object.fromEntries(
            Object.entries(body.preferences ?? {}).map(([key, value]) => [
              key,
              { inApp: value.inApp ?? true, email: value.email ?? true },
            ]),
          ),
        };
      },
    },
    signatures: {
      ...stubs.signatures,
      async getMine() {
        return { hasSignature: false };
      },
    },
    signingCertificates: {
      ...stubs.signingCertificates,
      async list() {
        return {
          certificates: [],
          unit: { unitId: null, unitName: null },
          requireSignature: false,
          unsignedIssuance: { enabled: false, reason: null },
        };
      },
    },
    customers: {
      ...stubs.customers,
      // Read-through from the local mirror: the local server answers the
      // definitions' own response schemas (`apps/local-server/src/contract.test.ts`).
      list: localCustomers.list,
      get: localCustomers.get,
    },
    assets: {
      ...stubs.assets,
      // Read-through from the local mirror, and the offline intake stub: the
      // local server answers the definitions' own response schemas
      // (`apps/local-server/src/contract.test.ts`).
      list: localAssets.list,
      create: localAssets.create,
      get: localAssets.get,
    },
    // Read-through from the local mirror: the local server answers the
    // definition's own response schema (`apps/local-server/src/contract.test.ts`).
    assetTypes: { list: localAssetTypes.list },
    environmentalLimits: {
      ...stubs.environmentalLimits,
      // Read-through from the local mirror (`apps/local-server/src/contract.test.ts`).
      effective: localEnvironmentalLimits.effective,
      // The limits of the active unit come from the session snapshot, not
      // from a local-server route.
      async list() {
        const session = await getLocalSessionSnapshot();
        const activeUnitId = session.data?.permissions.activeUnitId ?? null;
        return {
          limits: (session.data?.environmentalLimits ?? [])
            .map(environmentalLimitFromUnknown)
            .filter((limit): limit is EnvironmentalLimit => {
              if (!limit) return false;
              return activeUnitId === null || limit.unitId === activeUnitId;
            }),
          unit: {
            unitId: activeUnitId,
            unitName:
              session.data?.activeUnits.find((unit) => unit.id === activeUnitId)
                ?.name ?? null,
          },
        };
      },
    },
    // Opening an account happens on the cloud, before any desktop shell exists.
    integrations: {
      ...stubs.integrations,
      async list() {
        return { data: [] };
      },
    },
    materials: {
      // Material catalog is cloud-only in v1; the desktop SO flow keeps the
      // free-form part-item fallback. Reads degrade to empty, writes are
      // unsupported offline.
      ...stubs.materials,
      async list() {
        return {
          data: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        };
      },
    },
    methods: {
      ...stubs.methods,
      // Read-through from the local mirror: the local server answers the
      // definitions' own response schemas (`apps/local-server/src/contract.test.ts`).
      list: localMethods.list,
      get: localMethods.get,
    },
    standards: {
      ...stubs.standards,
      // Read-through from the local mirror: the local server answers the
      // definitions' own response schemas (`apps/local-server/src/contract.test.ts`).
      list: localStandards.list,
      get: localStandards.get,
      listCompositionProfiles: localStandards.listCompositionProfiles,
    },
    jobs: {
      ...stubs.jobs,
      // Plain text, cloud-only (the desktop prints through its own bridge).
      async getLabelCommands() {
        throw desktopUnsupportedError(
          "Geração de comandos da etiqueta",
          "web-api",
        );
      },
      // The offline reads and the field-capture saves go to the local server,
      // which answers the definitions' own response schemas
      // (`apps/local-server/src/contract.test.ts`).
      list: localJobs.list,
      get: localJobs.get,
      saveExecution: localJobs.saveExecution,
      submitExecution: localJobs.submitExecution,
    },
    serviceOrders: {
      ...stubs.serviceOrders,
      // The offline reads and the intake command go to the local server, which
      // answers the definitions' own response schemas
      // (`apps/local-server/src/contract.test.ts`).
      list: localServiceOrders.list,
      get: localServiceOrders.get,
      /**
       * Desktop resolves the route id against the local store. The local id is
       * already opaque, so an offline-created OS — which has no cloud publicId
       * until it syncs — stays reachable by the same URL shape.
       */
      getByPublicId: ({ params }) =>
        localServiceOrders.get({ params: { id: params.publicId } }),
      create: localServiceOrders.create,
    },
    sync: {
      async getSession() {
        return getLocalSessionSnapshot();
      },
      async reconcile() {
        // Push-then-pull, awaited and unthrottled — the caller is holding a
        // just-succeeded cloud command and needs the local cache to catch up
        // before the next read. Deliberately does not throw: the command
        // already happened, and surfacing a sync failure as an action failure
        // would be a lie.
        try {
          const response = await fetchImpl(
            new URL("/api/local/sync/push", options.baseUrl),
            {
              method: "POST",
              credentials: "include",
              headers: await createDesktopHeaders(options.tokenProvider),
            },
          );

          if (!response.ok) {
            return {
              reconciled: false,
              reason: `local-sync-http-${response.status}`,
            };
          }

          return { reconciled: true };
        } catch (error) {
          return {
            reconciled: false,
            reason:
              error instanceof Error ? error.message : "local-sync-failed",
          };
        }
      },
      async listConflicts(input = {}) {
        const url = new URL("/api/local/sync/conflicts", options.baseUrl);

        if (input.status) {
          url.searchParams.set("status", input.status);
        }

        if (input.limit) {
          url.searchParams.set("limit", String(input.limit));
        }

        const response = await fetchImpl(url, {
          credentials: "include",
          headers: await createDesktopHeaders(options.tokenProvider),
        });

        if (!response.ok) {
          throw new Error(
            translateUiText(
              uiText("Falha ao carregar conflitos de sincronização"),
            ),
          );
        }

        return read(
          response,
          localSyncConflictsResponseSchema,
          "GET /api/local/sync/conflicts",
          uiText("Falha ao carregar conflitos de sincronização"),
        );
      },
      async resolveConflict(id, status = "resolved", reason) {
        const response = await fetchImpl(
          new URL(
            `/api/local/sync/conflicts/${encodeURIComponent(id)}/resolve`,
            options.baseUrl,
          ),
          {
            method: "POST",
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider, {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify({ status, ...(reason ? { reason } : {}) }),
          },
        );

        if (response.status === 422) {
          // The desktop asks for the reason (readings are being discarded): say so.
          const answer: unknown = await response.json().catch(() => null);
          const message =
            answer !== null &&
            typeof answer === "object" &&
            "error" in answer &&
            typeof answer.error === "string"
              ? answer.error
              : null;
          throw new Error(
            message ??
              translateUiText(
                uiText("Informe o motivo para descartar esta alteração."),
              ),
          );
        }

        if (!response.ok) {
          throw new Error(
            translateUiText(
              uiText("Falha ao resolver conflito de sincronização"),
            ),
          );
        }

        return read(
          response,
          localSyncConflictResolveResponseSchema,
          "POST /api/local/sync/conflicts/:id/resolve",
          uiText("Falha ao resolver conflito de sincronização"),
        );
      },
      async listDeadEvents() {
        const response = await fetchImpl(
          new URL("/api/local/sync/dead-events", options.baseUrl),
          {
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider),
          },
        );

        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao carregar eventos recusados")),
          );
        }

        return read(
          response,
          localDeadOutboxEventsResponseSchema,
          "GET /api/local/sync/dead-events",
          uiText("Falha ao carregar eventos recusados"),
        );
      },
      async listBlockedEvents() {
        const response = await fetchImpl(
          new URL("/api/local/sync/blocked-events", options.baseUrl),
          {
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider),
          },
        );

        if (!response.ok) {
          throw new Error(
            translateUiText(
              uiText("Falha ao carregar alterações aguardando envio"),
            ),
          );
        }

        return read(
          response,
          localBlockedOutboxEventsResponseSchema,
          "GET /api/local/sync/blocked-events",
          uiText("Falha ao carregar alterações aguardando envio"),
        );
      },
      async discardDeadEvent(eventId, reason) {
        const response = await fetchImpl(
          new URL(
            `/api/local/sync/dead-events/${encodeURIComponent(eventId)}/discard`,
            options.baseUrl,
          ),
          {
            method: "POST",
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider, {
              "Content-Type": "application/json",
            }),
            body: JSON.stringify(reason ? { reason } : {}),
          },
        );

        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao descartar o evento recusado")),
          );
        }

        return read(
          response,
          localDeadOutboxEventDiscardResponseSchema,
          "POST /api/local/sync/dead-events/:eventId/discard",
          uiText("Falha ao descartar o evento recusado"),
        );
      },
      async requeueDeadEvent(eventId) {
        const response = await fetchImpl(
          new URL(
            `/api/local/sync/dead-events/${encodeURIComponent(eventId)}/requeue`,
            options.baseUrl,
          ),
          {
            method: "POST",
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider),
          },
        );

        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao reenviar o evento recusado")),
          );
        }

        return read(
          response,
          localDeadOutboxEventRequeueResponseSchema,
          "POST /api/local/sync/dead-events/:eventId/requeue",
          uiText("Falha ao reenviar o evento recusado"),
        );
      },
    },
    attachments: {
      async list(input = {}) {
        const url = new URL("/api/attachments", options.baseUrl);

        if (input.entityType) {
          url.searchParams.set("entityType", input.entityType);
        }

        if (input.entityId) {
          url.searchParams.set("entityId", input.entityId);
        }

        if (input.limit) {
          url.searchParams.set("limit", String(input.limit));
        }

        const response = await fetchImpl(url, {
          credentials: "include",
          headers: await createDesktopHeaders(options.tokenProvider),
        });

        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao carregar anexos locais")),
          );
        }

        return read(
          response,
          localAttachmentsResponseSchema,
          "GET /api/attachments",
          uiText("Falha ao carregar anexos locais"),
        );
      },
      async upload(input) {
        const formData = new FormData();
        formData.set("entityType", input.entityType);
        formData.set("entityId", input.entityId);
        formData.set("file", input.file, input.fileName);

        const response = await fetchImpl(
          new URL("/api/attachments", options.baseUrl),
          {
            method: "POST",
            credentials: "include",
            headers: await createDesktopHeaders(options.tokenProvider),
            body: formData,
          },
        );

        if (!response.ok) {
          throw new Error(
            translateUiText(uiText("Falha ao anexar arquivo local")),
          );
        }

        return read(
          response,
          localAttachmentSchema,
          "POST /api/attachments",
          uiText("Falha ao anexar arquivo local"),
        );
      },
    },
  };
}

function withDesktopLocalFirstReadThroughSync<TNamespace extends object>(
  cloudNamespace: TNamespace,
  localNamespace: TNamespace,
  localApi: CalibraApi,
  readMethods: Array<keyof TNamespace>,
  requestBackgroundSync: () => void,
): TNamespace {
  const namespace = { ...cloudNamespace };

  for (const method of readMethods) {
    const cloudMethod: unknown = cloudNamespace[method];
    const localMethod: unknown = localNamespace[method];

    if (
      !isAsyncNamespaceMethod(cloudMethod) ||
      !isAsyncNamespaceMethod(localMethod)
    ) {
      continue;
    }

    Object.defineProperty(namespace, method, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: async (...args: unknown[]) => {
        if (await hasBootstrappedLocalCache(localApi)) {
          try {
            const result = await localMethod(...args);
            requestBackgroundSync();
            return result;
          } catch (localError) {
            try {
              return await cloudMethod(...args);
            } catch (cloudError) {
              if (isDesktopOfflineError(cloudError)) {
                throw localError;
              }

              throw cloudError;
            }
          }
        }

        try {
          return await cloudMethod(...args);
        } catch (error) {
          if (!isDesktopOfflineError(error)) {
            throw error;
          }

          if (!(await hasBootstrappedLocalCache(localApi))) {
            throw new Error(
              getDesktopDataPolicyUnavailableMessage(
                "local-first-read-through-sync",
              ),
              { cause: error },
            );
          }

          return localMethod(...args);
        }
      },
    });
  }

  return namespace;
}

function isAsyncNamespaceMethod(
  value: unknown,
): value is (...args: unknown[]) => Promise<unknown> {
  return typeof value === "function";
}

const HYBRID_LOCAL_METHOD_POLICIES: readonly DataPolicy[] = [
  "local-command-sync",
  "local-only",
];

/**
 * Composes the desktop hybrid client from `calibraApiPolicyRegistry` — the
 * single place a method's offline availability is declared. Per namespace:
 * `local-first-read-through-sync` methods get the read-through wrapper,
 * `local-command-sync` / `local-only` methods route to the local adapter, and
 * everything else keeps the cloud implementation. Reclassifying a method in
 * the registry is all it takes to reroute it here.
 */
export function composeDesktopHybridApi(
  cloud: CalibraApi,
  local: CalibraApi,
  requestBackgroundSync: () => void,
): CalibraApi {
  const hybrid: CalibraApi = { ...cloud };

  for (const namespace of listCalibraApiNamespaces()) {
    assignHybridNamespace(
      hybrid,
      namespace,
      cloud,
      local,
      requestBackgroundSync,
    );
  }

  return hybrid;
}

function assignHybridNamespace<TNamespace extends CalibraApiNamespace>(
  hybrid: CalibraApi,
  namespace: TNamespace,
  cloud: CalibraApi,
  local: CalibraApi,
  requestBackgroundSync: () => void,
): void {
  const readThroughMethods = listCalibraApiNamespaceMethodsWithPolicy(
    namespace,
    ["local-first-read-through-sync"],
  );
  const localMethods = listCalibraApiNamespaceMethodsWithPolicy(
    namespace,
    HYBRID_LOCAL_METHOD_POLICIES,
  );

  if (readThroughMethods.length === 0 && localMethods.length === 0) {
    // Cloud-only namespace: keep the cloud implementation untouched.
    return;
  }

  const composed =
    readThroughMethods.length > 0
      ? withDesktopLocalFirstReadThroughSync(
          cloud[namespace],
          local[namespace],
          local,
          readThroughMethods,
          requestBackgroundSync,
        )
      : { ...cloud[namespace] };

  for (const method of localMethods) {
    composed[method] = local[namespace][method];
  }

  hybrid[namespace] = composed;
}

export function createDesktopBackgroundSyncRequester(
  options: CreateDesktopApiClientOptions,
): () => void {
  const fetchImpl = options.fetch ?? fetch;
  let pending: Promise<void> | null = null;
  let lastStartedAt = 0;

  return () => {
    const now = Date.now();
    if (pending || now - lastStartedAt < 60_000) {
      return;
    }

    lastStartedAt = now;
    pending = (async () => {
      const response = await fetchImpl(
        new URL("/api/local/sync/retry", options.baseUrl),
        {
          method: "POST",
          credentials: "include",
          headers: await createDesktopHeaders(options.tokenProvider),
        },
      );

      if (!response.ok) {
        throw new Error(
          translateUiText(
            uiText("Falha ao atualizar sincronização local em segundo plano"),
          ),
        );
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        pending = null;
      });
  };
}

async function hasBootstrappedLocalCache(localApi: CalibraApi) {
  try {
    const session = await localApi.sync.getSession();
    return Boolean(session.data?.syncCursor);
  } catch {
    return false;
  }
}

function isDesktopOfflineError(error: unknown) {
  if (!(error instanceof Error)) return false;
  // The cloud transport already turned a dropped request into this error.
  if (isNetworkFailure(error)) return true;

  return /fetch|network|failed to fetch|load failed|connection|err_/i.test(
    error.message,
  );
}

function buildDesktopUnitsResponse(
  session: LocalSessionSnapshotResponse["data"],
): UnitsContext | null {
  if (!session) return null;

  const activeUnitId = session.permissions.activeUnitId;
  const activeUnit =
    session.activeUnits.find((unit) => unit.id === activeUnitId) ??
    session.activeUnits[0] ??
    null;
  const canAccessAllUnits = session.permissions.canAccessAllUnits;
  const selectedUnitScope =
    canAccessAllUnits && !activeUnitId ? ("all" as const) : ("unit" as const);
  const effectiveRole =
    session.permissions.unitRole ?? session.permissions.role ?? "member";
  const unitSummaries = session.activeUnits.map((unit) => ({
    id: unit.id,
    name: unit.name,
    slug: slugifyUnitName(unit.name, unit.id),
    role: unit.role ?? effectiveRole,
  }));

  return {
    activeUnitId: activeUnit?.id ?? null,
    activeUnitName: activeUnit?.name ?? null,
    selectedUnitScope,
    canAccessAllUnits,
    data: unitSummaries,
    viewer: {
      isGlobalManager: canAccessAllUnits,
      canManageOrganizationUnits: false,
      canManageAssignments: false,
      canManageGlobalRoles: false,
      canViewGovernance: false,
      canAccessConsolidatedView: canAccessAllUnits,
      managedUnitIds: [],
    },
    scopeSummary: {
      isConsolidated: selectedUnitScope === "all",
      activeUnitId: activeUnit?.id ?? null,
      activeUnitName: activeUnit?.name ?? null,
      accessibleUnitsCount: unitSummaries.length,
      managedUnitsCount: 0,
      effectiveRole,
      effectiveRoleLabel: roleLabel(effectiveRole),
      label:
        selectedUnitScope === "all"
          ? translateUiText(uiText("Todas as unidades"))
          : (activeUnit?.name ?? translateUiText(uiText("Unidade local"))),
      description:
        selectedUnitScope === "all"
          ? translateUiText(
              uiText(
                "Dados locais sincronizados de todas as unidades acessiveis neste dispositivo.",
              ),
            )
          : translateUiText(
              uiText(
                "Dados locais sincronizados para a unidade ativa neste dispositivo.",
              ),
            ),
    },
  };
}

function slugifyUnitName(name: string, id: number) {
  return slugify(name) || `unit-${id}`;
}

function roleLabel(role: string) {
  switch (role) {
    case "admin":
    case "owner":
      return translateUiText(uiText("Administrador"));
    case "technical_manager":
      return translateUiText(uiText("Responsável técnico"));
    case "unit_admin":
      return translateUiText(uiText("Admin. da unidade"));
    case "technician":
      return translateUiText(uiText("Técnico"));
    default:
      return translateUiText(uiText("Membro"));
  }
}

function desktopFinanceAccess(): FinanceAccessResponse {
  return {
    canReadFinancial: false,
    canManageFinancial: false,
    canExportFinancial: false,
    role: "desktop",
  };
}

function desktopSsoSettings(): SsoSettingsResponse {
  return {
    provider: null,
    access: {
      role: "desktop",
      canCreate: false,
      canManage: false,
      canDelete: false,
    },
  };
}

function desktopCertificateNumberingProfile(): CertificateNumberingProfileResponse {
  const config: CertificateNumberingConfig = {
    labCode: "CAL",
    projectCode: null,
    numberTemplate: "{labCode}-{yyyy}-{seq}",
    certificateNameTemplate: "Certificado {number}",
    sequence: {
      resetScope: "year",
      startAt: 1,
      increment: 1,
      padding: 4,
    },
  };

  return {
    profile: {
      id: null,
      name: "Padrao",
      config,
      createdAt: null,
      updatedAt: null,
    },
    example: {
      number: "CAL-2026-0123",
      name: "Certificado CAL-2026-0123",
      sequenceKey: "year:2026",
    },
    supportedTokens: [
      "{labCode}",
      "{labName}",
      "{labSlug}",
      "{projectCode}",
      "{yyyy}",
      "{yy}",
      "{mm}",
      "{mon}",
      "{dd}",
      "{seq}",
      "{number}",
    ],
  };
}

function desktopEmailDomain(): EmailDomainResponse {
  return {
    domain: null,
    statusSummary: {
      status: "not_configured",
      canActivate: false,
      message: translateUiText(
        uiText("Domínio de e-mail próprio requer a API web/nuvem."),
      ),
      keyHealth: { status: "ok", lastError: null },
    },
  };
}

function desktopPortalDomain(): PortalDomainResponse {
  return {
    portalBaseUrl: "",
    domain: null,
    statusSummary: {
      status: "not_configured",
      readiness: "not_ready",
      canActivate: false,
      message: translateUiText(
        uiText("Domínio customizado do portal requer a API web/nuvem."),
      ),
      diagnostics: {
        host: null,
        expectedValue: null,
        observedValues: [],
      },
    },
  };
}

function environmentalLimitFromUnknown(
  value: unknown,
): EnvironmentalLimit | null {
  if (!value || typeof value !== "object") return null;
  const id = parseNumericValue(Reflect.get(value, "id"));
  const unitId = parseNumericValue(Reflect.get(value, "unitId"));

  if (id === null || unitId === null) return null;

  return {
    id,
    unitId,
    assetTypeId: parseNumericValue(Reflect.get(value, "assetTypeId")),
    assetTypeName:
      typeof Reflect.get(value, "assetTypeName") === "string"
        ? Reflect.get(value, "assetTypeName")
        : null,
    temperatureMin: parseNumericValue(Reflect.get(value, "temperatureMin")),
    temperatureMax: parseNumericValue(Reflect.get(value, "temperatureMax")),
    humidityMin: parseNumericValue(Reflect.get(value, "humidityMin")),
    humidityMax: parseNumericValue(Reflect.get(value, "humidityMax")),
    pressureMin: parseNumericValue(Reflect.get(value, "pressureMin")),
    pressureMax: parseNumericValue(Reflect.get(value, "pressureMax")),
    createdAt:
      typeof Reflect.get(value, "createdAt") === "string"
        ? Reflect.get(value, "createdAt")
        : null,
    updatedAt:
      typeof Reflect.get(value, "updatedAt") === "string"
        ? Reflect.get(value, "updatedAt")
        : null,
  };
}

function desktopNotificationPreferences(): NotificationPreferencesResponse {
  return {
    preferences: {},
    emailEnabled: false,
    notifySelfActions: false,
    digestFrequency: "NONE",
  };
}
