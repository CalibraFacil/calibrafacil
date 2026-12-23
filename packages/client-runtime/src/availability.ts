import { uiText, uiTextRecord } from "@calibra-facil/shared/ui-text";
import {
  getCalibraApiDataPolicy,
  type CalibraApiMethod,
  type CalibraApiNamespace,
  type DataPolicy,
} from "./data-policy";

export type CloudReachability = "reachable" | "unreachable" | "unknown";

export type LocalRuntimeHealth = "healthy" | "unavailable" | "unknown";

export type RuntimeHealthSnapshot = {
  isDesktop: boolean;
  cloud: CloudReachability;
  localRuntime: LocalRuntimeHealth;
  localCacheBootstrapped: boolean;
  pendingOutboxCount: number;
  conflictCount: number;
};

export type OperationTargetState = {
  synced?: boolean;
  hasPendingLocalChanges?: boolean;
};

type OperationUnavailableReason =
  | "cloud-unreachable"
  | "local-runtime-unavailable"
  | "initial-sync-required"
  | "entity-not-synced"
  | "entity-has-pending-changes";

type OperationSource =
  | "cloud"
  | "local-cache"
  | "local-queue"
  | "local-runtime";

export type OperationAvailability =
  | {
      available: true;
      source: OperationSource;
      policy: DataPolicy;
      staleness?: "local-cache-may-lag-cloud";
    }
  | {
      available: false;
      reason: OperationUnavailableReason;
      policy: DataPolicy;
      message: string;
      resolvableBySync: boolean;
    };

const unavailableMessages = uiTextRecord({
  "cloud-unreachable": uiText(
    "Disponível apenas online. Esta ação precisa da API da nuvem: verifique a conexão e tente novamente.",
  ),
  "local-runtime-unavailable": uiText(
    "O serviço local do desktop não está disponível. Reinicie o aplicativo e tente novamente.",
  ),
  "initial-sync-required": uiText(
    "O cache local ainda não foi baixado. Conecte-se à internet e faça a primeira sincronização.",
  ),
  "entity-not-synced": uiText(
    "Este registro ainda não foi enviado para a nuvem. Sincronize antes de executar esta ação.",
  ),
  "entity-has-pending-changes": uiText(
    "Há alterações locais deste registro aguardando envio. Sincronize antes de executar esta ação.",
  ),
} as const satisfies Record<OperationUnavailableReason, string>);

const RESOLVABLE_BY_SYNC: ReadonlySet<OperationUnavailableReason> = new Set([
  "initial-sync-required",
  "entity-not-synced",
  "entity-has-pending-changes",
]);

export type EvaluateOperationAvailabilityInput<
  TNamespace extends CalibraApiNamespace,
> = {
  namespace: TNamespace;
  method: CalibraApiMethod<TNamespace>;
  health: RuntimeHealthSnapshot;
  target?: OperationTargetState;
};

export function evaluateOperationAvailability<
  TNamespace extends CalibraApiNamespace,
>({
  namespace,
  method,
  health,
  target,
}: EvaluateOperationAvailabilityInput<TNamespace>): OperationAvailability {
  return evaluatePolicyAvailability(
    getCalibraApiDataPolicy(namespace, method),
    health,
    target,
  );
}

function evaluatePolicyAvailability(
  policy: DataPolicy,
  health: RuntimeHealthSnapshot,
  target: OperationTargetState | undefined,
): OperationAvailability {
  if (!health.isDesktop) {
    return evaluateBrowserAvailability(policy, health);
  }

  switch (policy) {
    case "cloud-only":
      return evaluateCloudCommand(policy, health, target);
    case "local-first-read-through-sync":
      return evaluateLocalFirstRead(policy, health);
    case "local-command-sync":
      return evaluateLocalRuntime(policy, health, "local-queue");
    case "local-only":
      return evaluateLocalRuntime(policy, health, "local-runtime");
  }
}

export type OperationRef = {
  namespace: CalibraApiNamespace;
  method: string;
  policy: DataPolicy;
};

export function operation<TNamespace extends CalibraApiNamespace>(
  namespace: TNamespace,
  method: CalibraApiMethod<TNamespace>,
): OperationRef {
  return {
    namespace,
    method,
    policy: getCalibraApiDataPolicy(namespace, method),
  };
}

export function evaluateOperationsAvailability({
  operations,
  health,
  target,
}: {
  operations: readonly [OperationRef, ...OperationRef[]];
  health: RuntimeHealthSnapshot;
  target?: OperationTargetState;
}): OperationAvailability {
  const [head, ...rest] = operations;
  const first = evaluatePolicyAvailability(head.policy, health, target);
  if (!first.available) {
    return first;
  }

  for (const ref of rest) {
    const result = evaluatePolicyAvailability(ref.policy, health, target);
    if (!result.available) {
      return result;
    }
  }

  return first;
}

function evaluateBrowserAvailability(
  policy: DataPolicy,
  health: RuntimeHealthSnapshot,
): OperationAvailability {
  if (health.cloud === "unreachable") {
    return unavailable(policy, "cloud-unreachable");
  }

  return { available: true, source: "cloud", policy };
}

function evaluateCloudCommand(
  policy: DataPolicy,
  health: RuntimeHealthSnapshot,
  target: OperationTargetState | undefined,
): OperationAvailability {
  if (health.cloud === "unreachable") {
    return unavailable(policy, "cloud-unreachable");
  }

  if (target?.synced === false) {
    return unavailable(policy, "entity-not-synced");
  }

  if (target?.hasPendingLocalChanges === true) {
    return unavailable(policy, "entity-has-pending-changes");
  }

  return { available: true, source: "cloud", policy };
}

function evaluateLocalFirstRead(
  policy: DataPolicy,
  health: RuntimeHealthSnapshot,
): OperationAvailability {
  if (health.localCacheBootstrapped && health.localRuntime !== "unavailable") {
    return {
      available: true,
      source: "local-cache",
      policy,
      staleness: "local-cache-may-lag-cloud",
    };
  }

  if (health.cloud === "unreachable") {
    return unavailable(
      policy,
      health.localRuntime === "unavailable"
        ? "local-runtime-unavailable"
        : "initial-sync-required",
    );
  }

  return { available: true, source: "cloud", policy };
}

function evaluateLocalRuntime(
  policy: DataPolicy,
  health: RuntimeHealthSnapshot,
  source: Extract<OperationSource, "local-queue" | "local-runtime">,
): OperationAvailability {
  if (health.localRuntime === "unavailable") {
    return unavailable(policy, "local-runtime-unavailable");
  }

  return { available: true, source, policy };
}

function unavailable(
  policy: DataPolicy,
  reason: OperationUnavailableReason,
): OperationAvailability {
  return {
    available: false,
    reason,
    policy,
    message: unavailableMessages[reason],
    resolvableBySync: RESOLVABLE_BY_SYNC.has(reason),
  };
}
