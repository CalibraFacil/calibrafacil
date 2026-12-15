import type {
  ApiErrorBody,
  ApiErrorCode,
  ApiErrorDetails,
} from "@calibra-facil/contracts";
import { isRecord } from "@calibra-facil/shared/record";

export function errorBody(
  code: ApiErrorCode,
  error: string,
  details?: ApiErrorDetails,
): ApiErrorBody {
  return details === undefined ? { error, code } : { error, code, details };
}

export function invalidBody(
  error: string,
  issues: readonly unknown[],
): ApiErrorBody {
  return errorBody("invalid_request", error, {
    issues: issues.flatMap((issue) =>
      isRecord(issue)
        ? [
            {
              path: Array.isArray(issue.path)
                ? issue.path.map(String).join(".")
                : "",
              message:
                typeof issue.message === "string" ? issue.message : "inválido",
            },
          ]
        : [],
    ),
  });
}
