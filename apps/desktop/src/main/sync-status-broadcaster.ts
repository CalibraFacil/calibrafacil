import { syncStatusSnapshotSchema } from "@calibra-facil/contracts";
import { broadcastBridgeEvent } from "./ipc/bridge-ipc";
import type { LocalServerClient } from "./local-server-client";

type Windows = Parameters<typeof broadcastBridgeEvent>[0];

export class SyncStatusBroadcaster {
  constructor(
    private readonly client: Pick<LocalServerClient, "syncStatus">,
    private readonly windows: Windows,
  ) {}

  async publish() {
    broadcastBridgeEvent(
      this.windows,
      "onSyncStatus",
      syncStatusSnapshotSchema.parse(await this.client.syncStatus()),
    );
  }

  async publishSyncing() {
    const current = await this.client.syncStatus();
    broadcastBridgeEvent(
      this.windows,
      "onSyncStatus",
      syncStatusSnapshotSchema.parse({ ...current, state: "syncing" }),
    );
  }
}
