import type {
  LocalDatabasePartition,
  LocalPartitionActivationRequest,
  LocalPartitionActivationResult,
} from "@calibra-facil/contracts";
import {
  describeLocalPartitionRefusal,
  resolveLocalPartitionActivation,
} from "./local-partition-activation";
import type { LocalServerManagerState } from "./local-server-manager";

export type LocalServerCloudOptions = {
  cloudApiUrl: string | null;
  cloudProxyToken: string | null;
  autoStartSync?: boolean;
};

export type LocalPartitionControllerDeps = {
  server: {
    readonly state: LocalServerManagerState;
    start(
      options: LocalServerCloudOptions & {
        partition: LocalDatabasePartition | null;
      },
    ): Promise<unknown>;
    stop(): void;
  };
  store: {
    load(): Promise<{ partition: LocalDatabasePartition } | null>;
    remember(partition: LocalDatabasePartition): Promise<unknown>;
  };
  sync: {
    syncStatus(): Promise<{
      scheduler?: { syncing?: boolean } | null | undefined;
    }>;
    postSyncAction(pathname: string): Promise<unknown>;
  };
  publishSyncStatus(): Promise<void>;
  log: Pick<Console, "log" | "warn" | "error">;
  settlePollMs?: number;
};

const SETTLE_ATTEMPTS = 40;

export class LocalPartitionController {
  #active: LocalDatabasePartition | null = null;
  #cloudOptions: LocalServerCloudOptions = {
    cloudApiUrl: null,
    cloudProxyToken: null,
  };
  #queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: LocalPartitionControllerDeps) {}

  get active() {
    return this.#active;
  }

  useCloud(options: LocalServerCloudOptions) {
    this.#cloudOptions = options;
  }

  async startAtLaunch(options: { packaged: boolean }) {
    const remembered = (await this.deps.store.load())?.partition ?? null;

    if (options.packaged && !remembered) {
      this.deps.log.log(
        "[desktop-startup] no authorized partition; local server idle",
      );
      return;
    }

    try {
      await this.deps.server.start({
        ...this.#cloudOptions,
        partition: remembered,
      });
      this.#active = remembered;
    } catch (error) {
      this.deps.log.error("[desktop-startup] local server failed to start", {
        error: errorMessage(error),
      });
    }
  }

  activate(
    input: LocalPartitionActivationRequest,
  ): Promise<LocalPartitionActivationResult> {
    const queued = this.#queue
      .catch(() => undefined)
      .then(() => this.#activateOnce(input));

    this.#queue = queued.then(
      () => undefined,
      () => undefined,
    );

    return queued;
  }

  async #activateOnce(
    input: LocalPartitionActivationRequest,
  ): Promise<LocalPartitionActivationResult> {
    const { server, store, log } = this.deps;
    const decision = resolveLocalPartitionActivation({
      requested: input.partition,
      identityVerified: input.identityVerified,
      running: this.#active,
      remembered: (await store.load())?.partition ?? null,
    });

    if (decision.action === "idle") {
      return { status: "idle" };
    }

    if (decision.action === "refuse") {
      log.warn("[desktop-partition] refused", { reason: decision.reason });
      return {
        status: "refused",
        reason: decision.reason,
        message: describeLocalPartitionRefusal(decision.reason),
      };
    }

    if (decision.action === "reuse") {
      return {
        status: "active",
        partition: decision.partition,
        switched: false,
      };
    }

    const target =
      decision.action === "switch" ? decision.to : decision.partition;

    const serverNeedsRestart = server.state !== "stopped";
    const switched = decision.action === "switch" || serverNeedsRestart;

    if (switched) {
      await this.#quiesceSync();
      server.stop();
    }

    try {
      await server.start({ ...this.#cloudOptions, partition: target });
    } catch (error) {
      this.#active = null;
      server.stop();
      log.error("[desktop-partition] failed to open partition", {
        error: errorMessage(error),
      });

      return {
        status: "failed",
        message:
          "Não foi possível abrir os dados locais desta conta neste computador.",
      };
    }

    this.#active = target;

    if (decision.action === "switch" || !decision.offline) {
      await store.remember(target);
    }

    await this.deps.publishSyncStatus();

    return { status: "active", partition: target, switched };
  }

  async #quiesceSync() {
    const { sync, log } = this.deps;
    await sync.postSyncAction("/api/local/sync/pause");

    for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt += 1) {
      const status = await sync.syncStatus();
      if (status.scheduler?.syncing !== true) return;

      await new Promise((resolve) =>
        setTimeout(resolve, this.deps.settlePollMs ?? 250),
      );
    }

    log.warn("[desktop-partition] sync did not settle before switching");
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
