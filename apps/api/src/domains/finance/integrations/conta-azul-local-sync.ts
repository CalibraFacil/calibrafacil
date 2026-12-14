import {
  ContaAzulSyncMessageSchema,
  type ContaAzulSyncMessage,
} from "@calibra-facil/schemas";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import { runIntegrationSync } from "./sync-run";
import { reportServerError } from "../../../lib/observability";

export async function dispatchContaAzulSync(message: ContaAzulSyncMessage) {
  const parsed = ContaAzulSyncMessageSchema.safeParse(message);
  if (!parsed.success) {
    throw new Error(
      `Refusing to start invalid Conta Azul sync: ${parsed.error.message}`,
    );
  }

  queueMicrotask(() => {
    runIntegrationSync({
      integrationId: message.integrationId,
      organizationId: message.organizationId,
      runId: message.runId,
      target: message.target,
      limit: message.limit,
      env: createWorkerRuntimeEnv(),
    }).catch((error) => {
      reportServerError(error, {
        surface: "conta-azul-local-sync",
        tags: {
          integrationId: message.integrationId,
          organizationId: message.organizationId,
          runId: message.runId,
          target: message.target,
        },
      });
    });
  });

  return { messageId: `local-${Date.now()}` };
}
