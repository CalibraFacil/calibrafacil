import type { ApiErrorJsonValue } from "@calibra-facil/contracts";

export function toApiErrorJson(value: unknown): ApiErrorJsonValue {
  return JSON.parse(JSON.stringify(value ?? null));
}
