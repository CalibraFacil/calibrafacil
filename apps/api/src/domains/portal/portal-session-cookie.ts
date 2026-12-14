import type { Context } from "hono";
import { createPortalAuth } from "@calibra-facil/auth";

export async function refreshPortalSessionCookie(c: Context): Promise<void> {
  const refreshed = await createPortalAuth().api.getSession({
    headers: c.req.raw.headers,
    query: { disableCookieCache: true },
    returnHeaders: true,
  });
  for (const cookie of refreshed.headers.getSetCookie()) {
    c.header("set-cookie", cookie, { append: true });
  }
}
