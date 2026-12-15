import type { Context } from "hono";
import {
  LocalDomainError,
  LocalNotFoundError,
  LocalUnprocessableError,
} from "@calibra-facil/local-db";
import { toApiErrorJson } from "@calibra-facil/contracts";
import { errorBody, invalidBody } from "./error-body";
import { log } from "./log";

export function handleLocalServerError(error: unknown, c: Context) {
  if (error instanceof LocalNotFoundError) {
    return c.json(errorBody("not_found", error.message), 404);
  }
  if (error instanceof LocalUnprocessableError) {
    return c.json(
      errorBody(
        "unprocessable",
        error.message,
        error.diagnostics === undefined
          ? undefined
          : { diagnostics: toApiErrorJson(error.diagnostics) },
      ),
      422,
    );
  }
  if (error instanceof LocalDomainError) {
    return c.json(errorBody("invalid_request", error.message), 400);
  }
  if (isSchemaError(error)) {
    return c.json(invalidBody("Dados invalidos", error.issues), 400);
  }
  if (error instanceof SyntaxError) {
    return c.json(
      errorBody("invalid_request", "Corpo da requisicao nao e um JSON valido"),
      400,
    );
  }

  log.error("[local-server] unexpected error", { error });
  return c.json(
    errorBody("internal_error", "Erro interno do servidor local"),
    500,
  );
}

function isSchemaError(
  error: unknown,
): error is Error & { issues: readonly unknown[] } {
  return (
    error instanceof Error &&
    error.name === "ZodError" &&
    Array.isArray(Reflect.get(error, "issues"))
  );
}
