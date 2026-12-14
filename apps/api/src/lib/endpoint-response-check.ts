import type { Context } from "hono";
import { isRecord } from "@calibra-facil/shared/record";

let checkInTests = false;

export function checkEndpointResponses(enabled = true) {
  checkInTests = enabled;
}

export function shouldCheckResponses(c: Context) {
  if (checkInTests) return true;
  const bindings: unknown = c.env;
  return isRecord(bindings) && bindings.NODE_ENV === "development";
}
