import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { DomainError } from "../../../lib/domain-errors";
import { jobNotFound } from "../job-access";
import { jobStatusConflict } from "./job-status-transitions";

function isOk<R extends { status: string }>(
  result: R,
): result is Extract<R, { status: "ok" }> {
  return result.status === "ok";
}

function refusalOf(result: object): DomainError | null {
  const error = Reflect.get(result, "error");
  return error instanceof DomainError ? error : null;
}

export async function requireJobCommandOk<R extends { status: string }>(
  reader: Pick<OrgExecutor, "select">,
  jobId: number,
  result: R,
): Promise<Extract<R, { status: "ok" }>> {
  if (isOk(result)) return result;
  if (result.status === "not_found") throw jobNotFound();
  if (result.status === "concurrent_update") {
    throw await jobStatusConflict(jobId, reader);
  }
  const error = refusalOf(result);
  if (error) throw error;
  throw new Error(`Unmapped job command result: ${result.status}`);
}
