import type { ApiErrorCode } from "@calibra-facil/contracts";
import { IllegalTransitionError } from "@calibra-facil/schemas/state-machine";
import type { Env as HonoEnv, Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { extractPgErrorCode } from "../lib/db-errors";
import { PortalServiceAccountError } from "../lib/portal-service-account-error";
import { DomainError, domainErrorBody } from "../lib/domain-errors";
import { flushErrorReporter, reportServerError } from "../lib/observability";

const STATUS_CODES: Partial<Record<number, ApiErrorCode>> = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  422: "unprocessable",
};

const STATUS_MESSAGES: Partial<Record<number, string>> = {
  400: "Requisição inválida",
  401: "Não autenticado",
  403: "Acesso negado",
  404: "Não encontrado",
  409: "Conflito",
  422: "Não foi possível processar",
};

function httpExceptionBody(error: HTTPException): {
  error: string;
  code?: ApiErrorCode;
} {
  const message =
    error.message || STATUS_MESSAGES[error.status] || "Erro na requisição";
  const code = STATUS_CODES[error.status];
  return code ? { error: message, code } : { error: message };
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

    if (error instanceof PortalServiceAccountError) {
      return c.json(
        { error: error.message, code: error.code },
        portalServiceStatus(error.status),
      );
    }

    if (error instanceof IllegalTransitionError) {
      return c.json(
        {
          error: `Operação não permitida na situação atual (${error.from ?? "nova"}).`,
          code: "status_transition_conflict",
        },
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
        },
        409,
      );
    }

    if (extractPgErrorCode(error) === "CF001") {
      return c.json(
        {
          error:
            "O registro mudou de situação durante a operação. Recarregue e tente novamente.",
          code: "status_transition_conflict",
        },
        409,
      );
    }

    return c.json({ error: "Erro interno do servidor" }, 500);
  });
  return app;
}

function portalServiceStatus(
  status: number,
): 400 | 401 | 403 | 404 | 409 | 500 {
  return status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 409
    ? status
    : 500;
}
