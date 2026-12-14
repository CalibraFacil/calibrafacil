import type { Context, Hono } from "hono";
import { createLabAuth, createPortalAuth } from "@calibra-facil/auth";
import { CLIENT_ADDRESS_HEADER } from "@calibra-facil/auth/surfaces";
import { clientIp } from "../lib/client-ip";
import { isAllowedAuthRoute, type AuthSurface } from "./auth-route-allowlist";
import { getCorsOrigin } from "./cors";
import type { Env } from "./env";

function withCors(c: Context<{ Bindings: Env }>, res: Response) {
  return (async () => {
    const origin = await getCorsOrigin(c.req.header("Origin"));
    if (!origin) return res;

    const headers = new Headers(res.headers);
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.append("Vary", "Origin");

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  })();
}

async function handleAuthRequest(
  c: Context<{ Bindings: Env }>,
  surface: AuthSurface,
  handle: (request: Request) => Promise<Response>,
) {
  const prefix = `/api/auth/${surface}`;
  const { pathname } = new URL(c.req.raw.url);
  const subPath = pathname.startsWith(prefix)
    ? pathname.slice(prefix.length)
    : "";

  if (!isAllowedAuthRoute(surface, c.req.method, subPath)) {
    return await withCors(
      c,
      c.json({ error: "Not found", code: "auth_route_not_found" }, 404),
    );
  }

  return await withCors(c, await handle(withClientAddress(c)));
}

export function withClientAddress(c: Context<{ Bindings: Env }>): Request {
  const headers = new Headers(c.req.raw.headers);
  const address = clientIp(c);
  if (address) {
    headers.set(CLIENT_ADDRESS_HEADER, address);
  } else {
    headers.delete(CLIENT_ADDRESS_HEADER);
  }
  return new Request(c.req.raw, { headers });
}

export function mountAuthRoutes(app: Hono<{ Bindings: Env }>) {
  app.on(["GET", "POST"], "/api/auth/lab/*", (c) =>
    handleAuthRequest(c, "lab", (request) => createLabAuth().handler(request)),
  );

  app.on(["GET", "POST"], "/api/auth/portal/*", (c) =>
    handleAuthRequest(c, "portal", (request) =>
      createPortalAuth().handler(request),
    ),
  );
}
