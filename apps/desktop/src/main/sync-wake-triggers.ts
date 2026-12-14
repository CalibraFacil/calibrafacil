import { powerMonitor } from "electron";
import type { LocalServerClient } from "./local-server-client";

export function registerSyncWakeTriggers(
  client: Pick<LocalServerClient, "wakeSync">,
) {
  powerMonitor.on("resume", () => {
    void client.wakeSync("reconnect");
  });

  powerMonitor.on("unlock-screen", () => {
    void client.wakeSync("reconnect");
  });
}
