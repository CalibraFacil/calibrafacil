import { createLabAuth } from "@calibra-facil/auth";
import { systemDb } from "@calibra-facil/db";
import { user } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { AuthVariables } from "./permission";

export const requireFreshSession = createMiddleware<{
  Variables: AuthVariables;
}>(async (c, next) => {
  const current = c.get("session");
  const fresh = await createLabAuth().api.getSession({
    headers: c.req.raw.headers,
    query: { disableCookieCache: true },
  });
  if (!fresh || fresh.session.id !== current.session.id) {
    throw new HTTPException(401, {
      message: "Sessão encerrada: entre novamente",
    });
  }

  const [account] = await systemDb
    .select({ banned: user.banned, banExpires: user.banExpires })
    .from(user)
    .where(eq(user.id, current.user.id))
    .limit(1);
  if (!account || isBanned(account, new Date())) {
    throw new HTTPException(401, {
      message: "Sessão encerrada: entre novamente",
    });
  }

  await next();
});

function isBanned(
  account: { banned: boolean; banExpires: Date | null },
  now: Date,
): boolean {
  if (!account.banned) return false;
  return account.banExpires === null || account.banExpires > now;
}
