import { withOrg } from "../../src/lib/org-context";
import {
  amendJob,
  type AmendJobCommand,
} from "../../src/domains/jobs/commands/amend-job";
import {
  cancelJob,
  type CancelJobCommand,
} from "../../src/domains/jobs/commands/cancel-job";

function actorOf(command: AmendJobCommand | CancelJobCommand) {
  return {
    userId: command.actor.userId,
    ipAddress: command.actor.ipAddress ?? null,
  };
}

export function cancelJobInOrg(command: CancelJobCommand) {
  return withOrg(command.organizationId, actorOf(command), (ctx) =>
    cancelJob(ctx, command),
  );
}

export function amendJobInOrg(command: AmendJobCommand) {
  return withOrg(command.organizationId, actorOf(command), (ctx) =>
    amendJob(ctx, command),
  );
}
