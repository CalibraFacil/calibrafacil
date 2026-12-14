import type { LocalPartitionController } from "../local-partition-controller";
import type { LocalPartitionStore } from "../local-partition-store";
import type { HandlersFor } from "./handler-types";

export function partitionHandlers(deps: {
  controller: Pick<LocalPartitionController, "activate">;
  store: Pick<LocalPartitionStore, "forget">;
}): HandlersFor<"activateLocalPartition" | "forgetOfflineAccess"> {
  return {
    activateLocalPartition: (request) => deps.controller.activate(request),
    forgetOfflineAccess: async () => {
      await deps.store.forget();
      return true;
    },
  };
}
