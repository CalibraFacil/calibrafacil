import type { ExecuteJobInput } from "@calibra-facil/schemas";

export type JobExecutionPayload = ExecuteJobInput & {
  backdateReason?: string;
};
