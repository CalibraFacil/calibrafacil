import { orgDb } from "../../../../lib/org-db";
import { toRecord } from "@calibra-facil/shared/record";
import { type Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import {
  IdempotencyReservationLostError,
  buildPublicApiError,
  finalizeIdempotencyRecord,
  getIdempotencyKey,
  hashIdempotencyPayload,
  releaseIdempotencyReservation,
  reserveIdempotencyKey,
} from "../../public-api";
import { withOrg, type OrgContext } from "../../../../lib/org-context";
import { type ApiKeyAuthVariables } from "../../../../middleware/api-key-auth";
import { apiKeyActor } from "./actor";
import { toIdempotencyResponseStatus } from "./helpers";
import { publicApiRefusal } from "./refusals";
import { reportServerError } from "../../../../lib/observability";

export type IdempotentResult = {
  status: ContentfulStatusCode;
  body: Record<string, unknown>;
  resourceType?: "customer" | "asset" | "request" | "job";
  resourceId?: string | number | null;
};

export type IdempotentOptions = {
  mapError?: (error: unknown) => IdempotentResult | null;
};

type Begun =
  | { response: Response }
  | {
      token: string;
      organizationId: string;
    };

function isServerError(status: number) {
  return status >= 500;
}

function respond<E extends { Variables: ApiKeyAuthVariables }>(
  c: Context<E>,
  result: {
    status: ContentfulStatusCode | 204;
    body: Record<string, unknown>;
  },
) {
  if (result.status === 204) {
    return c.body(null, 204);
  }
  return c.json(result.body, result.status);
}

async function begin<E extends { Variables: ApiKeyAuthVariables }>(
  c: Context<E>,
  body: unknown,
): Promise<Begun> {
  const apiKey = c.get("apiKey");
  const key = getIdempotencyKey(c.req.raw.headers);

  if (!key) {
    return {
      response: c.json(
        buildPublicApiError({
          code: "missing_idempotency_key",
          message: "Informe o header Idempotency-Key para operações de escrita",
        }),
        400,
      ),
    };
  }

  const reservation = await reserveIdempotencyKey({
    organizationId: apiKey.organizationId,
    apiKeyId: apiKey.id,
    requestMethod: c.req.method,
    requestPath: new URL(c.req.url).pathname,
    idempotencyKey: key,
    requestHash: hashIdempotencyPayload(body),
  });

  switch (reservation.kind) {
    case "conflict":
      return {
        response: c.json(
          buildPublicApiError({
            code: "idempotency_conflict",
            message:
              "A mesma Idempotency-Key já foi usada com um payload diferente",
          }),
          409,
        ),
      };
    case "in_progress":
      return { response: inProgressResponse(c) };
    case "replay": {
      const status = toIdempotencyResponseStatus(reservation.responseStatus);
      return {
        response: respond(c, {
          status,
          body: toRecord(reservation.responseBody),
        }),
      };
    }
    case "reserved":
      return {
        token: reservation.token,
        organizationId: apiKey.organizationId,
      };
  }
}

function inProgressResponse<E extends { Variables: ApiKeyAuthVariables }>(
  c: Context<E>,
) {
  c.header("Retry-After", "1");
  return c.json(
    buildPublicApiError({
      code: "idempotency_in_progress",
      message:
        "Uma requisição com a mesma Idempotency-Key ainda está em andamento. Tente novamente em instantes",
    }),
    409,
  );
}

async function releaseQuietly(params: {
  organizationId: string;
  token: string;
}) {
  try {
    await releaseIdempotencyReservation(params);
  } catch (error) {
    reportServerError(error, {
      surface: "public-api",
      tags: { step: "release-idempotency-key" },
    });
  }
}

type AfterCommitTask = () => unknown;

async function runAfterCommit(tasks: AfterCommitTask[]) {
  for (const task of tasks) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await task();
    } catch (error) {
      reportServerError(error, {
        surface: "public-api",
        tags: { step: "after-commit" },
      });
    }
  }
}

