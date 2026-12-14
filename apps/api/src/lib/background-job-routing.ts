import { readJobsConfig } from "@calibra-facil/config";
import type {
  BackgroundJobMessage,
  QueueMessage,
} from "@calibra-facil/schemas";
import { isQueueMessage } from "@calibra-facil/db/queue";

export function getBackgroundJobsMode() {
  return readJobsConfig().mode;
}

export function routesToDatabaseQueue(
  message: BackgroundJobMessage,
): message is QueueMessage {
  if (!isQueueMessage(message)) {
    return false;
  }
  return getBackgroundJobsMode() === "queue";
}
