import type { Hono } from "hono";
import { jobMarksSchema } from "@calibra-facil/contracts";
import {
  cacheJobMarksPack,
  getLocalJobMarks,
  localJobKey,
  LocalMarkNotInHandError,
  recordLocalMarkEntries,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import { RecordMarkEntriesInputSchema } from "@calibra-facil/schemas/marks";
import { toRecord } from "@calibra-facil/shared/record";
import { getLocalRequestContext } from "./request-context";
import { errorBody, invalidBody } from "./error-body";
import type { LocalServerConfig } from "./bootstrap";
import { applyCloudAuthHeaders } from "./sync";

const CLOUD_TIMEOUT_MS = 4_000;

function positiveId(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 ? id : null;
}

async function fetchCloudPack(
  config: LocalServerConfig,
  fetchImpl: typeof fetch,
  search: URLSearchParams,
) {
  if (!config.cloudApiUrl) return null;
  const url = new URL("/api/marks/job", config.cloudApiUrl);
  url.search = search.toString();
  const headers = new Headers();
  applyCloudAuthHeaders(config, headers);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = jobMarksSchema.safeParse(toRecord(await response.json()).data);
    return body.success ? body.data : null;
  } catch {
    return null;
  }
}

function signedIn(config: LocalServerConfig, database: LocalDatabase) {
  const context = getLocalRequestContext(config, database);
  return context.organizationId && context.userId
    ? { organizationId: context.organizationId, userId: context.userId }
    : null;
}

const SIGNED_OUT = "Entre na sua conta para registrar marcas.";

export function registerMarkRoutes(
  app: Hono,
  config: LocalServerConfig,
  database: LocalDatabase,
  fetchImpl: typeof fetch,
) {
  app.get("/api/marks/job", async (c) => {
    const ids = {
      serviceOrderId: positiveId(c.req.query("serviceOrderId")),
      calibrationJobId: positiveId(c.req.query("calibrationJobId")),
    };
    const jobKey = localJobKey(ids);
    if (!jobKey) {
      return c.json(errorBody("invalid_request", "Indique o serviço"), 400);
    }
    const context = signedIn(config, database);
    if (!context) return c.json(errorBody("unauthenticated", SIGNED_OUT), 401);
    const search = new URLSearchParams();
    if (ids.serviceOrderId) {
      search.set("serviceOrderId", String(ids.serviceOrderId));
    }
    if (ids.calibrationJobId) {
      search.set("calibrationJobId", String(ids.calibrationJobId));
    }
    const fresh = await fetchCloudPack(config, fetchImpl, search);
    if (fresh) {
      cacheJobMarksPack(database, {
        jobKey,
        organizationId: context.organizationId,
        userId: context.userId,
        pack: fresh,
      });
    }
    const pack = getLocalJobMarks(database, {
      jobKey,
      organizationId: context.organizationId,
      userId: context.userId,
    });
    if (!pack) {
      return c.json(
        errorBody(
          "not_found",
          "As marcas deste serviço ainda não foram baixadas. Abra o serviço com internet uma vez para usá-lo sem conexão.",
        ),
        404,
      );
    }
    return c.json({ data: pack });
  });

  app.post("/api/marks/entries", async (c) => {
    const parsed = RecordMarkEntriesInputSchema.safeParse(await c.req.json());
    if (!parsed.success) {
      return c.json(
        invalidBody("Dados inválidos para as marcas", parsed.error.issues),
        400,
      );
    }
    const jobKey = localJobKey(parsed.data);
    const context = signedIn(config, database);
    if (!context) return c.json(errorBody("unauthenticated", SIGNED_OUT), 401);
    try {
      recordLocalMarkEntries(database, {
        organizationId: context.organizationId,
        actorUserId: context.userId,
        deviceId: config.deviceId,
        command: parsed.data,
      });
    } catch (error) {
      if (error instanceof LocalMarkNotInHandError) {
        return c.json(
          {
            code: "mark_held_by_other",
            error: `A marca ${error.numberText} não está com você neste computador.`,
          },
          409,
        );
      }
      throw error;
    }
    const pack = jobKey
      ? getLocalJobMarks(database, {
          jobKey,
          organizationId: context.organizationId,
          userId: context.userId,
        })
      : null;
    return c.json({ data: pack });
  });
}
