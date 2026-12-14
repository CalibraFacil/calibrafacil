import type { Context } from "hono";
import {
  LocalDomainError,
  LocalNotFoundError,
  LocalUnprocessableError,
} from "@calibra-facil/local-db";
import { log } from "./log";

export function handleLocalServerError(error: unknown, c: Context) {
  if (error instanceof LocalNotFoundError) {
    return c.json({ error: error.message }, 404);
  }
  if (error instanceof LocalUnprocessableError) {
    return c.json(
      {
        error: error.message,
        ...(error.diagnostics === undefined
          ? {}
          : { diagnostics: error.diagnostics }),
      },
      422,
    );
  }
  if (error instanceof LocalDomainError) {
    return c.json({ error: error.message }, 400);
  }
  if (isSchemaError(error)) {
    return c.json({ error: "Dados invalidos", issues: error.issues }, 400);
  }
  if (error instanceof SyntaxError) {
    return c.json({ error: "Corpo da requisicao nao e um JSON valido" }, 400);
  }

  log.error("[local-server] unexpected error", { error });
  return c.json({ error: "Erro interno do servidor local" }, 500);
}

function isSchemaError(error: unknown): error is Error & { issues: unknown } {
  return (
    error instanceof Error &&
    error.name === "ZodError" &&
    Array.isArray(Reflect.get(error, "issues"))
  );
}
