import type { ContentfulStatusCode } from "hono/utils/http-status";
import { toRecord } from "@calibra-facil/shared/record";

function isContentfulStatus(status: number): status is ContentfulStatusCode {
  return (
    Number.isInteger(status) &&
    status >= 200 &&
    status <= 599 &&
    status !== 204 &&
    status !== 205 &&
    status !== 304
  );
}

export function toIdempotencyResponseStatus(
  status: number,
): ContentfulStatusCode | 204 {
  if (status === 204) return 204;
  return isContentfulStatus(status) ? status : 200;
}
