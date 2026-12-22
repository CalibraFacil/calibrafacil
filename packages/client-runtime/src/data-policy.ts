import { uiText, uiTextRecord } from "@calibra-facil/shared/ui-text";
import {
  ENDPOINT_GROUPS,
  endpointGroupPolicies,
  endpointPolicies,
  type DataPolicy,
  type EndpointGroupPolicies,
} from "@calibra-facil/contracts";
import type { CalibraApi } from "./types";

export type { DataPolicy };

type MethodKeys<TNamespace> = {
  [TKey in keyof TNamespace]: TNamespace[TKey] extends (
    ...args: never[]
  ) => unknown
    ? TKey
    : never;
}[keyof TNamespace] &
  string;

export type CalibraApiPolicyRegistry = {
  readonly [TNamespace in keyof CalibraApi]: {
    readonly [TMethod in MethodKeys<CalibraApi[TNamespace]>]: DataPolicy;
  };
};

export type CalibraApiNamespace = keyof CalibraApi;

export type CalibraApiMethod<TNamespace extends CalibraApiNamespace> =
  keyof (typeof calibraApiPolicyRegistry)[TNamespace] & string;

export type CalibraApiPolicyEntry = {
  namespace: CalibraApiNamespace;
  method: string;
  policy: DataPolicy;
};

export type CalibraApiMethodsWithPolicy<
  TNamespace extends CalibraApiNamespace,
  TPolicy extends DataPolicy,
> = {
  [TMethod in CalibraApiMethod<TNamespace>]: (typeof calibraApiPolicyRegistry)[TNamespace][TMethod] extends TPolicy
    ? TMethod
    : never;
}[CalibraApiMethod<TNamespace>];

const desktopDataPolicyUnavailableMessages = uiTextRecord({
  "cloud-only": uiText(
    "Esta tela depende da API da nuvem e não está disponível offline. Verifique a conexão e tente novamente.",
  ),
  "local-first-read-through-sync": uiText(
    "O cache local ainda não está pronto para esta tela. Conecte-se à internet e sincronize antes de depender do modo offline.",
  ),
  "local-command-sync": uiText(
    "Esta ação precisa ser salva no outbox local antes de sincronizar com a nuvem. Tente novamente ou verifique o status de sincronização.",
  ),
  "local-only": uiText(
    "Este recurso depende do runtime local do desktop. Reinicie o app se o serviço local não estiver disponível.",
  ),
} as const satisfies Record<DataPolicy, string>);

type EndpointRegistry = EndpointGroupPolicies<typeof ENDPOINT_GROUPS>;

type CalibraApiPolicyRegistryValue = Omit<EndpointRegistry, "jobs"> & {
  readonly jobs: EndpointRegistry["jobs"] & {
    readonly getLabelCommands: "cloud-only";
  };
  readonly sync: {
    readonly getSession: "local-only";
    readonly reconcile: "local-only";
    readonly listConflicts: "local-only";
    readonly resolveConflict: "local-only";
    readonly listDeadEvents: "local-only";
    readonly listBlockedEvents: "local-only";
    readonly discardDeadEvent: "local-only";
    readonly requeueDeadEvent: "local-only";
  };
  readonly attachments: {
    readonly list: "local-only";
    readonly upload: "local-command-sync";
  };
};

export const calibraApiPolicyRegistry: CalibraApiPolicyRegistryValue = {
  ...endpointGroupPolicies(ENDPOINT_GROUPS),
  jobs: {
    ...endpointPolicies(ENDPOINT_GROUPS.jobs),
    getLabelCommands: "cloud-only",
  },
  sync: {
    getSession: "local-only",
    reconcile: "local-only",
    listConflicts: "local-only",
    resolveConflict: "local-only",
    listDeadEvents: "local-only",
    listBlockedEvents: "local-only",
    discardDeadEvent: "local-only",
    requeueDeadEvent: "local-only",
  },
  attachments: {
    list: "local-only",
    upload: "local-command-sync",
  },
} as const satisfies CalibraApiPolicyRegistry;

export function getCalibraApiDataPolicy<TNamespace extends CalibraApiNamespace>(
  namespace: TNamespace,
  method: CalibraApiMethod<TNamespace>,
): DataPolicy {
  for (const [candidate, policy] of Object.entries(
    calibraApiPolicyRegistry[namespace],
  )) {
    if (candidate === method) {
      return policy;
    }
  }

  throw new Error(`Unknown Calibra API data policy: ${namespace}.${method}`);
}

export function getDesktopDataPolicyUnavailableMessage(
  policy: DataPolicy,
): string {
  return desktopDataPolicyUnavailableMessages[policy];
}

export function listCalibraApiPolicyEntries(): CalibraApiPolicyEntry[] {
  return listCalibraApiNamespaces().flatMap((namespace) => {
    const methods = calibraApiPolicyRegistry[namespace];
    return Object.entries(methods).map(([method, policy]) => ({
      namespace,
      method,
      policy,
    }));
  });
}

export function listCalibraApiNamespaces(): CalibraApiNamespace[] {
  return Object.keys(calibraApiPolicyRegistry).filter(isCalibraApiNamespace);
}

export function listCalibraApiNamespaceMethodsWithPolicy<
  TNamespace extends CalibraApiNamespace,
>(
  namespace: TNamespace,
  policies: readonly DataPolicy[],
): Array<keyof CalibraApi[TNamespace] & string> {
  const registryNamespace: Record<string, DataPolicy> =
    calibraApiPolicyRegistry[namespace];

  return Object.keys(registryNamespace).filter(
    (method): method is keyof CalibraApi[TNamespace] & string => {
      const policy = registryNamespace[method];
      return policy !== undefined && policies.includes(policy);
    },
  );
}

function isCalibraApiNamespace(value: string): value is CalibraApiNamespace {
  return value in calibraApiPolicyRegistry;
}