export async function withPreparedIdempotentMutation<
  E extends { Variables: ApiKeyAuthVariables },
  P,
>(
  c: Context<E>,
  body: unknown,
  prepare: () => Promise<P>,
  handler: (ctx: OrgContext, prepared: P) => Promise<IdempotentResult>,
  options: IdempotentOptions = {},
) {
  const begun = await begin(c, body);
  if ("response" in begun) return begun.response;
  const { token, organizationId } = begun;

  let result: IdempotentResult;
  try {
    const prepared = await prepare();
    result = await withOrg(
      organizationId,
      apiKeyActor(c.get("apiKey"), c),
      async (ctx) => {
        const handled = await handler(ctx, prepared);
        if (!isServerError(handled.status)) {
          await finalizeIdempotencyRecord(
            {
              organizationId,
              token,
              responseStatus: handled.status,
              responseBody: handled.body,
              resourceType: handled.resourceType,
              resourceId: handled.resourceId,
            },
            ctx.o,
          );
        }
        return handled;
      },
    );
  } catch (error) {
    if (error instanceof IdempotencyReservationLostError) {
      return inProgressResponse(c);
    }
    const mapped: IdempotentResult | null =
      options.mapError?.(error) ?? publicApiRefusal(error);
    if (!mapped) {
      await releaseQuietly({ organizationId, token });
      throw error;
    }
    if (isServerError(mapped.status)) {
      await releaseQuietly({ organizationId, token });
      return respond(c, mapped);
    }
    try {
      await orgDb(organizationId).transaction((o) =>
        finalizeIdempotencyRecord(
          {
            organizationId,
            token,
            responseStatus: mapped.status,
            responseBody: mapped.body,
            resourceType: mapped.resourceType,
            resourceId: mapped.resourceId,
          },
          o,
        ),
      );
    } catch (finalizeError) {
      if (finalizeError instanceof IdempotencyReservationLostError) {
        return inProgressResponse(c);
      }
      await releaseQuietly({ organizationId, token });
      throw finalizeError;
    }
    return respond(c, mapped);
  }

  if (isServerError(result.status)) {
    await releaseQuietly({ organizationId, token });
  }
  return respond(c, result);
}

export function withIdempotentMutation<
  E extends { Variables: ApiKeyAuthVariables },
>(
  c: Context<E>,
  body: unknown,
  handler: (ctx: OrgContext) => Promise<IdempotentResult>,
  options: IdempotentOptions = {},
) {
  return withPreparedIdempotentMutation(
    c,
    body,
    async () => undefined,
    (ctx) => handler(ctx),
    options,
  );
}

export async function withIdempotentCommand<
  E extends { Variables: ApiKeyAuthVariables },
>(
  c: Context<E>,
  body: unknown,
  handler: (
    afterCommit: (task: AfterCommitTask) => void,
  ) => Promise<IdempotentResult>,
) {
  const begun = await begin(c, body);
  if ("response" in begun) return begun.response;
  const { token, organizationId } = begun;
  const tasks: AfterCommitTask[] = [];

  let result: IdempotentResult;
  try {
    result = await handler((task) => {
      tasks.push(task);
    });
  } catch (error) {
    await releaseQuietly({ organizationId, token });
    throw error;
  }

  if (isServerError(result.status)) {
    await releaseQuietly({ organizationId, token });
  } else {
    try {
      await orgDb(organizationId).transaction((o) =>
        finalizeIdempotencyRecord(
          {
            organizationId,
            token,
            responseStatus: result.status,
            responseBody: result.body,
            resourceType: result.resourceType,
            resourceId: result.resourceId,
          },
          o,
        ),
      );
    } catch (error) {
      reportServerError(error, {
        surface: "public-api",
        tags: { step: "record-idempotent-command" },
      });
      await releaseQuietly({ organizationId, token });
    }
  }
  await runAfterCommit(tasks);
  return respond(c, result);
}
