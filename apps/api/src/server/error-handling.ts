import type { ApiErrorBody, ApiErrorCode } from "@calibra-facil/contracts";
import { IllegalTransitionError } from "@calibra-facil/schemas/state-machine";
import type { Env as HonoEnv, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { extractPgErrorCode } from "../lib/db-errors";
import { DomainError, domainErrorBody } from "../lib/domain-errors";
import { flushErrorReporter, reportServerError } from "../lib/observability";

const STATUS_CODES: Partial<Record<number, ApiErrorCode>> = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "payload_too_large",
  422: "unprocessable",
  429: "RATE_LIMITED",
};

const STATUS_MESSAGES: Partial<Record<number, string>> = {
  400: "Requisição inválida",
  401: "Não autenticado",
  403: "Acesso negado",
  404: "Não encontrado",
  409: "Conflito",
  422: "Não foi possível processar",
};

const INTERNAL_ERROR: ApiErrorBody = {
  error: "Erro interno do servidor",
  code: "internal_error",
};

function httpExceptionBody(error: HTTPException): ApiErrorBody {
  return {
    error:
      error.message || STATUS_MESSAGES[error.status] || "Erro na requisição",
    code:
      STATUS_CODES[error.status] ??
      (error.status >= 500 ? "internal_error" : "invalid_request"),
  };
}

export type ErrorHandlingDeps = {
  report: typeof reportServerError;
  flush: typeof flushErrorReporter;
};

export function applyErrorHandling<E extends HonoEnv>(
  app: Hono<E>,
  deps: ErrorHandlingDeps = {
    report: reportServerError,
    flush: flushErrorReporter,
  },
): Hono<E> {
  app.onError(async (error, c) => {
    if (error instanceof HTTPException) {
      if (error.res) return error.getResponse();
      return c.json(httpExceptionBody(error), error.status);
    }

    const reportDefect = () =>
      deps.report(error, {
        surface: "api",
        tags: {
          method: c.req.method,
          path: c.req.routePath || new URL(c.req.url).pathname,
        },
      });

    if (error instanceof DomainError) {
      if (error.status >= 500) {
        reportDefect();
        await deps.flush();
      }
      return c.json(domainErrorBody(error), error.status);
    }

    if (error instanceof IllegalTransitionError) {
      return c.json(
        {
          error: `Operação não permitida na situação atual (${error.from ?? "nova"}).`,
          code: "status_transition_conflict",
        } satisfies ApiErrorBody,
        409,
      );
    }

    reportDefect();
    await deps.flush();

    if (extractPgErrorCode(error) === "P0001") {
      return c.json(
        {
          error: "Registro emitido ou de auditoria não pode ser alterado",
          code: "record_immutable",
        } satisfies ApiErrorBody,
        409,
      );
    }

    if (extractPgErrorCode(error) === "CF001") {
      return c.json(
        {
          error:
            "O registro mudou de situação durante a operação. Recarregue e tente novamente.",
          code: "status_transition_conflict",
        } satisfies ApiErrorBody,
        409,
      );
    }

    return c.json(INTERNAL_ERROR, 500);
  });
  return app;
}
