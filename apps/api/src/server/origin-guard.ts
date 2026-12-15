import type { ApiErrorBody } from "@calibra-facil/contracts";
import type { Context, Hono } from "hono";
import { getCorsOrigin } from "./cors";
import type { Env } from "./env";

export function applyOriginGuard(app: Hono<{ Bindings: Env }>) {
  app.use("/api/*", async (c, next) => {
    if (await crossSiteRequestRefused(c)) {
      return c.json(
        {
          error: "Esta requisição não veio de uma página do Calibra Fácil.",
          code: "CROSS_SITE_REQUEST_BLOCKED",
        } satisfies ApiErrorBody,
        403,
      );
    }
    await next();
  });
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

async function crossSiteRequestRefused(
  c: Context<{ Bindings: Env }>,
): Promise<boolean> {
  if (SAFE_METHODS.has(c.req.method)) return false;
  if (!c.req.header("cookie")) return false;
  if (c.req.header("authorization") || c.req.header("x-api-key")) return false;

  const origin = c.req.header("origin");
  if (origin !== undefined) {
    if (origin === "null") return true;
    if (sameOriginAsRequest(origin, c.req.header("host"))) return false;
    return (await getCorsOrigin(origin, c.env)) === undefined;
  }

  const site = c.req.header("sec-fetch-site");
  return site !== undefined && site !== "same-origin" && site !== "none";
}

function sameOriginAsRequest(origin: string, host: string | undefined) {
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
